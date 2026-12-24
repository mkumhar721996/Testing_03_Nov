import type { ExecutionContext } from '@nestjs/common';
import { ForbiddenException } from '@nestjs/common';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { INGEST_TOKEN_ENV, IngestGuard } from './ingest.guard';

const ctx = (authorization?: string) =>
  ({
    switchToHttp: () => ({ getRequest: () => ({ headers: authorization ? { authorization } : {} }) }),
  }) as unknown as ExecutionContext;

afterEach(() => vi.unstubAllEnvs());

describe('IngestGuard', () => {
  it('refuses when TEST_RESULTS_INGEST_TOKEN is unset', () => {
    vi.stubEnv(INGEST_TOKEN_ENV, '');
    expect(() => new IngestGuard().canActivate(ctx('Bearer '))).toThrow(ForbiddenException);
    expect(() => new IngestGuard().canActivate(ctx('Bearer undefined'))).toThrow(ForbiddenException);
  });

  it.each([undefined, 'Bearer wrong-token', 'Bearer fake-token-extra', 'fake-token'])('refuses %s', (header) => {
    vi.stubEnv(INGEST_TOKEN_ENV, 'fake-token');
    expect(() => new IngestGuard().canActivate(ctx(header))).toThrow(ForbiddenException);
  });

  it('accepts the right token', () => {
    vi.stubEnv(INGEST_TOKEN_ENV, 'fake-token');
    expect(new IngestGuard().canActivate(ctx('Bearer fake-token'))).toBe(true);
  });
});
