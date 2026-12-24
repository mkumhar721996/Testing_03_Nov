import { afterEach, describe, expect, it, vi } from 'vitest';
import { sandboxEnv, sandboxIdentity } from './sandbox-env';

afterEach(() => vi.unstubAllEnvs());

describe('sandboxEnv', () => {
  it('passes only the allowlist, never secrets or the API HOME', () => {
    vi.stubEnv('GITHUB_TOKEN', 'fake-github-token');
    vi.stubEnv('HOME', '/home/fake-api-user');
    const env = sandboxEnv({ HOME: '/tmp/fake-home', API_PORT: '1' });
    expect(env.GITHUB_TOKEN).toBeUndefined();
    expect(env.HOME).toBe('/tmp/fake-home');
    expect(env.API_PORT).toBe('1');
    expect(sandboxEnv().HOME).toBeUndefined();
  });
});

describe('sandboxIdentity', () => {
  it('fails closed when not configured', () => {
    vi.stubEnv('TEST_RUN_SANDBOX_UID', '');
    vi.stubEnv('TEST_RUN_SANDBOX_GID', '');
    vi.stubEnv('TEST_RUN_ALLOW_UNSANDBOXED', '');
    expect(() => sandboxIdentity()).toThrow('refusing to run');
  });

  it('is undefined only with the explicit opt-out', () => {
    vi.stubEnv('TEST_RUN_SANDBOX_UID', '');
    vi.stubEnv('TEST_RUN_SANDBOX_GID', '');
    vi.stubEnv('TEST_RUN_ALLOW_UNSANDBOXED', 'true');
    expect(sandboxIdentity()).toBeUndefined();
  });

  it('reads an unprivileged uid and gid', () => {
    vi.stubEnv('TEST_RUN_SANDBOX_UID', '1500');
    vi.stubEnv('TEST_RUN_SANDBOX_GID', '1501');
    expect(sandboxIdentity()).toEqual({ uid: 1500, gid: 1501 });
  });

  it('refuses root or a malformed id', () => {
    vi.stubEnv('TEST_RUN_SANDBOX_UID', '0');
    vi.stubEnv('TEST_RUN_SANDBOX_GID', '1501');
    expect(() => sandboxIdentity()).toThrow('positive integers');
  });
});
