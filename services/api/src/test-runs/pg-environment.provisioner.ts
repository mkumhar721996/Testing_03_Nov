import { execFile } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { chownSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { rm } from 'node:fs/promises';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { Client } from 'pg';
import type { EnvironmentProvisioner, TestEnvironment } from './environment.provisioner';
import { sandboxEnv, sandboxIdentity } from './sandbox-env';

const execFileAsync = promisify(execFile);
const RUN_ID = /^[0-9a-f]{32}$/;
const SETUP_TIMEOUT_MS = 600_000;

export type CommandRunner = (cmd: string, args: string[], cwd: string) => Promise<void>;

const runCommand: CommandRunner = async (cmd, args, cwd) => {
  const options = { cwd, timeout: SETUP_TIMEOUT_MS, maxBuffer: 10_000_000 };
  if (cmd !== 'pnpm') {
    // git and chown run no code from the ref under test, but still get no API secrets.
    await execFileAsync(cmd, args, { ...options, env: sandboxEnv({ HOME: process.env.HOME ?? '' }) });
    return;
  }
  // An install runs the ref's package manager configuration: unprivileged user, throwaway HOME.
  const identity = sandboxIdentity();
  const home = mkdtempSync(join(tmpdir(), 'testrun-home-'));
  try {
    if (identity) chownSync(home, identity.uid, identity.gid);
    await execFileAsync(cmd, args, { ...options, ...identity, env: sandboxEnv({ HOME: home }) });
  } finally {
    rmSync(home, { recursive: true, force: true });
  }
};

export interface ProvisionerOptions {
  adminUrl?: string;
  workRoot?: string;
  /** The repository whose refs are checked out. */
  repoDir?: string;
  run?: CommandRunner;
}

/**
 * A fresh environment is a checkout of the ref under test plus a database built from nothing with that
 * checkout's migrations and `test-data/seed.sql`. Nothing is reused between runs.
 */
export class PgEnvironmentProvisioner implements EnvironmentProvisioner {
  private readonly adminUrl: string | undefined;
  private readonly workRoot: string;
  private readonly repoDir: string;
  private readonly run: CommandRunner;

  constructor(options: ProvisionerOptions = {}) {
    this.adminUrl = 'adminUrl' in options ? options.adminUrl : process.env.TEST_RUN_ADMIN_DATABASE_URL;
    this.workRoot = options.workRoot ?? process.env.TEST_RUN_WORKDIR ?? tmpdir();
    this.repoDir = options.repoDir ?? process.cwd();
    this.run = options.run ?? runCommand;
  }

  async create(runId: string, ref: string): Promise<TestEnvironment> {
    // The runId becomes part of an identifier in SQL, so it is checked before anything else happens.
    if (!RUN_ID.test(runId)) throw new Error('runId must be 32 lowercase hex characters');
    if (!this.adminUrl) throw new Error('TEST_RUN_ADMIN_DATABASE_URL is not set');
    sandboxIdentity(); // fails closed before anything is created
    const env: TestEnvironment = {
      runId,
      workdir: join(this.workRoot, runId),
      databaseUrl: this.databaseUrl(runId, randomBytes(24).toString('hex')),
      apiPort: 0,
      webPort: 0,
    };
    try {
      // A pull request head may not be in the local repository yet.
      await this.run('git', ['fetch', '--no-tags', 'origin'], this.repoDir).catch(() => undefined);
      await this.run('git', ['worktree', 'add', '--detach', env.workdir, ref], this.repoDir);
      const identity = sandboxIdentity();
      if (identity) await this.run('chown', ['-R', `${identity.uid}:${identity.gid}`, env.workdir], this.repoDir);
      // Lifecycle scripts of the ref under test are not run during install.
      await this.run('pnpm', ['install', '--frozen-lockfile', '--ignore-scripts'], join(env.workdir, 'apps/web'));
      await this.run('pnpm', ['install', '--frozen-lockfile', '--ignore-scripts'], join(env.workdir, 'services/api'));
      await this.createDatabase(env);
      [env.apiPort, env.webPort] = await Promise.all([freePort(), freePort()]);
      return env;
    } catch (err) {
      await this.destroy(env);
      throw err;
    }
  }

  async destroy(env: TestEnvironment): Promise<void> {
    if (!RUN_ID.test(env.runId)) return;
    const admin = new Client({ connectionString: this.adminUrl });
    try {
      await admin.connect();
      await admin.query(`DROP DATABASE IF EXISTS ${dbName(env.runId)} WITH (FORCE)`);
      await admin.query(`DROP ROLE IF EXISTS ${dbName(env.runId)}`);
    } finally {
      await admin.end().catch(() => undefined);
    }
    await this.run('git', ['worktree', 'remove', '--force', env.workdir], this.repoDir).catch(() => undefined);
    await rm(env.workdir, { recursive: true, force: true });
  }

  /** The run's own role and database; the admin credentials never go into this URL. */
  private databaseUrl(runId: string, password: string): string {
    const url = new URL(this.adminUrl as string);
    url.pathname = `/${dbName(runId)}`;
    url.username = dbName(runId);
    url.password = password;
    return url.toString();
  }

  private async createDatabase(env: TestEnvironment): Promise<void> {
    const admin = new Client({ connectionString: this.adminUrl });
    await admin.connect();
    try {
      // The password is random hex, so it is safe as a literal. The role owns only this run's database.
      const password = new URL(env.databaseUrl).password;
      await admin.query(`CREATE ROLE ${dbName(env.runId)} LOGIN PASSWORD '${password}' NOSUPERUSER NOCREATEDB NOCREATEROLE`);
      await admin.query(`CREATE DATABASE ${dbName(env.runId)} OWNER ${dbName(env.runId)}`);
      await admin.query(`REVOKE ALL ON DATABASE ${dbName(env.runId)} FROM PUBLIC`);
    } finally {
      await admin.end();
    }
    const migrations = join(env.workdir, 'services/api/migrations');
    const files = readdirSync(migrations)
      .filter((f) => f.endsWith('.sql'))
      .sort()
      .map((f) => join(migrations, f));
    const client = new Client({ connectionString: env.databaseUrl });
    await client.connect();
    try {
      for (const file of [...files, join(env.workdir, 'test-data/seed.sql')]) {
        await client.query(readFileSync(file, 'utf8'));
      }
    } finally {
      await client.end();
    }
  }
}

/** Only ever called with a runId that matched RUN_ID. */
function dbName(runId: string): string {
  return `testrun_${runId}`;
}

function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const server = createServer();
    server.once('error', reject);
    server.listen(0, () => {
      const { port } = server.address() as { port: number };
      server.close(() => resolve(port));
    });
  });
}
