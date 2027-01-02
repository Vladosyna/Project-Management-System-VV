// 0065 (D-58: I1, I3, I6, I8, I12), 0066 (D-59 installer stock), 0068 (I2), 0069 (calibration), 0070 (R22), 0071
// (capability matrix) and 0074 (device log) — row-level security: staff only, for every table; and the checks that keep a register honest.
// Anonymised data, invented figures.
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, expect, inject, it } from 'vitest';
import { createTestDatabase, type TestDatabase } from '@ocs/testing';
import * as db from '../index.ts';

const [clientA, siteA, partnerA] = [randomUUID(), randomUUID(), randomUUID()];
const staff: db.DbActor = { id: randomUUID(), kind: 'staff', clientIds: [] };
const outsiders = (['client', 'partner', 'market'] as const).map((kind): db.DbActor => ({
  id: randomUUID(),
  kind,
  clientIds: [clientA],
}));
const by = staff.id;
const store = { clientId: clientA, siteId: siteA };
const at = new Date('2026-12-01T10:00:00Z');
const access = { clientId: clientA, system: 'Client portal', role: 'Viewer', holderId: by, recordedBy: by };
const question = { question: 'Go on without the PO?', options: ['Yes', 'No'], deciderId: by, askedBy: by };
const test = { ...store, sn: 'SN0001', metric: 'people_in' as const, systemCount: 97, testedBy: by };
const change = {
  ...{
    ...store,
    partnerId: partnerA,
    kind: 'extra_day' as const,
    description: 'One more day',
    currency: 'EUR',
  },
  ...{ fxRate: '1', fxDate: '2026-12-01', reason: 'The store opened late' },
};
/** Decided without saying who pays. */
const decided = (status: string) => ({ status, decidedBy: by, decidedAt: at });
/** Table, a valid row, and changes that make a row the database itself must refuse. */
const cases = [
  [db.systemAccess, { ...access, grantedOn: '2026-01-10' }, [{}, { role: 'Admin', expiresOn: '2026-01-01' }]],
  [db.decisionRequest, { ...question, due: '2026-12-10' }, [{ status: 'decided' }, { siteId: siteA }]],
  [db.supplierTerms, { partnerId: partnerA, currency: 'EUR', validFrom: '2026-01-01', recordedBy: by }, [{}]],
  [db.poException, { ...store, letterRef: 'LOC-1', poDue: '2027-01-15', requestedBy: by }, [{}]],
  [
    db.accuracyTest,
    { ...test, manualCount: 100, windowFrom: at, windowTo: new Date(at.getTime() + 3_600_000) },
    [{ manualCount: 0 }, { windowTo: at }, { sn: null }, { place: ' ' }],
  ],
  [
    db.accuracyPointOut,
    { ...store, place: 'Door 1', reason: 'Closed', recordedBy: by },
    [{}, { reason: ' ' }],
  ],
  [db.accuracyThreshold, { clientId: clientA, metric: 'people_in', minPercent: '95', setBy: by }, [{}]],
  [
    db.partnerStockEntry,
    { partnerId: partnerA, itemCode: 'G6-W', kind: 'received', quantity: 4, recordedBy: by },
    [{ quantity: 0 }, { quantity: -1 }, { kind: 'used', quantity: -1 }, { kind: 'adjusted' }],
  ],
  [
    db.installerChange,
    { ...change, amount: '100', eurAmount: '100', recordedVia: 'web', recordedBy: by },
    [{ amount: '0' }, { reason: ' ' }, { status: 'refused' }, decided('approved')],
  ],
  [
    db.calibration,
    { ...store, requestedOn: '2026-12-01', requestRef: 'Message 0001', requestedBy: by },
    // One running calibration per store; access ends after it opens; done only with a result (0095: without access too).
    [{}, { accessFrom: at, accessUntil: at }, { doneOn: '2026-12-02', doneBy: by, result: ' ' }],
  ],
  [
    db.liveChange,
    {
      ...store,
      groupId: store.siteId,
      kind: 'firmware',
      description: 'Version 2',
      plannedOn: '2026-12-10',
      ownerId: by,
      signOffRef: 'Test 0001',
      rollbackPlan: 'Back to version 1',
      createdBy: by,
    },
    // R22: not made without the client's notice, nor before it; no outcome before it is made.
    [{ executedOn: '2026-12-10' }, { noticeKind: 'notice' }, { outcome: 'succeeded', outcomeRef: 'Log' }],
  ],
  [
    db.capability,
    {
      feature: 'Age groups',
      model: 'G5',
      status: 'available',
      evidence: 'Test 0001',
      ownerId: by,
      answeredOn: '2026-12-01',
      recordedBy: by,
    },
    // R21: one answer in force per question, whatever the case; and never without evidence.
    [{}, { feature: 'AGE groups', status: 'not_possible' }, { firmware: '2', evidence: ' ' }],
  ],
  [
    db.deviceRecord,
    { ...store, sn: 'SN0001', kind: 'calibration', happenedAt: at, note: 'Angle set', recordedBy: by },
    [{ note: ' ' }, { sn: ' ' }, { kind: 'other' }],
  ],
] as const;

let testDb: TestDatabase;
let database: db.Database;
const add = (actor: db.DbActor, table: unknown, row: object) =>
  db.inActorTransaction(database.db, actor, (tx) =>
    tx.insert(table as typeof db.client).values({ id: randomUUID(), ...row } as never),
  );
const seen = (actor: db.DbActor, table: unknown) =>
  db.inActorTransaction(
    database.db,
    actor,
    async (tx) => (await tx.select().from(table as typeof db.client)).length,
  );

beforeAll(async () => {
  testDb = await createTestDatabase(inject('postgresUrl'));
  database = db.createDatabase(testDb.url);
  await db.migrateUp(database.pool);
  await add(staff, db.client, { id: clientA, shortCode: 'CLIENTA', name: 'Client A' });
  await add(staff, db.partner, { id: partnerA, realName: 'Installer Company 01', countryCode: 'PT' });
  const place = {
    countryCode: 'PT',
    cityCode: 'LIS',
    cityName: 'Lisbon',
    name: 'Store 001',
    standard: 'S',
    runningNo: 1,
  };
  await add(staff, db.site, { id: siteA, clientId: clientA, projectId: 'CLIENTA-PT-LIS-001', ...place });
});

afterAll(async () => {
  await database.close();
  await testDb.drop();
});

it.each(cases)('staff only, and no broken row (%#)', async (table, row, refused) => {
  await add(staff, table, row);
  expect(await seen(staff, table)).toBe(1);
  for (const actor of outsiders) {
    expect(await seen(actor, table)).toBe(0);
    await expect(add(actor, table, row)).rejects.toThrow();
  }
  // An empty change repeats the row: one active row per key.
  for (const change of refused) await expect(add(staff, table, { ...row, ...change })).rejects.toThrow();
});
