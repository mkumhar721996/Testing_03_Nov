import { describe, expect, it } from 'vitest';
import { ALLOWED_HEADERS } from './cors';

describe('cors allowed headers', () => {
  it('lets the web app send the stand-in identity headers', () => {
    expect(ALLOWED_HEADERS).toEqual(
      expect.arrayContaining(['x-user-id', 'x-user-role', 'x-operator-id', 'x-guest-id', 'content-type']),
    );
  });
});
