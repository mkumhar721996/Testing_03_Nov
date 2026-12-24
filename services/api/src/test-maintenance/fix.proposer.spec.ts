import { describe, expect, it } from 'vitest';
import { proposeFix } from './fix.proposer';
import type { RunFailure } from './playwright-report';

const failure: RunFailure = {
  project: 'api',
  file: 'services/api/test/e2e/health.spec.ts',
  title: 'health',
  status: 'failed',
  assertion: 'expect(received).toBe(expected)',
  errorMessage: '',
  failingStep: 'GET /health',
  expected: '"ok"',
  received: '"healthy"',
  line: 6,
};

describe('proposeFix', () => {
  it('swaps the expected literal for the received one, keeping the source quote style', () => {
    expect(proposeFix(failure, "  expect(body).toBe('ok')")).toEqual({
      file: failure.file,
      line: 6,
      before: "  expect(body).toBe('ok')",
      after: "  expect(body).toBe('healthy')",
    });
  });

  it('swaps a number literal', () => {
    const f = { ...failure, expected: '200', received: '201' };
    expect(proposeFix(f, 'expect(res.status()).toBe(200)')?.after).toBe('expect(res.status()).toBe(201)');
  });

  it('returns undefined when the expected literal is not found exactly once on the line', () => {
    expect(proposeFix(failure, "expect(body).toBe('other')")).toBeUndefined();
    expect(proposeFix(failure, "expect(a).toBe('ok'); expect(b).toBe('ok')")).toBeUndefined();
    expect(proposeFix(failure, undefined)).toBeUndefined();
  });

  it('returns undefined without a line, or without both literals', () => {
    expect(proposeFix({ ...failure, line: undefined }, "toBe('ok')")).toBeUndefined();
    expect(proposeFix({ ...failure, received: undefined }, "toBe('ok')")).toBeUndefined();
  });

  it('does not match a number inside a longer number', () => {
    const f = { ...failure, expected: '20', received: '21' };
    expect(proposeFix(f, 'expect(n).toBe(200)')).toBeUndefined();
  });
});
