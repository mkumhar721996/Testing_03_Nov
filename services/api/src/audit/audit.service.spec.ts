import { ForbiddenException } from '@nestjs/common';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Identity } from '../capacity/identity';
import { AuditService } from './audit.service';
import { FakeAuditRepository } from './fake-audit.repository';

const adminA: Identity = { userId: 'a1', role: 'admin', operatorId: 'opA', userName: 'Marta Silva' };
const adminB: Identity = { userId: 'b1', role: 'admin', operatorId: 'opB', userName: 'Ben Ode' };
const owner: Identity = { userId: 'p1', role: 'platform_owner', userName: 'Pat Owner' };
const customer: Identity = { userId: 'c1', role: 'customer' };
const input = {
  recordType: 'operator_setting',
  recordLabel: 'Slot capacity',
  field: 'Visit limit',
  before: null,
  after: '5',
} as const;

describe('AuditService', () => {
  let service: AuditService;

  beforeEach(async () => {
    service = new AuditService(new FakeAuditRepository());
    await service.record(adminA, input);
    await service.record(adminB, input);
  });

  it('names the staff member, operator, time and values in the entry (AC1, AC8, AC9)', async () => {
    const [entry] = (await service.list(adminA, {})).entries;
    expect(entry).toMatchObject({
      actorId: 'a1',
      actorName: 'Marta Silva',
      actorRole: 'admin',
      operatorId: 'opA',
      before: null,
      after: '5',
    });
    expect(Number.isNaN(Date.parse(entry.createdAt))).toBe(false);
  });

  it('shows an operator admin only their own operator (AC2)', async () => {
    const rows = await service.list(adminA, { operatorId: 'opB' });
    expect(rows.scope).toBe('operator');
    expect(rows.entries.map((e) => e.operatorId)).toEqual(['opA']);
  });

  it('shows the platform owner entries for operator A (AC3)', async () => {
    const all = await service.list(owner, {});
    expect(all.scope).toBe('all');
    expect(all.entries.map((e) => e.operatorId)).toContain('opA');
  });

  it('shows the platform owner entries for operator B (AC4)', async () => {
    const all = await service.list(owner, {});
    expect(all.entries.map((e) => e.operatorId)).toContain('opB');
    expect([...all.operators].sort()).toEqual(['opA', 'opB']);
    expect((await service.list(owner, { operatorId: 'opB' })).entries.map((e) => e.operatorId)).toEqual(['opB']);
  });

  it('refuses a customer', async () => {
    await expect(service.list(customer, {})).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('keeps the old and new value of an edit (AC7)', async () => {
    await service.record(adminA, { ...input, before: '5', after: '9' });
    expect((await service.list(adminA, {})).entries[0]).toMatchObject({ before: '5', after: '9' });
  });

  it('stores operator records like the other types', async () => {
    await service.record(adminA, {
      recordType: 'operator_record',
      recordLabel: 'Operator',
      field: 'Name',
      before: null,
      after: 'Blue Anchor',
    });
    expect((await service.list(owner, {})).entries[0]).toMatchObject({
      recordType: 'operator_record',
      actorId: adminA.userId,
    });
    expect((await service.list(adminB, {})).entries.map((e) => e.recordType)).not.toContain('operator_record');
    expect((await service.list(owner, { recordType: 'operator_record' })).entries).toHaveLength(1);
  });

  it('lets the platform owner record a change to another operator', async () => {
    await service.record(owner, { ...input, operatorId: 'opC' });
    expect((await service.list(owner, { operatorId: 'opC' })).entries[0]).toMatchObject({
      actorId: 'p1',
      operatorId: 'opC',
    });
  });
});
