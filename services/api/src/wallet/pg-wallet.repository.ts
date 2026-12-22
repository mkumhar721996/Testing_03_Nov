import type { Pool } from 'pg';
import type { OperatorRow, SessionRow, WalletRepository } from './wallet.repository';

export class PgWalletRepository implements WalletRepository {
  constructor(private readonly pool: Pool) {}

  async findOperatorBySlug(slug: string): Promise<OperatorRow | null> {
    const { rows } = await this.pool.query<{
      id: string;
      slug: string;
      name: string;
      active: boolean;
      starting_balance: number | null;
    }>('SELECT id, slug, name, active, starting_balance FROM operators WHERE slug = $1', [slug]);
    if (!rows.length) return null;
    const r = rows[0];
    return { id: r.id, slug: r.slug, name: r.name, active: r.active, startingBalance: r.starting_balance };
  }

  async findSession(id: string): Promise<SessionRow | null> {
    // The inner join drops legacy rows with no operator: they are not guest sessions.
    const { rows } = await this.pool.query<{
      id: string;
      operator_id: string;
      active: boolean;
      starting_balance: number | null;
      balance: string;
      last_seen_at: Date;
    }>(
      `SELECT p.id, p.operator_id, o.active, o.starting_balance, p.balance, p.last_seen_at
         FROM players p JOIN operators o ON o.id = p.operator_id
        WHERE p.id = $1`,
      [id],
    );
    if (!rows.length) return null;
    const r = rows[0];
    return {
      id: r.id,
      operatorId: r.operator_id,
      operatorActive: r.active,
      operatorStartingBalance: r.starting_balance,
      balance: Number(r.balance),
      lastSeenAt: r.last_seen_at,
    };
  }

  async createSession(id: string, operatorId: string, balance: number, now: Date): Promise<void> {
    await this.pool.query(
      'INSERT INTO players (id, operator_id, balance, last_seen_at) VALUES ($1, $2, $3, $4)',
      [id, operatorId, balance, now],
    );
  }

  async touch(id: string, now: Date): Promise<void> {
    await this.pool.query('UPDATE players SET last_seen_at = $2 WHERE id = $1', [id, now]);
  }

  async resetIfZero(id: string, startingBalance: number, now: Date): Promise<number | null> {
    // One atomic statement: concurrent resets cannot both fire and a positive balance is never overwritten.
    const { rows } = await this.pool.query<{ balance: string }>(
      'UPDATE players SET balance = $2, last_seen_at = $3 WHERE id = $1 AND balance = 0 RETURNING balance',
      [id, startingBalance, now],
    );
    return rows.length ? Number(rows[0].balance) : null;
  }
}
