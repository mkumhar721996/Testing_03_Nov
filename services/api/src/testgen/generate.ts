import { randomUUID } from 'node:crypto';
import { placeTest } from './placeTest';
import type {
  FlaggedCriterion,
  GeneratedFile,
  GenerationDeps,
  GenerationRequest,
  GenerationResult,
} from './types';

function body(req: GenerationRequest, covered: string[], flagged: FlaggedCriterion[]): string {
  const lines = [
    `Generated tests for release \`${req.release}\`, requested by ${req.requestedBy}.`,
    '',
    '## Criteria covered',
    ...(covered.length ? covered.map((c) => `- ${c}`) : ['- none']),
  ];
  if (flagged.length) {
    lines.push('', '## Needs a person', 'No test was written for these approved criteria:');
    for (const f of flagged) lines.push(`- ${f.storyId} #${f.number}: ${f.text} — ${f.reason}`);
  }
  return lines.join('\n');
}

/** The only way a generation run starts: called by a person through the CLI. */
export async function requestGeneration(req: GenerationRequest, deps: GenerationDeps): Promise<GenerationResult> {
  if (!req.requestedBy.trim()) throw new Error('requestedBy is required: a person must request a generation run');
  const runId = (deps.newRunId ?? (() => `run${randomUUID().slice(0, 8)}`))();

  // Approval filtering happens before the author is ever called.
  const approved = (await deps.readTracker(req.trackerPath)).filter((c) => c.approved);

  const files: GeneratedFile[] = [];
  const covered: string[] = [];
  const flagged: FlaggedCriterion[] = [];
  for (const c of approved) {
    const flag = (reason: string) => flagged.push({ storyId: c.storyId, number: c.number, text: c.text, reason });
    const authored = await deps.author.author(c);
    if (authored.verdict === 'flag') {
      flag(authored.reason);
      continue;
    }
    try {
      files.push(placeTest(authored, c.storyId, c.number));
      covered.push(`${c.storyId} #${c.number}: ${c.text}`);
    } catch (e) {
      flag(`Generated test rejected: ${(e as Error).message}`);
    }
  }

  const checked = await deps.checks(files);
  if (!checked.ok) throw new Error(`Static checks failed on the generated tests:\n${checked.output}`);

  const { url } = await deps.publisher.publish({
    branch: `testgen/${req.release}-${runId}`,
    baseBranch: deps.baseBranch,
    files,
    title: `Generated tests for ${req.release}`,
    body: body(req, covered, flagged),
  });
  return { runId, files, flagged, url };
}
