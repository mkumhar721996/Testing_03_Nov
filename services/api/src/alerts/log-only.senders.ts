import { Injectable, Logger } from '@nestjs/common';
import type { ChatSender, EmailSender } from './alert.ports';

// Stand-ins until the email service and team-chat tool are named. The recipient is left out of
// the log: it may be a secret.
@Injectable()
export class LogOnlyEmailSender implements EmailSender {
  private readonly logger = new Logger(LogOnlyEmailSender.name);
  async send(message: { to: string; subject: string; body: string }): Promise<void> {
    this.logger.log(`Email alert (log only): ${message.subject}`);
  }
}

@Injectable()
export class LogOnlyChatSender implements ChatSender {
  private readonly logger = new Logger(LogOnlyChatSender.name);
  async send(message: { destination: string; text: string }): Promise<void> {
    this.logger.log(`Chat alert (log only): ${message.text}`);
  }
}
