import { timingSafeEqual } from 'node:crypto';
import { type CanActivate, type ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';

/** The shared secret the test agent sends as `Authorization: Bearer <token>`. */
export const INGEST_TOKEN_ENV = 'TEST_RESULTS_INGEST_TOKEN';

/**
 * Stand-in until the auth story lands, like AdminGuard. It fails closed: when TEST_RESULTS_INGEST_TOKEN is unset
 * every ingest call is refused; otherwise the bearer token must match exactly (constant-time compare).
 */
@Injectable()
export class IngestGuard implements CanActivate {
  canActivate(ctx: ExecutionContext): boolean {
    const req = ctx.switchToHttp().getRequest<{ headers: Record<string, string | undefined> }>();
    const expected = process.env[INGEST_TOKEN_ENV];
    const header = req.headers.authorization ?? '';
    const given = header.startsWith('Bearer ') ? header.slice('Bearer '.length) : null;
    if (!expected || given === null || !sameToken(given, expected)) {
      throw new ForbiddenException('Only the test agent can post run results');
    }
    return true;
  }
}

function sameToken(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}
