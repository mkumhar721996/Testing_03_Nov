// TEMPORARY stand-in until SSO sign-in lands (ADR-0012); replace this module only.
// It trusts the x-user-id and x-user-role headers, so anyone can claim admin until then.
import { ForbiddenException, UnauthorizedException, createParamDecorator, type ExecutionContext } from '@nestjs/common';

/** `admin` is the operator admin; `platform_owner` may read every operator's audit trail but gains no write rights. */
export interface Identity {
  userId: string;
  role: 'admin' | 'customer' | 'platform_owner';
  /** From the x-operator-id header until sessions carry it. */
  operatorId?: string;
  /** From the x-user-name header; shown in the audit trail. */
  userName?: string;
}

export const DEFAULT_OPERATOR_ID = 'default';

/** The operator an identity acts for. */
export function operatorOf(identity: Identity): string {
  return identity.operatorId ?? DEFAULT_OPERATOR_ID;
}

/**
 * Throws 401 when the user id is missing or the role is unknown.
 * Headers are unverified, so they are refused unless ALLOW_INSECURE_HEADER_IDENTITY=true
 * (development and tests only; never set it where the API is reachable by untrusted callers).
 */
export function identityFromHeaders(userId?: string, role?: string, operatorId?: string, userName?: string): Identity {
  if (process.env.ALLOW_INSECURE_HEADER_IDENTITY !== 'true') {
    throw new UnauthorizedException('Sign in to continue.');
  }
  if (!userId || (role !== 'admin' && role !== 'customer' && role !== 'platform_owner')) {
    throw new UnauthorizedException('Sign in to continue.');
  }
  return { userId, role, ...(operatorId ? { operatorId } : {}), ...(userName ? { userName } : {}) };
}

/** Throws 403 unless the identity is an admin. */
export function assertAdmin(identity: Identity): void {
  if (identity?.role !== 'admin') {
    throw new ForbiddenException('Only admins can do this.');
  }
}

/**
 * For routes already behind AdminGuard: the acting admin for the audit trail. Unlike CurrentIdentity it
 * never refuses the request; a caller that sends no x-user-id is recorded as "unknown".
 */
export const AdminActor = createParamDecorator((_data: unknown, ctx: ExecutionContext): Identity => {
  const headers = ctx.switchToHttp().getRequest().headers as Record<string, string | undefined>;
  const userName = headers['x-user-name'];
  const operatorId = headers['x-operator-id'];
  return {
    userId: headers['x-user-id'] || 'unknown',
    role: 'admin',
    ...(operatorId ? { operatorId } : {}),
    ...(userName ? { userName } : {}),
  };
});

/** Controller parameter: the identity resolved from the request headers. */
export const CurrentIdentity = createParamDecorator((_data: unknown, ctx: ExecutionContext): Identity => {
  const headers = ctx.switchToHttp().getRequest().headers as Record<string, string | undefined>;
  return identityFromHeaders(
    headers['x-user-id'],
    headers['x-user-role'],
    headers['x-operator-id'],
    headers['x-user-name'],
  );
});
