import type { Pool } from 'pg';
import type { Grid } from '../spin/spin.constants';
import { evaluateSpin } from '../spin/spin.evaluator';
import type { ActivityFigures, ActivityReportRepository } from './activity-report.repository';

// Days are UTC; the upper bound is the day after `to`, so the end day is fully included and the next is not.
const RANGE = `p.operator_id = $1
  AND s.spun_at >= ($2::date::timestamp AT TIME ZONE 'UTC')
  AND s.spun_at <  (($3::date + 1)::timestamp AT TIME ZONE 'UTC')`;

export class PgActivityReportRepository implements ActivityReportRepository {
  constructor(private readonly pool: Pool) {}

  async activity(operatorId: string, fromDay: string, toDay: string): Promise<ActivityFigures> {
    const params = [operatorId, fromDay, toDay];
    const { rows } = await this.pool.query<{
      spins: number;
      wins_amount: string;
      winning_spins: number;
      active_players: number;
      jackpot_hits: number;
    }>(
      `SELECT count(*)::int AS spins,
              coalesce(sum(s.total_win), 0) AS wins_amount,
              count(*) FILTER (WHERE s.total_win > 0)::int AS winning_spins,
              count(DISTINCT s.player_id)::int AS active_players,
              count(*) FILTER (WHERE s.jackpot_trigger)::int AS jackpot_hits
       FROM spin_records s JOIN players p ON p.id = s.player_id
       WHERE ${RANGE}`,
      params,
    );
    // Rows from before migration 002 have no stored win; recompute it as the spin history does.
    const legacy = await this.pool.query<{ grid: Grid; bet: string }>(
      `SELECT s.grid, s.bet FROM spin_records s JOIN players p ON p.id = s.player_id
       WHERE s.total_win IS NULL AND ${RANGE}`,
      params,
    );
    const legacyWins = legacy.rows
      .map((r) => evaluateSpin(r.grid, Number(r.bet)).totalWin)
      .filter((win) => win > 0);
    const row = rows[0];
    const cents = Math.round(Number(row.wins_amount) * 100) + legacyWins.reduce((n, w) => n + Math.round(w * 100), 0);
    return {
      spins: row.spins,
      winsAmount: cents / 100,
      winningSpins: row.winning_spins + legacyWins.length,
      activePlayers: row.active_players,
      jackpotHits: row.jackpot_hits,
    };
  }
}
