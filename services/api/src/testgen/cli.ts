import { execFile } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { promisify } from 'node:util';
import { requestGeneration } from './generate';
import { GitPublisher } from './gitPublisher';
import { LlmTestAuthor } from './llmTestAuthor';
import { type CommandRunner, runChecks } from './runChecks';
import { readTracker } from './trackerReader';

const exec = promisify(execFile);

const run: CommandRunner = async (cmd, args, cwd) => {
  try {
    const { stdout, stderr } = await exec(cmd, args, { cwd });
    return { code: 0, output: stdout + stderr };
  } catch (e) {
    const err = e as { code?: number; stdout?: string; stderr?: string };
    return { code: typeof err.code === 'number' ? err.code : 1, output: `${err.stdout ?? ''}${err.stderr ?? ''}` };
  }
};

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

async function main(): Promise<void> {
  const root = process.env.TESTGEN_REPO_ROOT ?? join(__dirname, '..', '..', '..', '..');
  const release = arg('release');
  const trackerPath = arg('tracker') ?? process.env.TESTGEN_TRACKER_PATH;
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!release) throw new Error('Usage: pnpm testgen --release <name> --tracker <path.xlsx>');
  if (!trackerPath) throw new Error('Give the tracker with --tracker or TESTGEN_TRACKER_PATH');
  if (!apiKey) throw new Error('Set ANTHROPIC_API_KEY (see README.md, "Test generation")');
  const requestedBy = process.env.TESTGEN_REQUESTED_BY ?? process.env.USER ?? '';
  const baseBranch = /^base_branch:\s*(\S+)/m.exec(readFileSync(join(root, '.arc/config/quality.yaml'), 'utf8'))?.[1];
  if (!baseBranch) throw new Error('base_branch is not set in .arc/config/quality.yaml');

  const result = await requestGeneration(
    { release, requestedBy, trackerPath },
    {
      readTracker,
      author: new LlmTestAuthor(apiKey, process.env.TESTGEN_MODEL),
      baseBranch,
      publisher: new GitPublisher(root, async (args) => (await exec('gh', args, { cwd: root })).stdout),
      // The checks need the files on disk; they are written, checked and removed again.
      async checks(files) {
        for (const f of files) {
          mkdirSync(dirname(join(root, f.path)), { recursive: true });
          writeFileSync(join(root, f.path), f.content);
        }
        try {
          return await runChecks(files.map((f) => f.path), run, root);
        } finally {
          for (const f of files) rmSync(join(root, f.path), { force: true });
        }
      },
    },
  );
  console.log(`Proposed change: ${result.url} (${result.files.length} tests, ${result.flagged.length} flagged)`);
}

if (require.main === module) {
  main().catch((e) => {
    console.error((e as Error).message);
    process.exit(1);
  });
}
