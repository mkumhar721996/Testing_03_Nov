import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import { GitPublisher } from './gitPublisher';
import type { Proposal } from './types';

const git = (cwd: string, ...args: string[]) =>
  execFileSync('git', args, { cwd, encoding: 'utf8' });

const proposal: Proposal = {
  branch: 'testgen/r1-run1',
  baseBranch: 'main',
  title: 'Generated tests for r1',
  body: 'body',
  files: [
    { path: 'apps/web/e2e/generated/S-1-ac1.spec.ts', content: '// web\n' },
    { path: 'services/api/test/e2e/generated/S-2-ac1.spec.ts', content: '// api\n' },
  ],
};

let remote: string;
let local: string;
let ghCalls: string[][];
let publisher: GitPublisher;

beforeEach(() => {
  const root = mkdtempSync(join(tmpdir(), 'publisher-'));
  remote = join(root, 'remote.git');
  local = join(root, 'local');
  git(root, 'init', '--bare', '-b', 'main', remote);
  git(root, 'clone', remote, local);
  git(local, 'config', 'user.name', 'tester');
  git(local, 'config', 'user.email', 'tester@example.test');
  writeFileSync(join(local, 'README.md'), 'hi\n');
  git(local, 'add', '.');
  git(local, 'commit', '-m', 'init');
  git(local, 'push', 'origin', 'HEAD:main');
  ghCalls = [];
  publisher = new GitPublisher(local, async (args) => {
    ghCalls.push(args);
    return 'https://example.test/pr/7\n';
  });
});

const remoteBranches = () => git(remote, 'branch', '--format=%(refname:short)').split('\n');
const lsTree = (ref: string) => git(remote, 'ls-tree', '-r', '--name-only', ref);

describe('GitPublisher', () => {
  it('pushes a testgen branch and opens a PR against the base branch (AC4)', async () => {
    const { url } = await publisher.publish(proposal);
    expect(url).toBe('https://example.test/pr/7');
    expect(remoteBranches()).toContain('testgen/r1-run1');
    expect(lsTree('testgen/r1-run1')).toContain('apps/web/e2e/generated/S-1-ac1.spec.ts');
    expect(lsTree('testgen/r1-run1').trim().split('\n')).toHaveLength(3);
    expect(ghCalls).toHaveLength(1);
    expect(ghCalls[0].slice(0, 2)).toEqual(['pr', 'create']);
    expect(ghCalls[0]).toContain('--base');
    expect(ghCalls[0][ghCalls[0].indexOf('--base') + 1]).toBe('main');
    expect(ghCalls[0][ghCalls[0].indexOf('--head') + 1]).toBe('testgen/r1-run1');
  });

  it('never puts the files on the base branch, nor merges, whatever the review says (AC5)', async () => {
    const before = git(remote, 'rev-parse', 'main');
    await publisher.publish(proposal);
    expect(lsTree('main')).not.toContain('generated');
    expect(git(remote, 'rev-parse', 'main')).toBe(before);
    expect(ghCalls.some((c) => c.some((a) => /merge/.test(a)))).toBe(false);
    // The publisher issues nothing after `pr create`, so an approved PR changes nothing here.
    expect(ghCalls.map((c) => c.slice(0, 2).join(' '))).toEqual(['pr create']);
    expect(lsTree('main')).not.toContain('generated');
  });

  it('refuses the base branch and non-testgen branches (AC5)', async () => {
    await expect(publisher.publish({ ...proposal, branch: 'main' })).rejects.toThrow(/base branch/);
    await expect(publisher.publish({ ...proposal, branch: 'feature/x' })).rejects.toThrow(/testgen\//);
    expect(ghCalls).toHaveLength(0);
    expect(remoteBranches().filter((b) => b.startsWith('testgen/'))).toEqual([]);
  });

  it('refuses files outside the generated folders', async () => {
    await expect(
      publisher.publish({ ...proposal, files: [{ path: '../evil.ts', content: 'x' }] }),
    ).rejects.toThrow(/generated/);
  });
});
