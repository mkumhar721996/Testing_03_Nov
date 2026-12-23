import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { createHmac } from 'node:crypto';
import type { AddressInfo } from 'node:net';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { RunRequestGuard } from './run-request.guard';
import type { TestRun } from './test-run.model';
import { TestRunService } from './test-run.service';
import { TestRunsController } from './test-runs.controller';

const run: TestRun = { id: 'r1', trigger: 'on_demand', ref: 'main', status: 'running', startedAt: new Date() };
const SECRET = 'fake-webhook-secret';

let app: INestApplication;
let base: string;
const service = { start: vi.fn(), get: vi.fn() };

beforeEach(async () => {
  vi.stubEnv('TEST_RUN_API_TOKEN', 'fake-token');
  vi.stubEnv('TEST_RUN_WEBHOOK_SECRET', SECRET);
  service.start.mockReset().mockResolvedValue(run);
  service.get.mockReset().mockResolvedValue(null);
  const moduleRef = await Test.createTestingModule({
    controllers: [TestRunsController],
    providers: [RunRequestGuard, { provide: TestRunService, useValue: service }],
  }).compile();
  app = moduleRef.createNestApplication({ rawBody: true });
  await app.listen(0);
  base = `http://127.0.0.1:${(app.getHttpServer().address() as AddressInfo).port}`;
});

afterEach(async () => {
  await app.close();
  vi.unstubAllEnvs();
});

const authed = { authorization: 'Bearer fake-token', 'content-type': 'application/json' };
const sign = (body: string, secret = SECRET) => `sha256=${createHmac('sha256', secret).update(body).digest('hex')}`;
const payload = (action: string, headRepo = 'o/r') =>
  JSON.stringify({
    action,
    number: 7,
    pull_request: { head: { sha: 'abc123', repo: { full_name: headRepo } } },
    repository: { full_name: 'o/r' },
  });
const webhook = (body: string, signature?: string) =>
  fetch(`${base}/test-runs/changes`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...(signature ? { 'x-hub-signature-256': signature } : {}) },
    body,
  });

describe('TestRunsController', () => {
  it('POST /test-runs starts one run for both suites and returns 202 running (AC1, AC3)', async () => {
    const res = await fetch(`${base}/test-runs`, { method: 'POST', headers: authed, body: JSON.stringify({ ref: 'dev' }) });
    expect(res.status).toBe(202);
    expect(await res.json()).toEqual({ id: 'r1', status: 'running' });
    expect(service.start).toHaveBeenCalledTimes(1);
    expect(service.start).toHaveBeenCalledWith({ trigger: 'on_demand', ref: 'dev' });
  });

  it('POST /test-runs defaults the ref to main', async () => {
    await fetch(`${base}/test-runs`, { method: 'POST', headers: authed, body: '{}' });
    expect(service.start).toHaveBeenCalledWith({ trigger: 'on_demand', ref: 'main' });
  });

  it('POST /test-runs refuses a ref that looks like an option', async () => {
    const res = await fetch(`${base}/test-runs`, { method: 'POST', headers: authed, body: '{"ref":"--upload-pack=x"}' });
    expect(res.status).toBe(400);
    expect(service.start).not.toHaveBeenCalled();
  });

  it('POST /test-runs without the token is refused (AC3)', async () => {
    const res = await fetch(`${base}/test-runs`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' });
    expect(res.status).toBe(403);
    expect(service.start).not.toHaveBeenCalled();
  });

  it('refuses everything while no token is configured', async () => {
    vi.stubEnv('TEST_RUN_API_TOKEN', '');
    const res = await fetch(`${base}/test-runs`, { method: 'POST', headers: { ...authed, authorization: 'Bearer ' }, body: '{}' });
    expect(res.status).toBe(403);
  });

  it('GET /test-runs/:id returns the status (AC6)', async () => {
    service.get.mockResolvedValue({ ...run, status: 'passed', finishedAt: new Date() });
    const res = await fetch(`${base}/test-runs/r1`, { headers: authed });
    expect(res.status).toBe(200);
    expect((await res.json()).status).toBe('passed');
  });

  it('GET /test-runs/:id answers 404 for an unknown id', async () => {
    expect((await fetch(`${base}/test-runs/nope`, { headers: authed })).status).toBe(404);
  });

  it('a signed pull_request opened webhook starts a change run (AC2)', async () => {
    const body = payload('opened');
    const res = await webhook(body, sign(body));
    expect(res.status).toBe(202);
    expect(service.start).toHaveBeenCalledWith({ trigger: 'change', ref: 'abc123', changeId: '7', repository: 'o/r' });
  });

  it('a pull request from a fork is not run', async () => {
    const body = payload('opened', 'attacker/r');
    const res = await webhook(body, sign(body));
    expect(res.status).toBe(200);
    expect(service.start).not.toHaveBeenCalled();
  });

  it('a bad signature is refused (AC2)', async () => {
    const body = payload('opened');
    expect((await webhook(body, sign(body, 'other-secret'))).status).toBe(401);
    expect((await webhook(body)).status).toBe(401);
    expect(service.start).not.toHaveBeenCalled();
  });

  it('an unset secret is refused', async () => {
    vi.stubEnv('TEST_RUN_WEBHOOK_SECRET', '');
    const body = payload('opened');
    expect((await webhook(body, sign(body, ''))).status).toBe(503);
    expect(service.start).not.toHaveBeenCalled();
  });

  it('action closed is ignored', async () => {
    const body = payload('closed');
    const res = await webhook(body, sign(body));
    expect(res.status).toBe(200);
    expect(service.start).not.toHaveBeenCalled();
  });
});
