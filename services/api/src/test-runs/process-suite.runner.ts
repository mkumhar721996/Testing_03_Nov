import { spawn } from 'node:child_process';
import { join } from 'node:path';
import type { TestEnvironment } from './environment.provisioner';
import type { Suite, SuiteOutcome, SuiteRunner } from './suite.runner';

const SUITE_DIR: Record<Suite, string> = { web: 'apps/web', api: 'services/api' };
const DEFAULT_TIMEOUT_MS = 300_000;

export interface ProcessSuiteRunnerOptions {
  command?: string;
  args?: string[];
  timeoutMs?: number;
}

/** Runs one package's Playwright suite (`pnpm e2e`) as its own process, once, with no retries. */
export class ProcessSuiteRunner implements SuiteRunner {
  private readonly command: string;
  private readonly args: string[];
  private readonly timeoutMs: number;

  constructor(options: ProcessSuiteRunnerOptions = {}) {
    this.command = options.command ?? 'pnpm';
    this.args = options.args ?? ['e2e', '--reporter=json'];
    this.timeoutMs = options.timeoutMs ?? (Number(process.env.TEST_RUN_TIMEOUT_MS) || DEFAULT_TIMEOUT_MS);
  }

  run(suite: Suite, env: TestEnvironment): Promise<SuiteOutcome> {
    return new Promise((resolve) => {
      const done = (result: SuiteOutcome['result'], failedTests = 0, detail?: string) =>
        resolve({ suite, result, failedTests, detail });
      // The insecure header-identity flags must never be on in a run.
      const { ALLOW_INSECURE_HEADER_IDENTITY: _a, ALLOW_INSECURE_ADMIN_HEADER: _b, ...base } = process.env;
      const child = spawn(this.command, this.args, {
        cwd: join(env.workdir, SUITE_DIR[suite]),
        env: {
          ...base,
          DATABASE_URL: env.databaseUrl,
          WEB_PORT: String(env.webPort),
          API_PORT: String(env.apiPort),
          CI: 'true',
        },
        detached: true,
        stdio: ['ignore', 'pipe', 'pipe'],
      });
      let stdout = '';
      let stderr = '';
      let timedOut = false;
      child.stdout.on('data', (d) => (stdout += d));
      child.stderr.on('data', (d) => (stderr = (stderr + d).slice(-2000)));
      const timer = setTimeout(() => {
        timedOut = true;
        try {
          if (child.pid) process.kill(-child.pid, 'SIGKILL');
        } catch {
          child.kill('SIGKILL');
        }
      }, this.timeoutMs);
      child.on('error', (err) => {
        clearTimeout(timer);
        done('errored', 0, err.message);
      });
      child.on('close', (code) => {
        clearTimeout(timer);
        if (timedOut) return done('errored', 0, `${suite} suite exceeded the time limit of ${this.timeoutMs} ms`);
        const unexpected = readUnexpected(stdout);
        if (unexpected !== null && unexpected > 0) return done('failed', unexpected);
        if (unexpected !== null && code === 0) return done('passed');
        done('errored', 0, stderr.trim() || `${suite} suite exited with code ${code} and no usable report`);
      });
    });
  }
}

/** The JSON reporter prints one object on stdout, possibly after the package manager's banner lines. */
function readUnexpected(stdout: string): number | null {
  const start = stdout.indexOf('{');
  const end = stdout.lastIndexOf('}');
  if (start < 0 || end < start) return null;
  try {
    const unexpected = JSON.parse(stdout.slice(start, end + 1))?.stats?.unexpected;
    return typeof unexpected === 'number' ? unexpected : null;
  } catch {
    return null;
  }
}
