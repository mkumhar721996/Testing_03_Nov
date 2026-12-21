import { describe, expect, it } from 'vitest';
import type { Grid } from './spin.constants';
import type { SpinRecord } from './spin.record';
import type { SpinRepository } from './spin.repository';
import { SpinHistoryService } from './spin-history.service';

const PLAYER_A = '6f1c1c0e-5a0e-4a63-9a3b-2f1d7a1e8c11';
const PLAYER_B = '7a2d2d1f-6b1f-4b74-8b4c-3a2e8b2f9d22';
const NEW_PLAYER = '8b3e3e2a-7c2a-4c85-9c5d-4b3f9c3a0e33';

const filler = ['SCATTER', 'S1', 'S2', 'S3', 'S4'] as const;
function gridWithLines(lines: number[]): Grid {
  const grid = [0, 1, 2].map(() => [...filler]) as Grid;
  for (const row of lines) grid[row] = ['S3', 'S3', 'S3', 'S5', 'S6'];
  return grid;
}
const NO_WIN = gridWithLines([]);

class MemoryRepo implements SpinRepository {
  saved: SpinRecord[] = [];
  async saveWithJackpot() {}
  async findByPlayer(playerId: string) {
    return this.saved.filter((r) => r.playerId === playerId);
  }
}

let seq = 0;
function record(playerId: string, spunAt: Date, over: Partial<SpinRecord> = {}): SpinRecord {
  return { id: `spin-${seq++}`, playerId, bet: 5, grid: NO_WIN, totalWin: 0, jackpotTrigger: false, spunAt, ...over };
}

function setup(records: SpinRecord[]) {
  const repo = new MemoryRepo();
  repo.saved.push(...records);
  return new SpinHistoryService(repo);
}

describe('SpinHistoryService', () => {
  it('lists the spin fields for a player (AC1, AC4)', async () => {
    const rows = await setup([record(PLAYER_A, new Date('2026-03-09T10:00:00Z'))]).list(PLAYER_A);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toEqual({
      id: expect.any(String),
      spunAt: '2026-03-09T10:00:00.000Z',
      stake: 5,
      result: 'No win',
      winAmount: 0,
      jackpot: false,
    });
  });

  it('shows the line count and stored win for a winning spin (AC4)', async () => {
    const rec = record(PLAYER_A, new Date(), { bet: 2, grid: gridWithLines([0, 2]), totalWin: 250 });
    const [row] = await setup([rec]).list(PLAYER_A);
    expect(row.result).toBe('Win on 2 lines');
    expect(row.winAmount).toBe(250);
    expect(row.stake).toBe(2);
  });

  it('says "Win on 1 line" for a single line (AC4)', async () => {
    const rec = record(PLAYER_A, new Date(), { grid: gridWithLines([0]), totalWin: 1 });
    const [row] = await setup([rec]).list(PLAYER_A);
    expect(row.result).toBe('Win on 1 line');
  });

  it("never returns another player's spins (AC2)", async () => {
    const a = record(PLAYER_A, new Date('2026-01-01'));
    const b = record(PLAYER_B, new Date('2026-01-02'));
    const rows = await setup([a, b]).list(PLAYER_A);
    expect(rows.map((r) => r.id)).toEqual([a.id]);
  });

  it('includes every spin back to the first one, no cut-off (AC3)', async () => {
    const first = record(PLAYER_A, new Date('2020-01-01'));
    const rest = Array.from({ length: 249 }, (_, i) => record(PLAYER_A, new Date(Date.UTC(2026, 0, 1, 0, 0, i))));
    const rows = await setup([first, ...rest]).list(PLAYER_A);
    expect(rows).toHaveLength(250);
    expect(rows[rows.length - 1].id).toBe(first.id);
  });

  it('flags a jackpot spin and not a plain one (AC5, AC6)', async () => {
    const jp = record(PLAYER_A, new Date('2026-01-02'), { jackpotTrigger: true });
    const plain = record(PLAYER_A, new Date('2026-01-01'));
    const rows = await setup([jp, plain]).list(PLAYER_A);
    expect(rows.find((r) => r.id === jp.id)?.jackpot).toBe(true);
    expect(rows.find((r) => r.id === plain.id)?.jackpot).toBe(false);
  });

  it('returns an empty list for a player with no spins (AC7)', async () => {
    expect(await setup([record(PLAYER_A, new Date())]).list(NEW_PLAYER)).toEqual([]);
  });

  it('lists the later spin above the earlier one (AC9)', async () => {
    const first = record(PLAYER_A, new Date('2026-01-01'));
    const second = record(PLAYER_A, new Date('2026-01-02'));
    const rows = await setup([first, second]).list(PLAYER_A);
    expect(rows.map((r) => r.id)).toEqual([second.id, first.id]);
  });

  it('puts the last saved first when two spins share a millisecond (AC9)', async () => {
    const at = new Date('2026-01-01T00:00:00.000Z');
    const first = record(PLAYER_A, at);
    const second = record(PLAYER_A, at);
    const rows = await setup([first, second]).list(PLAYER_A);
    expect(rows.map((r) => r.id)).toEqual([second.id, first.id]);
  });
});
