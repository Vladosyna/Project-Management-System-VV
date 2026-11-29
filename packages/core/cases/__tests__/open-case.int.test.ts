// cases.case.open and cases.caseDetail.read — E6 AC1–AC2: a case gets the next CS number, starts New and internal,
// with its devices; the owner is active staff; the store belongs to the case's client. Anonymised data only.
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import type { Actor } from '@ocs/contracts';
import { aStaffActor, countRows, createTestDatabase, runAsOwner, type TestDatabase } from '@ocs/testing';
import {
  Forbidden,
  NotFound,
  openTestKernel,
  RuleViolation,
  ValidationFailed,
  type TestKernel,
} from '../../kernel/index.ts';
import { createClient, createSite } from '../../org/index.ts';
import { openCase } from '../commands/open-case.ts';
import { caseDetail } from '../queries/case-detail.ts';
import { caseList } from '../queries/case-list.ts';

const pm = aStaffActor({ roles: ['pm'] });
const finance = aStaffActor({ roles: ['finance'] });
const admin = aStaffActor({ roles: ['admin'] });
let testDb: TestDatabase;
let t: TestKernel;
let clientA: string;
let clientB: string;
let siteA: string;
const audited = () => countRows(testDb.url, 'audit_event WHERE command = $1', [openCase.name]);
const account = (a: Actor) =>
  runAsOwner(
    testDb.url,
    `INSERT INTO auth."user" (id, name, email, kind) VALUES ($1, 'Person', $2, 'staff')`,
    [a.id, `${a.id}@example.com`],
  );
const input = (more: Record<string, unknown> = {}) => ({
  clientId: clientA,
  siteId: siteA,
  type: 'bug',
  priority: 'P1',
  ownerId: pm.id,
  title: 'Counts drop after firmware update',
  devices: ['sn0000001', 'SN0000001', 'SN0000002'],
  source: { kind: 'mail', ref: 'msg-1@example.test' },
  ...more,
});

beforeAll(async () => {
  testDb = await createTestDatabase(inject('postgresUrl'));
  t = await openTestKernel(testDb.url);
  t.grant(admin, createClient.permission, createSite.permission);
  ({ id: clientA } = await t.kernel.execute(
    createClient,
    admin,
    { shortCode: 'CLIENTA', name: 'Client A' },
    'test',
  ));
  ({ id: clientB } = await t.kernel.execute(
    createClient,
    admin,
    { shortCode: 'CLIENTB', name: 'Client B' },
    'test',
  ));
  const place = { countryCode: 'ES', cityCode: 'MAD', cityName: 'Madrid', name: 'Site 001', standard: 'S' };
  ({ id: siteA } = await t.kernel.execute(createSite, admin, { clientId: clientA, ...place }, 'test'));
  await account(pm);
  t.grant(pm, openCase.permission, caseDetail.permission);
  t.grant(finance, caseDetail.permission, caseList.permission);
});

afterAll(async () => {
  await t.close();
  await testDb.drop();
});

describe('cases.case.open — E6 AC1', () => {
  it('opens CS-nnnn as New and internal, with its devices once each, audited', async () => {
    const first = await t.kernel.execute(openCase, pm, input(), 'test');
    const second = await t.kernel.execute(openCase, pm, input({ devices: [] }), 'test');
    expect(first.number).toMatch(/^CS-\d{4}$/);
    expect(Number(second.number.slice(3))).toBe(Number(first.number.slice(3)) + 1);
    const c = await t.kernel.read(caseDetail, finance, { caseId: first.id });
    expect(c).toMatchObject({ status: 'new', visibility: 'internal', priority: 'P1', ownerId: pm.id });
    expect(c.devices).toEqual(['SN0000001', 'SN0000002']);
    expect(c.workItems).toEqual([]);
    expect(c.eta).toBeNull();
    expect(await audited()).toBe(2);
    const list = await t.kernel.read(caseList, finance, {});
    expect(list.map((r) => [r.number, r.clientCode, r.status])).toEqual([
      [second.number, 'CLIENTA', 'new'],
      [first.number, 'CLIENTA', 'new'],
    ]);
  });

  it('refuses a store of another client, a non-staff owner, an unknown client, a reversed window', async () => {
    const before = await audited();
    await expect(t.kernel.execute(openCase, pm, input({ clientId: clientB }), 'test')).rejects.toBeInstanceOf(
      ValidationFailed,
    );
    await expect(
      t.kernel.execute(openCase, pm, input({ ownerId: randomUUID() }), 'test'),
    ).rejects.toBeInstanceOf(RuleViolation);
    await expect(
      t.kernel.execute(openCase, pm, input({ clientId: randomUUID(), siteId: undefined }), 'test'),
    ).rejects.toBeInstanceOf(NotFound);
    const window = { windowFrom: '2026-11-21T10:00:00Z', windowTo: '2026-11-20T10:00:00Z' };
    await expect(t.kernel.execute(openCase, pm, input(window), 'test')).rejects.toBeInstanceOf(
      ValidationFailed,
    );
    expect(await audited()).toBe(before);
  });

  it('only the case roles open a case; any staff role reads it', async () => {
    await expect(t.kernel.execute(openCase, finance, input(), 'test')).rejects.toBeInstanceOf(Forbidden);
    await expect(t.kernel.read(caseDetail, finance, { caseId: randomUUID() })).rejects.toBeInstanceOf(
      NotFound,
    );
  });
});
