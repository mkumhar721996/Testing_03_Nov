import type { Pool } from 'pg';
import type { JackpotHandoff } from './jackpot.handoff';
import type { Grid } from './spin.constants';
import { evaluateSpin } from './spin.evaluator';
import type { SpinRecord } from './spin.record';
import { STARTING_BALANCE } from '../player/player.constants';
import type { CollectResult, SpinRepository } from './spin.repository';

interface SpinRow {
  id: string;
  player_id: string;
  bet: string;
  grid: Grid;
  total_win: string | null;
  jackpot_trigger: boolean;
  spun_at: Date;
}

export class PgSpinRepository implements SpinRepository {
  constructor(private readonly pool: Pool) {}

  async saveWithJackpot(record: SpinRecord, handoff: JackpotHandoff): Promise<void> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      await client.query(
        `INSERT INTO spin_records (id, player_id, bet, grid, total_win, jackpot_trigger, spun_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [
          record.id,
          record.playerId,
          record.bet,
          JSON.stringify(record.grid),
          record.totalWin,
          record.jackpotTrigger,
          record.spunAt,
        ],
      );
      // Single atomic increment; the row lock serialises concurrent spins.
      await client.query('UPDATE jackpot_pools SET amount = amount + $1 WHERE pool = $2', [
        handoff.contribution,
        handoff.pool,
      ]);
      await client.query('COMMIT');
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  async findByPlayer(playerId: string): Promise<SpinRecord[]> {
    const { rows } = await this.pool.query<SpinRow>(
      'SELECT * FROM spin_records WHERE player_id = $1 ORDER BY spun_at',
      [playerId],
    );
    return rows.map((r) => ({
      id: r.id,
      playerId: r.player_id,
      bet: Number(r.bet),
      grid: r.grid,
      // Rows from before migration 002 have no stored win; recompute it.
      totalWin:
        r.total_win === null
          ? evaluateSpin(r.grid, Number(r.bet)).totalWin
          : Number(r.total_win),
      jackpotTrigger: r.jackpot_trigger,
      spunAt: r.spun_at,
    }));
  }

  async collectWin(playerId: string, spinId: string): Promise<CollectResult> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      // The conditional UPDATE takes the row lock, so concurrent requests serialise and only the first matches.
      const marked = await client.query<{ total_win: string }>(
        `UPDATE spin_records SET collected_at = now()
         WHERE id = $1 AND player_id = $2 AND collected_at IS NULL AND total_win > 0
         RETURNING total_win`,
        [spinId, playerId],
      );
      if (marked.rows.length) {
        const win = Number(marked.rows[0].total_win);
        const credited = await client.query<{ balance: string }>(
          `INSERT INTO players (id, balance) VALUES ($1, $2)
           ON CONFLICT (id) DO UPDATE SET balance = players.balance + $3
           RETURNING balance`,
          [playerId, STARTING_BALANCE + win, win],
        );
        await client.query('COMMIT');
        return { status: 'credited', credited: win, balance: Number(credited.rows[0].balance) };
      }
      const spin = await client.query<{ total_win: string | null; collected_at: Date | null }>(
        'SELECT total_win, collected_at FROM spin_records WHERE id = $1 AND player_id = $2',
        [spinId, playerId],
      );
      const row = spin.rows[0];
      if (!row || !(Number(row.total_win) > 0) || !row.collected_at) {
        await client.query('COMMIT');
        return { status: 'not-found' };
      }
      const player = await client.query<{ balance: string }>(
        'SELECT balance FROM players WHERE id = $1',
        [playerId],
      );
      await client.query('COMMIT');
      return {
        status: 'already-collected',
        balance: player.rows.length ? Number(player.rows[0].balance) : STARTING_BALANCE,
      };
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  async poolAmount(pool: string): Promise<number> {
    const { rows } = await this.pool.query<{ amount: string }>(
      'SELECT amount FROM jackpot_pools WHERE pool = $1',
      [pool],
    );
    return Number(rows[0]?.amount ?? 0);
  }
}
