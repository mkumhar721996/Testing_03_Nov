import type { RunFailure } from './playwright-report';

export type Outcome = 'test needs updating' | 'possible product bug' | 'unstable';

export interface ProductChange {
  ref: string;
  productChanged: boolean;
  changedFiles: string[];
}

/**
 * The one outcome per failure. Deliberately narrow: only a value mismatch after a product change,
 * for which a fix can be derived (`canFix`), is a test that needs updating.
 */
export function classify(f: RunFailure, change: ProductChange, canFix: boolean): Outcome {
  if (f.status === 'flaky' && !change.productChanged) return 'unstable';
  const mismatch = f.expected !== undefined && f.received !== undefined;
  if (change.productChanged && mismatch && canFix) return 'test needs updating';
  return 'possible product bug';
}
