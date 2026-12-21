import { Logger } from '@nestjs/common';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { OperatorAlertDestinations } from './alert.ports';
import { AlertService } from './alert.service';

const flush = () => new Promise((r) => setTimeout(r, 0));

class FakeEmail {
  sent: { to: string; subject: string; body: string }[] = [];
  attempts = 0;
  constructor(private failures = 0) {}
  async send(m: { to: string; subject: string; body: string }) {
    this.attempts += 1;
    if (this.attempts <= this.failures) throw new Error('email down');
    this.sent.push(m);
  }
}

class FakeChat {
  sent: { destination: string; text: string }[] = [];
  attempts = 0;
  constructor(private failures = 0) {}
  async send(m: { destination: string; text: string }) {
    this.attempts += 1;
    if (this.attempts <= this.failures) throw new Error('chat down');
    this.sent.push(m);
  }
}

const dests = (
  v: { adminEmail?: string; chatDestination?: string } | null = {
    adminEmail: 'admin-a@example.com',
    chatDestination: '#ops-a',
  },
): OperatorAlertDestinations => ({ find: async () => v });

function make(email = new FakeEmail(), chat = new FakeChat(), d = dests()) {
  const delays: number[] = [];
  const service = new AlertService(email, chat, d, {
    sleep: async (ms: number) => {
      delays.push(ms);
    },
    platformEmail: () => 'owner@example.com',
    platformChat: () => '#platform',
  });
  return { service, email, chat, delays };
}

const jackpot = { operatorId: 'A', playerId: 'p', win: 100 };

afterEach(() => vi.restoreAllMocks());

describe('AlertService', () => {
  it('sends the jackpot email to the operator admin address (AC1)', async () => {
    const { service, email } = make();
    service.jackpotHit(jackpot);
    await flush();
    expect(email.sent).toEqual([expect.objectContaining({ to: 'admin-a@example.com' })]);
  });

  it('sends the jackpot chat message to operator A destination (AC2)', async () => {
    const { service, chat } = make();
    service.jackpotHit(jackpot);
    await flush();
    expect(chat.sent).toEqual([expect.objectContaining({ destination: '#ops-a' })]);
  });

  it('sends the new-operator email to the platform address (AC3)', async () => {
    const { service, email } = make();
    service.operatorOnboarded({ operatorId: 'B', name: 'Op B' });
    await flush();
    expect(email.sent[0].to).toBe('owner@example.com');
  });

  it('sends the new-operator chat message to the platform destination (AC4)', async () => {
    const { service, chat } = make();
    service.operatorOnboarded({ operatorId: 'B', name: 'Op B' });
    await flush();
    expect(chat.sent[0].destination).toBe('#platform');
  });

  it('operatorOnboarded does not throw or block when delivery fails (AC6)', () => {
    const never = { send: () => new Promise<void>(() => undefined) };
    const service = new AlertService(never, never, dests(), {
      sleep: async () => undefined,
      platformEmail: () => 'owner@example.com',
      platformChat: () => '#platform',
    });
    expect(() => service.operatorOnboarded({ operatorId: 'B', name: 'Op B' })).not.toThrow();
    const throwing = {
      send: () => {
        throw new Error('sync boom');
      },
    };
    const s2 = new AlertService(throwing, throwing, {
      find: async () => {
        throw new Error('db down');
      },
    });
    expect(() => s2.operatorOnboarded({ operatorId: 'B', name: 'Op B' })).not.toThrow();
    expect(() => s2.jackpotHit(jackpot)).not.toThrow();
  });

  it('retries a failed delivery (AC9)', async () => {
    const { service, email, delays } = make(new FakeEmail(1));
    service.jackpotHit(jackpot);
    await flush();
    expect(email.attempts).toBe(2);
    expect(email.sent).toHaveLength(1);
    expect(delays).toEqual([1000]);
  });

  it('stops after the first attempt and 3 retries (AC10)', async () => {
    const { service, email, chat, delays } = make(new FakeEmail(99));
    service.jackpotHit(jackpot);
    await flush();
    expect(email.attempts).toBe(4);
    expect(delays).toEqual([1000, 2000, 4000]);
    await flush();
    expect(email.attempts).toBe(4);
    expect(chat.sent).toHaveLength(1); // one channel failing does not stop the other
  });

  it('operatorId null is a missing destination (AC11)', async () => {
    const { service, email, chat } = make();
    expect(() => service.jackpotHit({ ...jackpot, operatorId: null })).not.toThrow();
    await flush();
    expect(email.attempts).toBe(0);
    expect(chat.attempts).toBe(0);
  });

  it.each([null, { adminEmail: 'not-an-email', chatDestination: '  ' }, {}])(
    'sends nothing to a missing or invalid destination %j (AC12)',
    async (d) => {
      const { service, email, chat } = make(new FakeEmail(), new FakeChat(), dests(d));
      service.jackpotHit(jackpot);
      await flush();
      expect(email.attempts).toBe(0);
      expect(chat.attempts).toBe(0);
    },
  );

  it('an invalid email does not block a valid chat destination (AC12)', async () => {
    const { service, email, chat } = make(
      new FakeEmail(),
      new FakeChat(),
      dests({ adminEmail: 'bad', chatDestination: '#ops-a' }),
    );
    service.jackpotHit(jackpot);
    await flush();
    expect(email.attempts).toBe(0);
    expect(chat.sent).toHaveLength(1);
  });

  it('logs the failure after the last retry (AC13)', async () => {
    const err = vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    const { service } = make(new FakeEmail(99));
    service.jackpotHit(jackpot);
    await flush();
    expect(err).toHaveBeenCalledWith(expect.stringContaining('jackpot'));
    const logged = String(err.mock.calls[0][0]);
    expect(logged).toContain('email');
    expect(logged).toContain('A');
    expect(logged).not.toContain('admin-a@example.com');
  });

  it('logs a skipped invalid destination (AC13)', async () => {
    const err = vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    const { service } = make(new FakeEmail(), new FakeChat(), dests(null));
    service.jackpotHit(jackpot);
    await flush();
    expect(err).toHaveBeenCalledWith(expect.stringContaining('jackpot'));
  });
});
