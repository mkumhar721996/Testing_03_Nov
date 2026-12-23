import { execFile } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { rm } from 'node:fs/promises';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { Client } from 'pg';
import type { EnvironmentProvisioner, TestEnvironment } from './environment.provisioner';
import { sandboxEnv } from './sandbox-env';

const execFileAsync = promisify(execFile);
const RUN_ID = /^[0-9a-f]{32}$/;
const SETUP_TIMEOUT_MS = 600_000;

export type CommandRunner = (cmd: string, args: string[], cwd: string) => Promise<void>;

const runCommand: CommandRunner = async (cmd, args, cwd) => {
  await execFileAsync(cmd, args, { cwd, env: sandboxEnv(), timeout: SETUP_TIMEOUT_MS, maxBuffer: 10_000_000 });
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
    const env: TestEnvironment = {
      runId,
      workdir: join(this.workRoot, runId),
      databaseUrl: this.databaseUrl(runId),
      apiPort: 0,
      webPort: 0,
    };
    try {
      // A pull request head may not be in the local repository yet.
      await this.run('git', ['fetch', '--no-tags', 'origin'], this.repoDir).catch(() => undefined);
      await this.run('git', ['worktree', 'add', '--detach', env.workdir, ref], this.repoDir);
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
    } finally {
      await admin.end().catch(() => undefined);
    }
    await this.run('git', ['worktree', 'remove', '--force', env.workdir], this.repoDir).catch(() => undefined);
    await rm(env.workdir, { recursive: true, force: true });
  }

  private databaseUrl(runId: string): string {
    const url = new URL(this.adminUrl as string);
    url.pathname = `/${dbName(runId)}`;
    return url.toString();
  }

  private async createDatabase(env: TestEnvironment): Promise<void> {
    const admin = new Client({ connectionString: this.adminUrl });
    await admin.connect();
    try {
      await admin.query(`CREATE DATABASE ${dbName(env.runId)}`);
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
