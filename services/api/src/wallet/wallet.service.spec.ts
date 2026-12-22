import { randomUUID } from 'node:crypto';
import { BadRequestException, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { beforeEach, describe, expect, it } from 'vitest';
import type { OperatorRow, SessionRow, WalletRepository } from './wallet.repository';
import { WalletService } from './wallet.service';

const DAY = 24 * 60 * 60 * 1000;

class FakeRepo implements WalletRepository {
  operators = new Map<string, OperatorRow>();
  sessions = new Map<string, { operatorId: string; balance: number; lastSeenAt: Date }>();
  async findOperatorBySlug(slug: string) {
    return this.operators.get(slug) ?? null;
  }
  async findSession(id: string): Promise<SessionRow | null> {
    const s = this.sessions.get(id);
    if (!s) return null;
    const op = [...this.operators.values()].find((o) => o.id === s.operatorId)!;
    return {
      id,
      operatorId: op.id,
      operatorActive: op.active,
      operatorStartingBalance: op.startingBalance,
      balance: s.balance,
      lastSeenAt: s.lastSeenAt,
    };
  }
  async createSession(id: string, operatorId: string, balance: number, now: Date) {
    this.sessions.set(id, { operatorId, balance, lastSeenAt: now });
  }
  async touch(id: string, now: Date) {
    this.sessions.get(id)!.lastSeenAt = now;
  }
  async resetIfZero(id: string, startingBalance: number, now: Date) {
    const s = this.sessions.get(id);
    if (!s || s.balance !== 0) return null;
    s.balance = startingBalance;
    s.lastSeenAt = now;
    return startingBalance;
  }
}

const acme: OperatorRow = { id: randomUUID(), slug: 'acme', name: 'Acme', active: true, startingBalance: null };
const T0 = new Date('2026-01-01T00:00:00Z');

describe('WalletService', () => {
  let repo: FakeRepo;
  let clock: { now: Date };
  let service: WalletService;

  beforeEach(() => {
    repo = new FakeRepo();
    repo.operators.set('acme', { ...acme });
    clock = { now: T0 };
    service = new WalletService(repo, () => clock.now);
  });

  it('starts a guest under the operator (AC1, AC2)', async () => {
    const out = await service.enter('acme', undefined);
    expect(out.operator).toEqual({ slug: 'acme', name: 'Acme' });
    expect(repo.sessions.get(out.guestId)?.operatorId).toBe(acme.id);
  });

  it.each([
    [null, 100],
    [250, 250],
    [0, 0],
  ])('operator starting balance %s gives %i (AC3, AC4, AC14)', async (configured, expected) => {
    repo.operators.get('acme')!.startingBalance = configured;
    expect((await service.enter('acme', undefined)).balance).toBe(expected);
  });

  it('resets to the starting balance at zero, again and again (AC5, AC18)', async () => {
    const { guestId } = await service.enter('acme', undefined);
    repo.sessions.get(guestId)!.balance = 0;
    expect(await service.reset(guestId)).toBe(100);
    repo.sessions.get(guestId)!.balance = 0;
    expect(await service.reset(guestId)).toBe(100);
  });

  it('refuses a reset above zero (AC6)', async () => {
    const { guestId } = await service.enter('acme', undefined);
    await expect(service.reset(guestId)).rejects.toBeInstanceOf(BadRequestException);
    expect(repo.sessions.get(guestId)!.balance).toBe(100);
  });

  it.each([
    [29, 40],
    [30, 40],
    [31, 100],
  ])('last visit %i days ago gives balance %i (AC10, AC11, AC13)', async (days, expected) => {
    const sessionId = randomUUID();
    repo.sessions.set(sessionId, { operatorId: acme.id, balance: 40, lastSeenAt: T0 });
    clock.now = new Date(T0.getTime() + days * DAY);
    const out = await service.enter('acme', sessionId);
    expect(out.balance).toBe(expected);
    expect(out.guestId === sessionId).toBe(days <= 30);
  });

  it('refuses balance for an expired session and moves lastSeenAt on activity', async () => {
    const id = randomUUID();
    repo.sessions.set(id, { operatorId: acme.id, balance: 40, lastSeenAt: T0 });
    clock.now = new Date(T0.getTime() + 10 * DAY);
    expect(await service.balance(id)).toBe(40);
    expect(repo.sessions.get(id)!.lastSeenAt).toEqual(clock.now);
    clock.now = new Date(clock.now.getTime() + 31 * DAY);
    await expect(service.balance(id)).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('entering moves lastSeenAt to now', async () => {
    const id = randomUUID();
    repo.sessions.set(id, { operatorId: acme.id, balance: 40, lastSeenAt: T0 });
    clock.now = new Date(T0.getTime() + 5 * DAY);
    await service.enter('acme', id);
    expect(repo.sessions.get(id)!.lastSeenAt).toEqual(clock.now);
  });

  it('gives a fresh wallet to a new browser or an id the server never issued (AC12, AC17)', async () => {
    const id = randomUUID();
    repo.sessions.set(id, { operatorId: acme.id, balance: 40, lastSeenAt: T0 });
    for (const existing of [undefined, randomUUID()]) {
      const out = await service.enter('acme', existing);
      expect(out.balance).toBe(100);
      expect(out.guestId).not.toBe(id);
      expect(out.guestId).not.toBe(existing);
    }
    expect(repo.sessions.get(id)!.balance).toBe(40);
  });

  it('does not resume a session of another operator', async () => {
    const other: OperatorRow = { id: randomUUID(), slug: 'beta', name: 'Beta', active: true, startingBalance: null };
    repo.operators.set('beta', other);
    const id = randomUUID();
    repo.sessions.set(id, { operatorId: acme.id, balance: 40, lastSeenAt: T0 });
    const out = await service.enter('beta', id);
    expect(out.guestId).not.toBe(id);
    expect(repo.sessions.get(out.guestId)!.operatorId).toBe(other.id);
  });

  it('rejects an unknown or inactive operator and starts no session (AC15)', async () => {
    repo.operators.set('off', { id: randomUUID(), slug: 'off', name: 'Off', active: false, startingBalance: null });
    for (const slug of ['nope', 'off']) {
      await expect(service.enter(slug, undefined)).rejects.toBeInstanceOf(NotFoundException);
    }
    expect(repo.sessions.size).toBe(0);
  });
});
