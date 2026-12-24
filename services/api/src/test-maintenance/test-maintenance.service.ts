import { createHash } from 'node:crypto';
import { ConflictException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import type { Identity } from '../capacity/identity';
import { classify, type ProductChange } from './failure.classifier';
import { proposeFix } from './fix.proposer';
import { parsePlaywrightReport, type RunFailure } from './playwright-report';
import { assertReviewer } from './reviewer';
import { FixConflictError, TEST_FILE_ACCESS, type TestFileAccess } from './test-file.access';
import { TEST_FIX_REPOSITORY, type FixStatus, type StoredFix, type TestFixRepository } from './test-fix.repository';

export const ARTIFACTS_BASE_URL = Symbol('ARTIFACTS_BASE_URL');

export interface FailureReport {
  project: 'web' | 'api';
  file: string;
  title: string;
  status: 'failing' | 'unstable';
  label?: 'test needs updating' | 'possible product bug';
  evidence?: { assertion: string; errorMessage: string; failingStep: string; traceLink?: string; screenshotLink?: string };
  fix?: { id: string; status: FixStatus; file: string; line: number; before: string; after: string };
}

export interface MaintenanceReport {
  changeRef: string;
  failures: FailureReport[];
  summary: { failing: number; unstable: number; pendingFixes: number };
}

function fingerprint(f: RunFailure): string {
  return createHash('sha256')
    .update(JSON.stringify([f.project, f.file, f.title, f.expected ?? null, f.received ?? null]))
    .digest('hex');
}

@Injectable()
export class TestMaintenanceService {
  constructor(
    @Inject(TEST_FIX_REPOSITORY) private readonly repo: TestFixRepository,
    @Inject(TEST_FILE_ACCESS) private readonly files: TestFileAccess,
    @Inject(ARTIFACTS_BASE_URL) private readonly artifactsBaseUrl: string,
  ) {}

  /** Labels each failure and records fixes as pending proposals. Never writes to a test file. */
  async ingest(report: unknown, change: ProductChange): Promise<MaintenanceReport> {
    const failures: FailureReport[] = [];
    for (const f of parsePlaywrightReport(report, this.artifactsBaseUrl)) {
      const proposal = await this.derive(f, change);
      const outcome = classify(f, change, proposal !== undefined);
      const evidence = {
        assertion: f.assertion,
        errorMessage: f.errorMessage,
        failingStep: f.failingStep,
        traceLink: f.traceLink,
        screenshotLink: f.screenshotLink,
      };
      const base = { project: f.project, file: f.file, title: f.title, evidence };
      if (outcome === 'unstable') {
        failures.push({ ...base, status: 'unstable' });
      } else if (outcome === 'test needs updating' && proposal) {
        const stored = await this.repo.propose({ ...proposal, fingerprint: fingerprint(f), evidence });
        failures.push({
          ...base,
          status: 'failing',
          label: outcome,
          fix: {
            id: stored.id,
            status: stored.status,
            file: stored.file,
            line: stored.line,
            before: stored.before,
            after: stored.after,
          },
        });
      } else {
        failures.push({ ...base, status: 'failing', label: 'possible product bug' });
      }
    }
    return {
      changeRef: change.ref,
      failures,
      summary: {
        failing: failures.filter((f) => f.status === 'failing').length,
        unstable: failures.filter((f) => f.status === 'unstable').length,
        pendingFixes: failures.filter((f) => f.fix?.status === 'pending').length,
      },
    };
  }

  async listFixes(identity: Identity, status?: FixStatus): Promise<StoredFix[]> {
    assertReviewer(identity);
    return this.repo.list(status);
  }

  /** Changes exactly the proposed line, then records the approval. 409 when not pending or the line changed. */
  async approve(identity: Identity, id: string): Promise<StoredFix> {
    assertReviewer(identity);
    const fix = await this.pendingFix(id);
    try {
      await this.files.replaceLine(fix.file, fix.line, fix.before, fix.after);
    } catch (err) {
      if (err instanceof FixConflictError) throw new ConflictException(err.message);
      throw err;
    }
    let decided: StoredFix | undefined;
    try {
      decided = await this.repo.decide(id, 'approved', identity.userId);
    } catch (err) {
      await this.files.replaceLine(fix.file, fix.line, fix.after, fix.before);
      throw err;
    }
    if (!decided) {
      // Someone decided it between our read and write: put the test back as it was.
      await this.files.replaceLine(fix.file, fix.line, fix.after, fix.before);
      throw new ConflictException('This fix was decided by someone else.');
    }
    return decided;
  }

  async reject(identity: Identity, id: string): Promise<StoredFix> {
    assertReviewer(identity);
    await this.pendingFix(id);
    const decided = await this.repo.decide(id, 'rejected', identity.userId);
    if (!decided) throw new ConflictException('This fix was decided by someone else.');
    return decided;
  }

  private async pendingFix(id: string): Promise<StoredFix> {
    const fix = await this.repo.get(id);
    if (!fix) throw new NotFoundException('No such fix.');
    if (fix.status !== 'pending') throw new ConflictException(`This fix is already ${fix.status}.`);
    return fix;
  }

  private async derive(f: RunFailure, change: ProductChange) {
    if (f.status === 'flaky' && !change.productChanged) return undefined;
    if (f.line === undefined) return undefined;
    const source = await this.files.readLine(f.file, f.line).catch(() => undefined);
    return proposeFix(f, source);
  }
}
