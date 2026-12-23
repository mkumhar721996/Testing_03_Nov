import { cpSync, mkdirSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Client } from 'pg';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { PgEnvironmentProvisioner } from './pg-environment.provisioner';

const url = process.env.TEST_DATABASE_URL;
const repoRoot = join(__dirname, '../../../..');
const SEEDED_TECHNICIANS = 2;

/** Stands in for git and pnpm: "checks out" the working copy's migrations and seed. */
const fakeRun = async (cmd: string, args: string[], _cwd: string) => {
  if (cmd === 'git' && args[0] === 'worktree' && args[1] === 'add') {
    const dir = args[3];
    mkdirSync(join(dir, 'services/api'), { recursive: true });
    cpSync(join(repoRoot, 'services/api/migrations'), join(dir, 'services/api/migrations'), { recursive: true });
    cpSync(join(repoRoot, 'test-data'), join(dir, 'test-data'), { recursive: true });
  }
};

async function rows(databaseUrl: string, sql: string) {
  const client = new Client({ connectionString: databaseUrl });
  await client.connect();
  try {
    return (await client.query(sql)).rows;
  } finally {
    await client.end();
  }
}

describe('PgEnvironmentProvisioner', () => {
  it('rejects a runId that is not 32 hex chars, running nothing', async () => {
    const calls: string[] = [];
    const provisioner = new PgEnvironmentProvisioner({
      adminUrl: 'postgres://fake/postgres',
      workRoot: tmpdir(),
      repoDir: repoRoot,
      run: async (cmd) => void calls.push(cmd),
    });
    for (const bad of ['x; DROP DATABASE postgres', 'ABC', 'a'.repeat(31), `${'a'.repeat(31)}"`]) {
      await expect(provisioner.create(bad, 'main')).rejects.toThrow('runId');
    }
    expect(calls).toEqual([]);
  });

  it('rejects without a sandbox user, running nothing', async () => {
    vi.stubEnv('TEST_RUN_ALLOW_UNSANDBOXED', '');
    vi.stubEnv('TEST_RUN_SANDBOX_UID', '');
    vi.stubEnv('TEST_RUN_SANDBOX_GID', '');
    const calls: string[] = [];
    const provisioner = new PgEnvironmentProvisioner({
      adminUrl: 'postgres://fake/postgres',
      workRoot: tmpdir(),
      repoDir: repoRoot,
      run: async (cmd) => void calls.push(cmd),
    });
    try {
      await expect(provisioner.create('a'.repeat(32), 'main')).rejects.toThrow('TEST_RUN_SANDBOX_UID');
      expect(calls).toEqual([]);
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it('rejects when no admin database is configured', async () => {
    const provisioner = new PgEnvironmentProvisioner({ adminUrl: undefined, workRoot: tmpdir(), repoDir: repoRoot, run: fakeRun });
    await expect(provisioner.create('a'.repeat(32), 'main')).rejects.toThrow('TEST_RUN_ADMIN_DATABASE_URL');
  });
});

describe.skipIf(!url)('PgEnvironmentProvisioner (set TEST_DATABASE_URL to run)', () => {
  const workRoot = mkdtempSync(join(tmpdir(), 'provisioner-'));
  const provisioner = new PgEnvironmentProvisioner({ adminUrl: url, workRoot, repoDir: repoRoot, run: fakeRun });
  const id = () => [...Array(32)].map(() => Math.floor(Math.random() * 16).toString(16)).join('');
  const made: Awaited<ReturnType<typeof provisioner.create>>[] = [];
  beforeAll(() => vi.stubEnv('TEST_RUN_ALLOW_UNSANDBOXED', 'true'));
  afterAll(async () => {
    vi.unstubAllEnvs();
    for (const env of made) await provisioner.destroy(env);
  });

  it('gives the suites their own role, never the admin credentials', async () => {
    const env = await provisioner.create(id(), 'main');
    made.push(env);
    const admin = new URL(url as string);
    const own = new URL(env.databaseUrl);
    expect(own.username).not.toBe(admin.username);
    expect(own.password).not.toBe(admin.password);
    const [{ rolcreatedb, rolsuper }] = await rows(
      env.databaseUrl,
      `SELECT rolcreatedb, rolsuper FROM pg_roles WHERE rolname = current_user`,
    );
    expect({ rolcreatedb, rolsuper }).toEqual({ rolcreatedb: false, rolsuper: false });
    await provisioner.destroy(env);
    expect(await rows(url as string, `SELECT 1 FROM pg_roles WHERE rolname = '${own.username}'`)).toEqual([]);
  });

  it('a second environment holds only the seeded data (AC4)', async () => {
    const a = await provisioner.create(id(), 'main');
    made.push(a);
    await rows(a.databaseUrl, `INSERT INTO players (id, balance) VALUES ('00000000-0000-4000-8000-0000000000ff', 1)`);
    await rows(a.databaseUrl, 'DELETE FROM technician_working_hours');
    await rows(a.databaseUrl, 'DELETE FROM technicians');
    await provisioner.destroy(a);

    const b = await provisioner.create(id(), 'main');
    made.push(b);
    expect(await rows(b.databaseUrl, 'SELECT count(*)::int AS n FROM technicians')).toEqual([{ n: SEEDED_TECHNICIANS }]);
    expect(await rows(b.databaseUrl, `SELECT id FROM players WHERE id = '00000000-0000-4000-8000-0000000000ff'`)).toEqual([]);
  });

  it('two live environments have different databases and ports', async () => {
    const a = await provisioner.create(id(), 'main');
    const b = await provisioner.create(id(), 'main');
    made.push(a, b);
    expect(a.databaseUrl).not.toBe(b.databaseUrl);
    expect(new Set([a.apiPort, a.webPort, b.apiPort, b.webPort]).size).toBe(4);
  });

  it('destroy is idempotent and drops the database', async () => {
    const env = await provisioner.create(id(), 'main');
    await provisioner.destroy(env);
    await provisioner.destroy(env);
    await expect(rows(env.databaseUrl, 'SELECT 1')).rejects.toThrow();
  });
});
