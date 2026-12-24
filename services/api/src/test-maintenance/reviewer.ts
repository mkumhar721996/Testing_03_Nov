import { ForbiddenException } from '@nestjs/common';
import type { Identity } from '../capacity/identity';

/** The one role that approves or rejects a proposed test fix. */
export const REVIEWER_ROLE = 'admin' as const;

/** Throws 403 unless the identity holds the reviewer role. */
export function assertReviewer(identity: Identity): void {
  if (identity?.role !== REVIEWER_ROLE) {
    throw new ForbiddenException('Only the reviewer role can do this.');
  }
}
