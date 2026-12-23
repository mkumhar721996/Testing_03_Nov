const ALLOWED = ['PATH', 'HOME', 'CI'] as const;

/**
 * The environment for anything that runs code from the ref under test (installs and suites). Only an
 * allowlist passes: the API's own secrets (GITHUB_TOKEN, admin database URL, webhook and API tokens)
 * must never reach code a pull request controls. The database URL and ports come in through `extra`.
 */
export function sandboxEnv(extra: Record<string, string> = {}): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = {};
  for (const key of ALLOWED) {
    const value = process.env[key];
    if (value !== undefined) env[key] = value;
  }
  return { ...env, ...extra };
}
