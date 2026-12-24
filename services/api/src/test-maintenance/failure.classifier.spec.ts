import { describe, expect, it } from 'vitest';
import { classify, type ProductChange } from './failure.classifier';
import type { RunFailure } from './playwright-report';

const base: RunFailure = {
  project: 'api',
  file: 'services/api/test/e2e/health.spec.ts',
  title: 'health',
  status: 'failed',
  assertion: 'expect(received).toBe(expected)',
  errorMessage: 'Expected: "ok"\nReceived: "healthy"',
  failingStep: 'GET /health',
};
const mismatch: RunFailure = { ...base, expected: '"ok"', received: '"healthy"' };
const timeout: RunFailure = { ...base, assertion: 'Timeout 5000ms exceeded', errorMessage: 'Timeout 5000ms exceeded' };
const changed: ProductChange = { ref: 'r1', productChanged: true, changedFiles: ['a.ts'] };
const unchanged: ProductChange = { ref: 'r1', productChanged: false, changedFiles: [] };

describe('classify', () => {
  it('returns exactly one of the two labels for a failure after a product change', () => {
    expect(classify(mismatch, changed, true)).toBe('test needs updating');
    expect(classify(timeout, changed, false)).toBe('possible product bug');
  });

  it('labels a mismatch without a derivable fix as a possible product bug', () => {
    expect(classify(mismatch, changed, false)).toBe('possible product bug');
  });

  it('labels a consistent failure with no product change as a possible product bug', () => {
    expect(classify(mismatch, unchanged, true)).toBe('possible product bug');
  });

  it('flaky with no product change is unstable', () => {
    expect(classify({ ...base, status: 'flaky' }, unchanged, false)).toBe('unstable');
  });

  it('does not call a flaky test unstable when the product changed', () => {
    expect(classify({ ...mismatch, status: 'flaky' }, changed, true)).toBe('test needs updating');
  });
});
