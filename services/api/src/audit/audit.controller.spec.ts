import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Identity } from '../capacity/identity';
import { AuditController } from './audit.controller';
import { AUDIT_REPOSITORY } from './audit.repository';
import { AuditService } from './audit.service';
import { FakeAuditRepository } from './fake-audit.repository';

const adminA: Identity = { userId: 'a1', role: 'admin', operatorId: 'opA', userName: 'Marta Silva' };
const owner: Identity = { userId: 'p1', role: 'platform_owner' };
const headers = (role: string, operator?: string) => ({
  'x-user-id': 'u1',
  'x-user-role': role,
  ...(operator ? { 'x-operator-id': operator } : {}),
});

describe('AuditController', () => {
  let app: INestApplication;
  let audit: AuditService;
  let base: string;
  let id: string;

  beforeAll(async () => {
    process.env.ALLOW_INSECURE_HEADER_IDENTITY = 'true';
    const moduleRef = await Test.createTestingModule({
      controllers: [AuditController],
      providers: [AuditService, { provide: AUDIT_REPOSITORY, useClass: FakeAuditRepository }],
    }).compile();
    app = moduleRef.createNestApplication();
    await app.listen(0);
    base = await app.getUrl();
    audit = app.get(AuditService);
    id = (
      await audit.record(adminA, {
        recordType: 'operator_setting',
        recordLabel: 'Slot capacity',
        field: 'Visit limit',
        before: null,
        after: '5',
      })
    ).id;
  });
  afterAll(async () => {
    delete process.env.ALLOW_INSECURE_HEADER_IDENTITY;
    await app.close();
  });

  it('lists the entries for the caller', async () => {
    const res = await fetch(`${base}/audit-entries`, { headers: headers('admin', 'opA') });
    const body = (await res.json()) as { scope: string; entries: { id: string }[] };
    expect(body.scope).toBe('operator');
    expect(body.entries.map((e) => e.id)).toContain(id);
  });

  it('refuses a customer', async () => {
    const res = await fetch(`${base}/audit-entries`, { headers: headers('customer') });
    expect(res.status).toBe(403);
  });

  it('leaves an entry unchanged when an edit is attempted (AC5)', async () => {
    const before = (await audit.list(owner, {})).entries[0];
    for (const method of ['PUT', 'PATCH', 'POST']) {
      for (const path of [`/audit-entries/${id}`, '/audit-entries']) {
        const res = await fetch(`${base}${path}`, {
          method,
          headers: { ...headers('admin', 'opA'), 'content-type': 'application/json' },
          body: JSON.stringify({ after: 'changed' }),
        });
        expect([404, 405]).toContain(res.status);
      }
    }
    expect((await audit.list(owner, {})).entries[0]).toEqual(before);
    expect(Object.getOwnPropertyNames(FakeAuditRepository.prototype).filter((k) => k !== 'constructor').sort()).toEqual([
      'append',
      'list',
      'operatorIds',
    ]);
  });

  it('keeps an entry when a delete is attempted (AC6)', async () => {
    const res = await fetch(`${base}/audit-entries/${id}`, { method: 'DELETE', headers: headers('admin', 'opA') });
    expect([404, 405]).toContain(res.status);
    const list = await fetch(`${base}/audit-entries`, { headers: headers('platform_owner') });
    expect(((await list.json()) as { entries: { id: string }[] }).entries.map((e) => e.id)).toContain(id);
  });
});
