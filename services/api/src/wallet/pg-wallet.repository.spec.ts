import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PgWalletRepository } from './pg-wallet.repository';

const url = process.env.TEST_DATABASE_URL;

const migration = (name: string) => readFileSync(join(__dirname, '../../migrations', name), 'utf8');

describe.skipIf(!url)('PgWalletRepository (set TEST_DATABASE_URL to run)', () => {
  let pool: Pool;
  let repo: PgWalletRepository;
  const now = new Date('2026-01-01T00:00:00Z');

  async function operator(startingBalance: number | null = null, active = true) {
    const id = randomUUID();
    const slug = `op-${id.slice(0, 8)}`;
    await pool.query(
      'INSERT INTO operators (id, slug, name, active, starting_balance) VALUES ($1, $2, $3, $4, $5)',
      [id, slug, 'Op', active, startingBalance],
    );
    return { id, slug };
  }

  beforeAll(async () => {
    pool = new Pool({ connectionString: url });
    await pool.query(migration('001_spin_records.sql'));
    await pool.query(migration('002_spin_total_win.sql'));
    await pool.query(migration('003_players.sql'));
    await pool.query(migration('006_operators_and_guest_wallets.sql'));
    repo = new PgWalletRepository(pool);
  });

  afterAll(async () => {
    await pool.end();
  });

  it('finds an operator by slug and a missing one as null', async () => {
    const op = await operator(250);
    expect(await repo.findOperatorBySlug(op.slug)).toMatchObject({ id: op.id, active: true, startingBalance: 250 });
    expect(await repo.findOperatorBySlug('no-such-operator')).toBeNull();
  });

  it.each([-1, 1.5])('rejects a starting balance of %s (AC14)', async (bad) => {
    await expect(operator(bad)).rejects.toThrow();
  });

  it('accepts a starting balance of 0 (AC14)', async () => {
    const op = await operator(0);
    expect((await repo.findOperatorBySlug(op.slug))?.startingBalance).toBe(0);
  });

  it('stores a session under its operator and finds it with the tenant from the row', async () => {
    const op = await operator(null, false);
    const id = randomUUID();
    await repo.createSession(id, op.id, 100, now);
    expect(await repo.findSession(id)).toEqual({
      id,
      operatorId: op.id,
      operatorActive: false,
      operatorStartingBalance: null,
      balance: 100,
      lastSeenAt: now,
    });
    const later = new Date('2026-01-05T00:00:00Z');
    await repo.touch(id, later);
    expect((await repo.findSession(id))?.lastSeenAt).toEqual(later);
  });

  it('does not treat a legacy player row with no operator as a session', async () => {
    const id = randomUUID();
    await pool.query('INSERT INTO players (id, balance) VALUES ($1, 37)', [id]);
    expect(await repo.findSession(id)).toBeNull();
  });

  it('resets only at zero (AC5)', async () => {
    const op = await operator();
    const id = randomUUID();
    await repo.createSession(id, op.id, 0, now);
    expect(await repo.resetIfZero(id, 100, now)).toBe(100);
    await pool.query('UPDATE players SET balance = 40 WHERE id = $1', [id]);
    expect(await repo.resetIfZero(id, 100, now)).toBeNull();
    expect((await repo.findSession(id))?.balance).toBe(40);
  });
});
