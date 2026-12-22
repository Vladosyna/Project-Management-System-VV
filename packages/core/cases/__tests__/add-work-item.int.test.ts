// cases.workItem.add / cases.workItem.setEta — E6 AC2, AC6: R&D work items need the triage facts; the case ETA is the
// latest ETA of the open blocking items; an ETA change needs a reason and is kept in the history. Anonymised data only.
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { aStaffActor, countRows, createTestDatabase, runAsOwner, type TestDatabase } from '@ocs/testing';
import {
  Forbidden,
  openTestKernel,
  RuleViolation,
  ValidationFailed,
  type TestKernel,
} from '../../kernel/index.ts';
import { createClient, createSite } from '../../org/index.ts';
import { addWorkItem } from '../commands/add-work-item.ts';
import { saveCaseFacts } from '../commands/save-case-facts.ts';
import { openCase } from '../commands/open-case.ts';
import { setWorkItemEta } from '../commands/set-work-item-eta.ts';
import { caseList } from '../queries/case-list.ts';
import { caseDetail } from '../queries/case-detail.ts';

const pm = aStaffActor({ roles: ['pm'] });
const sales = aStaffActor({ roles: ['sales'] });
const admin = aStaffActor({ roles: ['admin'] });
let testDb: TestDatabase;
let t: TestKernel;
let clientId: string;
let siteId: string;
const open = async (more: Record<string, unknown> = {}) =>
  (
    await t.kernel.execute(
      openCase,
      pm,
      {
        clientId,
        type: 'bug',
        priority: 'P1',
        ownerId: pm.id,
        title: 'Counts drop',
        source: { kind: 'manual' },
        ...more,
      },
      'test',
    )
  ).id;
const triaged = {
  siteId: '',
  devices: ['SN0000001'],
  firmwareVersion: '3.2.1',
  windowFrom: '2026-11-20T08:00:00Z',
  windowTo: '2026-11-21T20:00:00Z',
  evidence: 'Counts 30 % below last week',
};
const add = (caseId: string, more: Record<string, unknown> = {}) =>
  t.kernel.execute(addWorkItem, pm, { caseId, team: 'ALG', title: 'Replay video', ...more }, 'test');

beforeAll(async () => {
  testDb = await createTestDatabase(inject('postgresUrl'));
  t = await openTestKernel(testDb.url);
  t.grant(admin, createClient.permission, createSite.permission);
  ({ id: clientId } = await t.kernel.execute(
    createClient,
    admin,
    { shortCode: 'CLIENTA', name: 'Client A' },
    'test',
  ));
  const place = { countryCode: 'ES', cityCode: 'MAD', cityName: 'Madrid', name: 'Site 001', standard: 'S' };
  ({ id: siteId } = await t.kernel.execute(createSite, admin, { clientId, ...place }, 'test'));
  triaged.siteId = siteId;
  await runAsOwner(
    testDb.url,
    `INSERT INTO auth."user" (id, name, email, kind) VALUES ($1, 'Person', $2, 'staff')`,
    [pm.id, 'pm@example.com'],
  );
  t.grant(
    pm,
    openCase.permission,
    addWorkItem.permission,
    saveCaseFacts.permission,
    setWorkItemEta.permission,
    caseDetail.permission,
    caseList.permission,
  );
});

afterAll(async () => {
  await t.close();
  await testDb.drop();
});

describe('cases work items — E6 AC2, AC6', () => {
  it('an R&D item needs the triage facts; a DEL item does not', async () => {
    const bare = await open();
    await expect(add(bare)).rejects.toThrow(
      /store, device SN, firmware or algorithm version, time window, evidence/,
    );
    await expect(add(bare)).rejects.toBeInstanceOf(RuleViolation);
    expect((await add(bare, { team: 'DEL', title: 'Ask the market for photos' })).number).toMatch(
      /^DEL-\d{4}$/,
    );
  });

  it('the reporter completes the facts, then R&D gets the item; devices are only added', async () => {
    const c = await open({ devices: ['SN0000001'] });
    const facts = (more: Record<string, unknown>) =>
      t.kernel.execute(saveCaseFacts, pm, { caseId: c, ...more }, 'test');
    const detail = () => t.kernel.read(caseDetail, pm, { caseId: c });
    expect((await detail()).missingFacts).toEqual([
      'store',
      'firmware or algorithm version',
      'time window',
      'evidence',
    ]);
    await expect(
      facts({ windowFrom: triaged.windowTo, windowTo: triaged.windowFrom }),
    ).rejects.toBeInstanceOf(ValidationFailed);
    await facts({ ...triaged, devices: ['sn0000001', 'sn0000002'] });
    expect(await detail()).toMatchObject({ missingFacts: [], devices: ['SN0000001', 'SN0000002'] });
    // What is not given stays.
    await facts({ algorithmVersion: '7.0' });
    expect(await detail()).toMatchObject({ firmwareVersion: '3.2.1', algorithmVersion: '7.0' });
    await add(c);
    expect((await detail()).workItems[0]?.nextStatuses).toEqual(['accepted', 'needs_info', 'rejected']);
  });

  it('the case ETA is the latest ETA of the open blocking items', async () => {
    const c = await open(triaged);
    await add(c, { eta: '2026-12-05' });
    await add(c, { team: 'FW', title: 'Check build', eta: '2026-12-09' });
    await add(c, { team: 'TST', title: 'Nice to have', eta: '2026-12-20', blocking: false });
    expect((await t.kernel.read(caseDetail, pm, { caseId: c })).eta).toBe('2026-12-09');
    // The list says the same, and which teams hold the case open (D-69).
    const row = (await t.kernel.read(caseList, pm, {})).find((r) => r.id === c);
    expect(row).toMatchObject({ eta: '2026-12-09', teams: ['ALG', 'FW'], waitingOn: null });
  });

  it('an ETA change needs a reason, is kept in the history and moves the case ETA', async () => {
    const c = await open(triaged);
    const { id } = await add(c, { eta: '2026-12-05' });
    const history = () => countRows(testDb.url, 'work_item_eta WHERE work_item_id = $1', [id]);
    await expect(
      t.kernel.execute(setWorkItemEta, pm, { workItemId: id, eta: '2026-12-12', reason: '' }, 'test'),
    ).rejects.toBeInstanceOf(ValidationFailed);
    await t.kernel.execute(
      setWorkItemEta,
      pm,
      { workItemId: id, eta: '2026-12-12', reason: 'needs two more days of video' },
      'test',
    );
    await expect(
      t.kernel.execute(setWorkItemEta, pm, { workItemId: id, eta: '2026-12-12', reason: 'again' }, 'test'),
    ).rejects.toBeInstanceOf(RuleViolation);
    expect(await history()).toBe(2);
    expect((await t.kernel.read(caseDetail, pm, { caseId: c })).eta).toBe('2026-12-12');
  });

  it('only the case roles add work items', async () => {
    await expect(
      t.kernel.execute(addWorkItem, sales, { caseId: await open(), team: 'DEL', title: 'X' }, 'test'),
    ).rejects.toBeInstanceOf(Forbidden);
  });
});
