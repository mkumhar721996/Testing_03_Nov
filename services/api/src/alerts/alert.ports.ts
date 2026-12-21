export const EMAIL_SENDER = Symbol('EMAIL_SENDER');
export const CHAT_SENDER = Symbol('CHAT_SENDER');
export const OPERATOR_ALERT_DESTINATIONS = Symbol('OPERATOR_ALERT_DESTINATIONS');

/** Rejects when the message could not be delivered. */
export interface EmailSender {
  send(message: { to: string; subject: string; body: string }): Promise<void>;
}

/** Rejects when the message could not be delivered. */
export interface ChatSender {
  send(message: { destination: string; text: string }): Promise<void>;
}

export interface OperatorAlertDestinations {
  find(operatorId: string): Promise<{ adminEmail?: string; chatDestination?: string } | null>;
}
