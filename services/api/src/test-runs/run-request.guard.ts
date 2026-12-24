import { type CanActivate, type ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { timingSafeEqual } from 'node:crypto';

/** Constant-time string comparison that tolerates different lengths. */
export function safeEqual(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

/**
 * Protects the run routes with `Authorization: Bearer ${TEST_RUN_API_TOKEN}`.
 * It fails closed: while the token is unset every request is refused.
 */
@Injectable()
export class RunRequestGuard implements CanActivate {
  canActivate(ctx: ExecutionContext): boolean {
    const token = process.env.TEST_RUN_API_TOKEN;
    const req = ctx.switchToHttp().getRequest<{ headers: Record<string, string | undefined> }>();
    if (!token || !safeEqual(req.headers.authorization ?? '', `Bearer ${token}`)) {
      throw new ForbiddenException('A valid run token is required');
    }
    return true;
  }
}
