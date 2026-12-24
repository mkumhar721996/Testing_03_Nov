export const TEST_FIX_REPOSITORY = Symbol('TEST_FIX_REPOSITORY');

export type FixStatus = 'pending' | 'approved' | 'rejected';

export interface FixEvidence {
  assertion: string;
  errorMessage: string;
  failingStep: string;
  traceLink?: string;
  screenshotLink?: string;
}

export interface NewFix {
  fingerprint: string;
  file: string;
  line: number;
  before: string;
  after: string;
  evidence: FixEvidence;
}

export interface StoredFix extends NewFix {
  id: string;
  status: FixStatus;
  decidedBy: string | null;
  decidedAt: Date | null;
  createdAt: Date;
}

export interface TestFixRepository {
  /** Inserts a pending proposal, or returns the existing one for the fingerprint unchanged (status is never reset). */
  propose(p: NewFix): Promise<StoredFix>;
  get(id: string): Promise<StoredFix | undefined>;
  list(status?: FixStatus): Promise<StoredFix[]>;
  /** Moves a pending fix to approved or rejected; returns undefined when it is not pending. */
  decide(id: string, status: 'approved' | 'rejected', by: string): Promise<StoredFix | undefined>;
}
