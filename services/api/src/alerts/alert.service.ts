import { Inject, Injectable, Logger, Optional } from '@nestjs/common';
import { ALERT_BACKOFF_MS, ALERT_MAX_RETRIES, EMAIL_PATTERN } from './alert.constants';
import {
  CHAT_SENDER,
  type ChatSender,
  EMAIL_SENDER,
  type EmailSender,
  OPERATOR_ALERT_DESTINATIONS,
  type OperatorAlertDestinations,
} from './alert.ports';

export const ALERT_SERVICE = Symbol('ALERT_SERVICE');
export const ALERT_OPTIONS = Symbol('ALERT_OPTIONS');

export interface AlertOptions {
  sleep?: (ms: number) => Promise<void>;
  platformEmail?: () => string | undefined;
  platformChat?: () => string | undefined;
}

type AlertKind = 'jackpot' | 'new-operator';
type Channel = 'email' | 'chat';

const defaultSleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/**
 * Fire-and-forget alerts (ADR-0016): the two public methods return at once, retry each channel
 * in process, and log a final failure. They never throw and never delay the caller.
 *
 * The operator onboarding flow must call `operatorOnboarded` after the operator is persisted.
 */
@Injectable()
export class AlertService {
  private readonly logger = new Logger(AlertService.name);
  private readonly sleep: (ms: number) => Promise<void>;
  private readonly platformEmail: () => string | undefined;
  private readonly platformChat: () => string | undefined;

  constructor(
    @Inject(EMAIL_SENDER) private readonly email: EmailSender,
    @Inject(CHAT_SENDER) private readonly chat: ChatSender,
    @Inject(OPERATOR_ALERT_DESTINATIONS) private readonly destinations: OperatorAlertDestinations,
    @Optional() @Inject(ALERT_OPTIONS) options?: AlertOptions,
  ) {
    this.sleep = options?.sleep ?? defaultSleep;
    this.platformEmail = options?.platformEmail ?? (() => process.env.PLATFORM_ALERT_EMAIL);
    this.platformChat = options?.platformChat ?? (() => process.env.PLATFORM_ALERT_CHAT_DESTINATION);
  }

  jackpotHit(event: { operatorId: string | null; playerId: string; win: number }): void {
    const { operatorId, playerId, win } = event;
    void this.run('jackpot', operatorId, async () => {
      const found = operatorId === null ? null : await this.destinations.find(operatorId);
      return {
        email: found?.adminEmail,
        chat: found?.chatDestination,
        subject: 'Jackpot hit',
        text: `Jackpot hit by player ${playerId} for ${win}.`,
      };
    });
  }

  operatorOnboarded(event: { operatorId: string; name: string }): void {
    const { operatorId, name } = event;
    void this.run('new-operator', operatorId, async () => ({
      email: this.platformEmail(),
      chat: this.platformChat(),
      subject: 'New operator onboarded',
      text: `New operator onboarded: ${name} (${operatorId}).`,
    }));
  }

  private async run(
    kind: AlertKind,
    operatorId: string | null,
    resolve: () => Promise<{ email?: string; chat?: string; subject: string; text: string }>,
  ): Promise<void> {
    try {
      const m = await resolve();
      await Promise.all([
        this.deliver(kind, 'email', operatorId, m.email, EMAIL_PATTERN.test(m.email ?? ''), (to) =>
          this.email.send({ to, subject: m.subject, body: m.text }),
        ),
        this.deliver(kind, 'chat', operatorId, m.chat, !!m.chat?.trim(), (destination) =>
          this.chat.send({ destination, text: m.text }),
        ),
      ]);
    } catch (error) {
      this.logFailure(kind, 'lookup', operatorId, error);
    }
  }

  private async deliver(
    kind: AlertKind,
    channel: Channel,
    operatorId: string | null,
    destination: string | undefined,
    valid: boolean,
    send: (destination: string) => Promise<void>,
  ): Promise<void> {
    if (!valid || destination === undefined) {
      this.logFailure(kind, channel, operatorId, 'destination missing or invalid, alert skipped');
      return;
    }
    let lastError: unknown;
    for (let attempt = 0; attempt <= ALERT_MAX_RETRIES; attempt++) {
      try {
        if (attempt > 0) await this.sleep(ALERT_BACKOFF_MS[attempt - 1]);
        await send(destination);
        return;
      } catch (error) {
        lastError = error;
      }
    }
    this.logFailure(kind, channel, operatorId, lastError);
  }

  // The destination is never logged: it may be an email address or a chat webhook secret.
  private logFailure(kind: AlertKind, channel: string, operatorId: string | null, reason: unknown) {
    const why = reason instanceof Error ? reason.message : String(reason);
    this.logger.error(
      `Alert failed: kind=${kind} channel=${channel} operator=${operatorId ?? 'none'} reason=${why}`,
    );
  }
}
