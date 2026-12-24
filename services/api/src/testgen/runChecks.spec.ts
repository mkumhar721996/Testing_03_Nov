import { existsSync, readFileSync } from 'node:fs';
import { mkdtempSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { type CommandRunner, runChecks } from './runChecks';

const webFile = 'apps/web/e2e/generated/S-1-ac1.spec.ts';
const apiFile = 'services/api/test/e2e/generated/S-2-ac1.spec.ts';

function setup(exit: { tsc: number; quality: number }) {
  const root = mkdtempSync(join(tmpdir(), 'checks-'));
  mkdirSync(join(root, 'apps/web'), { recursive: true });
  mkdirSync(join(root, 'services/api'), { recursive: true });
  const calls: { cmd: string; args: string[]; cwd: string }[] = [];
  const includes: string[][] = [];
  const extendsSeen: string[] = [];
  const run: CommandRunner = async (cmd, args, cwd) => {
    calls.push({ cmd, args, cwd });
    if (args.includes('--noEmit')) {
      const cfgPath = join(cwd, args[args.indexOf('-p') + 1]);
      const cfg = JSON.parse(readFileSync(cfgPath, 'utf8'));
      includes.push(cfg.include);
      extendsSeen.push(cfg.extends);
      return { code: exit.tsc, output: 'tsc output' };
    }
    return { code: exit.quality, output: 'secrets output' };
  };
  return { root, run, calls, includes, extendsSeen };
}

describe('runChecks', () => {
  it('passes when tsc and the secrets check pass, checking exactly the generated files (AC11)', async () => {
    const s = setup({ tsc: 0, quality: 0 });
    const res = await runChecks([webFile], s.run, s.root);
    expect(res.ok).toBe(true);
    expect(s.includes).toEqual([[join(s.root, webFile)]]);
    expect(s.extendsSeen).toEqual(['./tsconfig.json']);
    expect(s.calls.some((c) => c.args.includes('secrets'))).toBe(true);
  });

  it('removes the temporary tsconfig afterwards', async () => {
    const s = setup({ tsc: 0, quality: 0 });
    await runChecks([webFile, apiFile], s.run, s.root);
    expect(s.includes).toHaveLength(2);
    expect(existsSync(join(s.root, 'apps/web/tsconfig.testgen.json'))).toBe(false);
    expect(existsSync(join(s.root, 'services/api/tsconfig.testgen.json'))).toBe(false);
  });

  it('fails when tsc fails', async () => {
    const s = setup({ tsc: 2, quality: 0 });
    expect((await runChecks([webFile], s.run, s.root)).ok).toBe(false);
  });

  it('runs both checks and reports both outputs when both fail', async () => {
    const s = setup({ tsc: 2, quality: 1 });
    const res = await runChecks([webFile], s.run, s.root);
    expect(res.ok).toBe(false);
    expect(res.output).toContain('tsc');
    expect(res.output).toContain('secrets');
  });

  it('has nothing to check when no file was generated', async () => {
    const s = setup({ tsc: 2, quality: 1 });
    expect(await runChecks([], s.run, s.root)).toEqual({ ok: true, output: '' });
    expect(s.calls).toHaveLength(0);
  });
});
