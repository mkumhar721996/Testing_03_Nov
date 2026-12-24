import { randomUUID } from 'node:crypto';
import type { FixStatus, NewFix, StoredFix, TestFixRepository } from './test-fix.repository';

export class FakeTestFixRepository implements TestFixRepository {
  private readonly fixes: StoredFix[] = [];

  async propose(p: NewFix): Promise<StoredFix> {
    const existing = this.fixes.find((f) => f.fingerprint === p.fingerprint);
    if (existing) return { ...existing };
    const fix: StoredFix = {
      ...p,
      id: randomUUID(),
      status: 'pending',
      decidedBy: null,
      decidedAt: null,
      createdAt: new Date(),
    };
    this.fixes.push(fix);
    return { ...fix };
  }

  async get(id: string): Promise<StoredFix | undefined> {
    const fix = this.fixes.find((f) => f.id === id);
    return fix && { ...fix };
  }

  async list(status?: FixStatus): Promise<StoredFix[]> {
    return this.fixes.filter((f) => !status || f.status === status).map((f) => ({ ...f }));
  }

  async decide(id: string, status: 'approved' | 'rejected', by: string): Promise<StoredFix | undefined> {
    const fix = this.fixes.find((f) => f.id === id && f.status === 'pending');
    if (!fix) return undefined;
    Object.assign(fix, { status, decidedBy: by, decidedAt: new Date() });
    return { ...fix };
  }
}
