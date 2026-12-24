import { execFile } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { promisify } from 'node:util';
import type { Proposal, ProposalPublisher } from './types';

const exec = promisify(execFile);

export type GhRunner = (args: string[]) => Promise<string>;

const GENERATED = /^(apps\/web\/e2e|services\/api\/test\/e2e)\/generated\/[A-Za-z0-9._-]+\.spec\.ts$/;

/**
 * Delivers files as a pull request from a new `testgen/` branch. It only ever pushes that branch;
 * it never merges and never pushes or commits to the base branch.
 */
export class GitPublisher implements ProposalPublisher {
  constructor(
    private readonly repoDir: string,
    private readonly gh: GhRunner,
  ) {}

  private async git(cwd: string, ...args: string[]): Promise<string> {
    return (await exec('git', args, { cwd })).stdout;
  }

  async publish(p: Proposal): Promise<{ url: string }> {
    if (p.branch === p.baseBranch) throw new Error(`Refusing to publish to the base branch "${p.baseBranch}"`);
    if (!p.branch.startsWith('testgen/')) throw new Error(`Branch "${p.branch}" must start with testgen/`);
    for (const f of p.files) {
      if (!GENERATED.test(f.path)) throw new Error(`"${f.path}" is not inside a generated/ test folder`);
    }

    await this.git(this.repoDir, 'fetch', 'origin', p.baseBranch);
    const dir = mkdtempSync(join(tmpdir(), 'testgen-'));
    const tree = join(dir, 'tree');
    await this.git(this.repoDir, 'worktree', 'add', '-b', p.branch, tree, `origin/${p.baseBranch}`);
    try {
      for (const f of p.files) {
        mkdirSync(dirname(join(tree, f.path)), { recursive: true });
        writeFileSync(join(tree, f.path), f.content);
      }
      if (p.files.length) await this.git(tree, 'add', '--', ...p.files.map((f) => f.path));
      await this.git(
        tree,
        '-c', 'user.name=testgen',
        '-c', 'user.email=testgen@users.noreply.invalid',
        'commit', '--allow-empty', '-m', p.title,
      );
      await this.git(tree, 'push', 'origin', `${p.branch}:refs/heads/${p.branch}`);
    } finally {
      await this.git(this.repoDir, 'worktree', 'remove', '--force', tree);
      rmSync(dir, { recursive: true, force: true });
    }
    const out = await this.gh([
      'pr', 'create', '--base', p.baseBranch, '--head', p.branch, '--title', p.title, '--body', p.body,
    ]);
    return { url: out.trim() };
  }
}
