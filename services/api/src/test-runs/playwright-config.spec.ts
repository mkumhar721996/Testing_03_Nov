import { describe, expect, it } from 'vitest';
import config from '../../playwright.config';

describe('playwright configs pin retries to 0', () => {
  it('the API suite never re-runs a failed test (AC12)', () => {
    expect(config.retries).toBe(0);
  });

  it('the API suite takes its port from API_PORT and passes DATABASE_URL on', () => {
    const server = config.webServer as { env: Record<string, string>; url: string };
    expect(server.env).toHaveProperty('DATABASE_URL');
    expect(server.url).toContain(`:${process.env.API_PORT ?? 3100}/`);
  });
});
