import { describe, expect, it } from 'vitest';
import { placeTest } from './placeTest';
import type { TestVerdict } from './types';

const webCode = `import { test, expect } from '@playwright/test';
test('journey', async ({ page }) => {
  await page.goto('/');
  await expect(page).toHaveURL(/\\//);
});`;
const apiCode = `import { test, expect } from '@playwright/test';
test('health', async ({ request }) => {
  const res = await request.get('/health');
  expect(res.ok()).toBeTruthy();
});`;

const web = (code: string): TestVerdict => ({ verdict: 'test', kind: 'web', fileName: 'x', code });
const api = (code: string): TestVerdict => ({ verdict: 'test', kind: 'api', fileName: 'x', code });

describe('placeTest', () => {
  it('puts a web journey under the web app and drives a page (AC2)', () => {
    const out = placeTest(web(webCode), 'S-2', 3);
    expect(out.path).toBe('apps/web/e2e/generated/S-2-ac3.spec.ts');
    expect(out.content).toContain('page.goto(');
    expect(out.content).toMatch(/^\/\/ Generated from tracker story S-2, criterion 3/);
  });

  it('rejects web code that never uses page', () => {
    expect(() => placeTest(web(apiCode), 'S-2', 3)).toThrow(/page/);
  });

  it('puts an API behaviour under the API and uses the request fixture (AC3)', () => {
    const out = placeTest(api(apiCode), 'S-3', 1);
    expect(out.path).toBe('services/api/test/e2e/generated/S-3-ac1.spec.ts');
    expect(out.content).toMatch(/request\.(get|post|put|patch|delete)\(/);
  });

  it('rejects API code that does not call through request', () => {
    expect(() => placeTest(api(webCode), 'S-3', 1)).toThrow(/request/);
  });

  it('rejects code that is not a Playwright test (AC1)', () => {
    expect(() => placeTest(api(`const a = 1;`), 'S-3', 1)).toThrow(/@playwright\/test/);
    expect(() => placeTest(api(`import { test } from '@playwright/test';`), 'S-3', 1)).toThrow(/test\(/);
  });

  it('rejects story ids that would escape the generated folder', () => {
    expect(() => placeTest(api(apiCode), '../x', 1)).toThrow(/story id/);
  });
});
