import type { Pool } from 'pg';
import type { OperatorAlertDestinations } from './alert.ports';

export class PgOperatorAlertDestinations implements OperatorAlertDestinations {
  constructor(private readonly pool: Pool) {}

  async find(operatorId: string) {
    const { rows } = await this.pool.query<{
      admin_email: string | null;
      chat_destination: string | null;
    }>('SELECT admin_email, chat_destination FROM operators WHERE id = $1', [operatorId]);
    if (!rows.length) return null;
    return {
      adminEmail: rows[0].admin_email ?? undefined,
      chatDestination: rows[0].chat_destination ?? undefined,
    };
  }
}
