const ALLOWED = ['PATH', 'CI'] as const;

/**
 * The environment for anything that runs code from the ref under test (installs and suites). Only an
 * allowlist passes: the API's own secrets (GITHUB_TOKEN, admin database URL, webhook and API tokens)
 * must never reach code a pull request controls. The database URL, ports and a throwaway HOME come in
 * through `extra`; the API's own HOME is never passed.
 */
export function sandboxEnv(extra: Record<string, string> = {}): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = {};
  for (const key of ALLOWED) {
    const value = process.env[key];
    if (value !== undefined) env[key] = value;
  }
  return { ...env, ...extra };
}

export interface SandboxIdentity {
  uid: number;
  gid: number;
}

/**
 * The unprivileged OS user that code from the ref under test runs as (TEST_RUN_SANDBOX_UID and
 * TEST_RUN_SANDBOX_GID). Running as a different user keeps that code from reading the API process's
 * environment through /proc or the API user's files. Fails closed: throws when they are not set, unless
 * TEST_RUN_ALLOW_UNSANDBOXED=true is set explicitly (local development only), which returns undefined.
 */
export function sandboxIdentity(): SandboxIdentity | undefined {
  const uid = Number(process.env.TEST_RUN_SANDBOX_UID);
  const gid = Number(process.env.TEST_RUN_SANDBOX_GID);
  if (!process.env.TEST_RUN_SANDBOX_UID || !process.env.TEST_RUN_SANDBOX_GID) {
    if (process.env.TEST_RUN_ALLOW_UNSANDBOXED === 'true') return undefined;
    throw new Error(
      'TEST_RUN_SANDBOX_UID and TEST_RUN_SANDBOX_GID are not set: refusing to run code from the ref as the API user',
    );
  }
  if (!Number.isInteger(uid) || !Number.isInteger(gid) || uid <= 0 || gid <= 0) {
    throw new Error('TEST_RUN_SANDBOX_UID and TEST_RUN_SANDBOX_GID must be positive integers');
  }
  return { uid, gid };
}
