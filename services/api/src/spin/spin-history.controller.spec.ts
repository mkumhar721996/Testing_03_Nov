import { BadRequestException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import type { SpinRecord } from './spin.record';
import type { SpinRepository } from './spin.repository';
import { SpinHistoryController } from './spin-history.controller';
import { SpinHistoryService } from './spin-history.service';

const PLAYER_A = '6f1c1c0e-5a0e-4a63-9a3b-2f1d7a1e8c11';
const PLAYER_B = '7a2d2d1f-6b1f-4b74-8b4c-3a2e8b2f9d22';

const NO_WIN = [0, 1, 2].map(() => ['SCATTER', 'S1', 'S2', 'S3', 'S4']) as SpinRecord['grid'];
const owners: [string, string][] = [
  ['a1', PLAYER_A],
  ['a2', PLAYER_A],
  ['b1', PLAYER_B],
];
const records: SpinRecord[] = owners.map(([id, playerId], i) => ({
  id,
  playerId,
  bet: 5,
  grid: NO_WIN,
  totalWin: 0,
  jackpotTrigger: false,
  spunAt: new Date(Date.UTC(2026, 0, 1, 0, 0, i)),
}));
const repo: SpinRepository = {
  saveWithJackpot: async () => undefined,
  findByPlayer: async (id) => records.filter((r) => r.playerId === id),
};
const controller = new SpinHistoryController(new SpinHistoryService(repo));

describe('SpinHistoryController', () => {
  it('returns only the spins of the player in the header (AC1, AC2)', async () => {
    const rows = await controller.history(PLAYER_A);
    expect(rows.map((r) => r.id).sort()).toEqual(['a1', 'a2']);
    expect(rows.some((r) => r.id === 'b1')).toBe(false);
  });

  it.each([undefined, 'not-a-uuid'])('rejects guest id %s with 400', async (id) => {
    await expect(controller.history(id)).rejects.toBeInstanceOf(BadRequestException);
  });
});
