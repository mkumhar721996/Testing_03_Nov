import { mkdirSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { TestEnvironment } from './environment.provisioner';
import { ProcessSuiteRunner } from './process-suite.runner';

function envWithDirs(): TestEnvironment {
  const workdir = mkdtempSync(join(tmpdir(), 'suite-runner-'));
  mkdirSync(join(workdir, 'apps/web'), { recursive: true });
  mkdirSync(join(workdir, 'services/api'), { recursive: true });
  return { runId: 'a'.repeat(32), workdir, databaseUrl: 'postgres://fake/db', apiPort: 4101, webPort: 4102 };
}

/** A stand-in for `pnpm e2e` that prints what the test script says. */
const node = (script: string) => new ProcessSuiteRunner({ command: process.execPath, args: ['-e', script] });

describe('ProcessSuiteRunner', () => {
  beforeEach(() => vi.stubEnv('TEST_RUN_ALLOW_UNSANDBOXED', 'true'));
  afterEach(() => vi.unstubAllEnvs());

  it('ends errored without a sandbox user, running nothing', async () => {
    vi.stubEnv('TEST_RUN_ALLOW_UNSANDBOXED', '');
    vi.stubEnv('TEST_RUN_SANDBOX_UID', '');
    vi.stubEnv('TEST_RUN_SANDBOX_GID', '');
    const outcome = await node(`process.exit(0)`).run('api', envWithDirs());
    expect(outcome.result).toBe('errored');
    expect(outcome.detail).toContain('TEST_RUN_SANDBOX_UID');
  });

  it('spawns the e2e script in the API package with its database and port (AC9)', async () => {
    const script = `
      const ok = process.cwd().endsWith('services/api') && process.env.DATABASE_URL === 'postgres://fake/db'
        && process.env.API_PORT === '4101' && process.env.CI === 'true' && !process.env.ALLOW_INSECURE_ADMIN_HEADER;
      if (!ok) process.exit(2);
      console.log(JSON.stringify({ stats: { expected: 1, unexpected: 0 } }));`;
    expect(await node(script).run('api', envWithDirs())).toMatchObject({ suite: 'api', result: 'passed' });
  });

  it('does not pass the API secrets to the suite', async () => {
    vi.stubEnv('GITHUB_TOKEN', 'fake-github-token');
    vi.stubEnv('TEST_RUN_ADMIN_DATABASE_URL', 'postgres://fake/admin');
    vi.stubEnv('TEST_RUN_WEBHOOK_SECRET', 'fake-secret');
    const script = `
      const leaked = ['GITHUB_TOKEN', 'TEST_RUN_ADMIN_DATABASE_URL', 'TEST_RUN_WEBHOOK_SECRET'].some((k) => k in process.env);
      if (leaked) process.exit(2);
      console.log(JSON.stringify({ stats: { unexpected: 0 } }));`;
    try {
      expect((await node(script).run('api', envWithDirs())).result).toBe('passed');
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it('spawns the e2e script in the web package with its port', async () => {
    const script = `
      if (!process.cwd().endsWith('apps/web') || process.env.WEB_PORT !== '4102') process.exit(2);
      console.log(JSON.stringify({ stats: { unexpected: 0 } }));`;
    expect((await node(script).run('web', envWithDirs())).result).toBe('passed');
  });

  it('a JSON report with unexpected > 0 is failed (AC11)', async () => {
    const script = `console.log('> pnpm e2e'); console.log(JSON.stringify({ stats: { unexpected: 2 } })); process.exit(1);`;
    expect(await node(script).run('web', envWithDirs())).toMatchObject({ result: 'failed', failedTests: 2 });
  });

  it('a non-zero exit with no report is errored (AC11)', async () => {
    expect((await node(`process.exit(1)`).run('web', envWithDirs())).result).toBe('errored');
  });

  it('a non-zero exit with a clean report is errored', async () => {
    const script = `console.log(JSON.stringify({ stats: { unexpected: 0 } })); process.exit(1);`;
    expect((await node(script).run('api', envWithDirs())).result).toBe('errored');
  });

  it('a run past the time limit is killed and errored', async () => {
    const runner = new ProcessSuiteRunner({
      command: process.execPath,
      args: ['-e', 'setTimeout(() => {}, 60000)'],
      timeoutMs: 200,
    });
    const outcome = await runner.run('api', envWithDirs());
    expect(outcome.result).toBe('errored');
    expect(outcome.detail).toContain('time limit');
  });

  it('a command that cannot start is errored', async () => {
    const runner = new ProcessSuiteRunner({ command: '/nonexistent/command', args: [] });
    expect((await runner.run('api', envWithDirs())).result).toBe('errored');
  });
});
