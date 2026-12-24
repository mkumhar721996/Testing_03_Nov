import { rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import type { CheckResult } from './types';

export type CommandRunner = (cmd: string, args: string[], cwd: string) => Promise<{ code: number; output: string }>;

const COMPONENTS = ['apps/web', 'services/api'];
const TMP_TSCONFIG = 'tsconfig.testgen.json';

/**
 * The repo has no ESLint or Prettier, so the existing checks that apply are TypeScript
 * (the component tsconfig does not cover e2e folders, hence a temporary config including
 * only the generated files) and the arc-quality `secrets` check. Both always run.
 */
export async function runChecks(files: string[], run: CommandRunner, root: string): Promise<CheckResult> {
  if (files.length === 0) return { ok: true, output: '' };
  const results: { label: string; code: number; output: string }[] = [];

  for (const component of COMPONENTS) {
    const mine = files.filter((f) => f.startsWith(`${component}/`));
    if (mine.length === 0) continue;
    const cwd = join(root, component);
    const cfg = join(cwd, TMP_TSCONFIG);
    writeFileSync(cfg, JSON.stringify({ extends: './tsconfig.json', include: mine.map((f) => resolve(root, f)) }));
    try {
      const r = await run('npx', ['tsc', '--noEmit', '-p', TMP_TSCONFIG], cwd);
      results.push({ label: `tsc (${component})`, ...r });
    } finally {
      rmSync(cfg, { force: true });
    }
  }

  const q = await run('arc-quality', ['run', '--check', 'secrets', '--worktree'], root);
  results.push({ label: 'secrets (arc-quality)', ...q });

  return {
    ok: results.every((r) => r.code === 0),
    output: results.map((r) => `== ${r.label}: exit ${r.code}\n${r.output}`).join('\n'),
  };
}
