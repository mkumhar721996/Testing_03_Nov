import type { GeneratedFile, TestVerdict } from './types';

const DIRS = {
  web: 'apps/web/e2e/generated',
  api: 'services/api/test/e2e/generated',
} as const;

export function placeTest(a: TestVerdict, storyId: string, n: number): GeneratedFile {
  if (!/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(storyId) || storyId.includes('..')) {
    throw new Error(`Unsafe story id "${storyId}"`);
  }
  const label = `${storyId} criterion ${n}`;
  if (!/from\s+['"]@playwright\/test['"]/.test(a.code)) {
    throw new Error(`Test for ${label} must import from @playwright/test`);
  }
  if (!/\btest\(/.test(a.code)) throw new Error(`Test for ${label} contains no test( call`);
  if (a.kind === 'api' && !/\brequest\.(get|post|put|patch|delete|head|fetch)\(/.test(a.code)) {
    throw new Error(`API test for ${label} must call the Application API through the request fixture`);
  }
  if (a.kind === 'web' && !/\bpage\b/.test(a.code)) {
    throw new Error(`Web test for ${label} must drive the web app through page`);
  }
  const header = `// Generated from tracker story ${storyId}, criterion ${n} (Excel tracker). Proposed for review.\n`;
  return { path: `${DIRS[a.kind]}/${storyId}-ac${n}.spec.ts`, content: header + a.code };
}
