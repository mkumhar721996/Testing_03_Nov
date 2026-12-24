import { describe, expect, it } from 'vitest';
import { parsePlaywrightReport } from './playwright-report';

const ESC = String.fromCharCode(27);
const message = `${ESC}[2mexpect(${ESC}[22m${ESC}[31mreceived${ESC}[39m${ESC}[2m).${ESC}[22mtoBe${ESC}[2m(${ESC}[22m${ESC}[32mexpected${ESC}[39m${ESC}[2m)${ESC}[22m // Object.is equality\n\nExpected: ${ESC}[32m"ok"${ESC}[39m\nReceived: ${ESC}[31m"healthy"${ESC}[39m`;

function attachments(dir: string) {
  return [
    { name: 'trace', path: `${dir}/trace.zip`, contentType: 'application/zip' },
    { name: 'screenshot', path: `${dir}/test-failed-1.png`, contentType: 'image/png' },
  ];
}

function failedTest(projectName: string, dir: string) {
  return {
    projectName,
    status: 'unexpected',
    results: [
      {
        status: 'failed',
        error: { message, location: { file: '/repo/x.spec.ts', line: 6, column: 22 } },
        steps: [{ title: 'GET /health' }, { title: 'expect.toBe', error: { message } }],
        attachments: attachments(dir),
      },
    ],
  };
}

const fixture = {
  suites: [
    {
      title: 'health.spec.ts',
      file: 'health.spec.ts',
      specs: [{ title: 'api health', file: 'health.spec.ts', line: 3, tests: [failedTest('api', 'health')] }],
    },
    {
      title: 'app.spec.ts',
      file: 'app.spec.ts',
      suites: [
        {
          title: 'nested',
          specs: [{ title: 'web home', file: 'app.spec.ts', line: 3, tests: [failedTest('web', 'home')] }],
        },
      ],
    },
    {
      title: 'ok.spec.ts',
      specs: [
        { title: 'fine', file: 'ok.spec.ts', tests: [{ projectName: 'api', status: 'expected', results: [{ status: 'passed' }] }] },
      ],
    },
  ],
};

describe('parsePlaywrightReport', () => {
  it('reports a broken web test and a broken api test as failing', () => {
    const failures = parsePlaywrightReport(fixture, 'https://artifacts.example');
    expect(failures.map((f) => [f.project, f.status])).toEqual([
      ['api', 'failed'],
      ['web', 'failed'],
    ]);
  });

  it('extracts evidence, strips ANSI codes and builds artifact links', () => {
    const [api, web] = parsePlaywrightReport(fixture, 'https://artifacts.example/');
    expect(api).toMatchObject({
      file: 'services/api/test/e2e/health.spec.ts',
      title: 'api health',
      assertion: 'expect(received).toBe(expected)',
      expected: '"ok"',
      received: '"healthy"',
      failingStep: 'expect.toBe',
      line: 6,
      traceLink: 'https://artifacts.example/health/trace.zip',
      screenshotLink: 'https://artifacts.example/health/test-failed-1.png',
    });
    expect(api.errorMessage).not.toContain(ESC);
    expect(api.errorMessage).toContain('Received: "healthy"');
    expect(web.file).toBe('apps/web/e2e/app.spec.ts');
  });

  it('reports a flaky test from its first failed attempt and falls back to the error location as the step', () => {
    const flaky = {
      suites: [
        {
          specs: [
            {
              title: 'sometimes',
              file: 'health.spec.ts',
              tests: [
                {
                  projectName: 'api',
                  status: 'flaky',
                  results: [
                    { status: 'failed', error: { message: 'Timeout 5000ms exceeded', location: { file: '/r/h.spec.ts', line: 9, column: 3 } }, steps: [], attachments: [] },
                    { status: 'passed' },
                  ],
                },
              ],
            },
          ],
        },
      ],
    };
    const [f] = parsePlaywrightReport(flaky, '');
    expect(f).toMatchObject({ status: 'flaky', failingStep: '/r/h.spec.ts:9:3', assertion: 'Timeout 5000ms exceeded' });
    expect(f.expected).toBeUndefined();
    expect(f.traceLink).toBeUndefined();
  });

  it('returns nothing for a report without failures or a malformed report', () => {
    expect(parsePlaywrightReport({}, '')).toEqual([]);
    expect(parsePlaywrightReport(null, '')).toEqual([]);
  });
});
