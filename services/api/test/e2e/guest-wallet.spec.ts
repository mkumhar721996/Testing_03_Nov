import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';
import { Pool } from 'pg';

// Needs the API started against the same database (DATABASE_URL) as TEST_DATABASE_URL.
const url = process.env.TEST_DATABASE_URL;
const DAY_SQL = "interval '1 day'";

test.describe('Guest wallet over HTTP', () => {
  test.skip(!url, 'set TEST_DATABASE_URL to run');

  let pool: Pool;
  let slug: string;

  test.beforeAll(async () => {
    pool = new Pool({ connectionString: url });
    slug = `e2e-${randomUUID().slice(0, 8)}`;
    await pool.query('INSERT INTO operators (id, slug, name) VALUES ($1, $2, $3)', [randomUUID(), slug, 'E2E']);
  });

  test.afterAll(async () => {
    await pool.end();
  });

  async function enter(request: import('@playwright/test').APIRequestContext, guestId?: string) {
    const res = await request.post('/guest-sessions', {
      data: { operator: slug },
      headers: guestId ? { 'x-guest-id': guestId } : {},
    });
    expect(res.ok()).toBeTruthy();
    return (await res.json()) as { guestId: string; balance: number };
  }

  async function spend(guestId: string, balance: number, daysAgo = 0) {
    await pool.query(
      `UPDATE players SET balance = $2, last_seen_at = now() - $3 * ${DAY_SQL} WHERE id = $1`,
      [guestId, balance, daysAgo],
    );
  }

  test('refuses a client that sets the balance and keeps it (AC8, AC16)', async ({ request }) => {
    const { guestId } = await enter(request);
    await spend(guestId, 40);
    for (const method of ['put', 'patch', 'post'] as const) {
      const res = await request[method]('/balance', { headers: { 'x-guest-id': guestId }, data: { balance: 1000 } });
      expect(res.status()).toBe(403);
      expect((await res.json()).message).toContain('server');
    }
    const res = await request.get('/balance', { headers: { 'x-guest-id': guestId } });
    expect(await res.json()).toEqual({ balance: 40 });
  });

  for (const [days, kept] of [
    [29, true],
    [30, true],
    [31, false],
  ] as const) {
    test(`last visit ${days} days ago ${kept ? 'keeps' : 'loses'} the wallet (AC10, AC11, AC13)`, async ({
      request,
    }) => {
      const { guestId } = await enter(request);
      // A little under the day count so "exactly 30" is not tipped over by test latency.
      await spend(guestId, 40, kept ? days - 0.001 : days);
      const again = await enter(request, guestId);
      expect(again.guestId === guestId).toBe(kept);
      expect(again.balance).toBe(kept ? 40 : 100);
    });
  }

  test('an unknown operator is 404 and starts no session (AC15)', async ({ request }) => {
    const res = await request.post('/guest-sessions', { data: { operator: 'no-such-operator' } });
    expect(res.status()).toBe(404);
    expect((await res.json()).message).toBe('This link is not valid');
  });
});
