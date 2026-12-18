import type { Pool } from 'pg';
import type { BetLimits } from './bet.limits';
import type { BetLimitsRepository } from './bet-limits.repository';

export class PgBetLimitsRepository implements BetLimitsRepository {
  constructor(private readonly pool: Pool) {}

  async getLimits(): Promise<BetLimits> {
    const { rows } = await this.pool.query<{ min_bet: string | null; max_bet: string | null }>(
      'SELECT min_bet, max_bet FROM bet_limits LIMIT 1',
    );
    const row = rows[0];
    return {
      min: row?.min_bet == null ? null : Number(row.min_bet),
      max: row?.max_bet == null ? null : Number(row.max_bet),
    };
  }
}
