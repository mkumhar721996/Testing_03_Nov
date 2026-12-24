export interface RunFailure {
  project: 'web' | 'api';
  file: string;
  title: string;
  status: 'failed' | 'flaky';
  assertion: string;
  errorMessage: string;
  failingStep: string;
  expected?: string;
  received?: string;
  line?: number;
  traceLink?: string;
  screenshotLink?: string;
}

interface PwError {
  message?: string;
  location?: { file?: string; line?: number; column?: number };
}
interface PwStep {
  title?: string;
  error?: PwError;
  steps?: PwStep[];
}
interface PwAttachment {
  name?: string;
  path?: string;
}
interface PwResult {
  status?: string;
  error?: PwError;
  steps?: PwStep[];
  attachments?: PwAttachment[];
}
interface PwTest {
  projectName?: string;
  status?: string;
  results?: PwResult[];
}
interface PwSpec {
  title?: string;
  file?: string;
  line?: number;
  tests?: PwTest[];
}
interface PwSuite {
  file?: string;
  specs?: PwSpec[];
  suites?: PwSuite[];
}

/** Where each project keeps its specs; Playwright reports `file` relative to the project's testDir. */
const TEST_DIRS = { web: 'apps/web/e2e', api: 'services/api/test/e2e' } as const;
const ANSI = new RegExp(`${String.fromCharCode(27)}\\[[0-9;]*m`, 'g');

function repoFile(project: 'web' | 'api', file: string): string {
  const f = file.replace(/\\/g, '/');
  return /^(apps|services)\//.test(f) ? f : `${TEST_DIRS[project]}/${f}`;
}

function projectOf(test: PwTest, file: string): 'web' | 'api' {
  if (test.projectName === 'web' || test.projectName === 'api') return test.projectName;
  return file.includes('apps/web') ? 'web' : 'api';
}

function firstFailedStep(steps: PwStep[] | undefined): PwStep | undefined {
  for (const s of steps ?? []) {
    if (s.error) return s;
    const inner = firstFailedStep(s.steps);
    if (inner) return inner;
  }
  return undefined;
}

function literal(message: string, label: 'Expected' | 'Received'): string | undefined {
  return new RegExp(`^${label}:[ \\t]*(.+?)[ \\t]*$`, 'm').exec(message)?.[1];
}

function link(base: string, path: string | undefined): string | undefined {
  if (!path) return undefined;
  return base ? `${base.replace(/\/+$/, '')}/${path.replace(/^\/+/, '')}` : path;
}

function* specsOf(suite: PwSuite, file?: string): Generator<{ spec: PwSpec; file: string }> {
  const here = suite.file ?? file ?? '';
  for (const spec of suite.specs ?? []) yield { spec, file: spec.file ?? here };
  for (const child of suite.suites ?? []) yield* specsOf(child, here);
}

/** Turns the Playwright JSON reporter output into the failed and flaky tests, with their evidence. */
export function parsePlaywrightReport(json: unknown, artifactsBaseUrl: string): RunFailure[] {
  const root = (json ?? {}) as PwSuite;
  const failures: RunFailure[] = [];
  for (const { spec, file } of specsOf(root)) {
    for (const test of spec.tests ?? []) {
      const status = test.status === 'unexpected' ? 'failed' : test.status === 'flaky' ? 'flaky' : undefined;
      if (!status) continue;
      const results = test.results ?? [];
      const result =
        status === 'flaky'
          ? results.find((r) => r.status !== 'passed' && r.error)
          : [...results].reverse().find((r) => r.error);
      const project = projectOf(test, file);
      const errorMessage = (result?.error?.message ?? 'No error message recorded.').replace(ANSI, '');
      const location = result?.error?.location;
      const step = firstFailedStep(result?.steps);
      const attachment = (name: string) => result?.attachments?.find((a) => a.name === name)?.path;
      failures.push({
        project,
        file: repoFile(project, file),
        title: spec.title ?? '',
        status,
        assertion: errorMessage.split('\n')[0].replace(/\s+\/\/.*$/, ''),
        errorMessage,
        failingStep:
          step?.title ?? (location ? `${location.file}:${location.line}:${location.column}` : 'unknown'),
        expected: literal(errorMessage, 'Expected'),
        received: literal(errorMessage, 'Received'),
        line: location?.line,
        traceLink: link(artifactsBaseUrl, attachment('trace')),
        screenshotLink: link(artifactsBaseUrl, attachment('screenshot')),
      });
    }
  }
  return failures;
}
