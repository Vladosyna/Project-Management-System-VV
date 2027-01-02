// D-85, R49: sources state different values of one store; a person settles which is valid. Anonymised data.
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, expect, inject, it } from 'vitest';
import {
  aStaffActor,
  createFakeClock,
  createTestDatabase,
  runAsOwner,
  type TestDatabase,
} from '@ocs/testing';
import {
  Conflict,
  Forbidden,
  NotFound,
  openTestKernel,
  ValidationFailed,
  type TestKernel,
} from '../../kernel/index.ts';
import { createClient, createSite } from '../../org/index.ts';
import { programmeTracker } from '../queries/programme-tracker.ts';
import { recordStoreFact, settleStoreFact, storeFacts } from '../store-facts.ts';

const pm = aStaffActor({ roles: ['pm'] });
const agent = { ...pm, via: 'mcp:test-agent' };
const clock = createFakeClock(new Date('2026-12-14T10:00:00Z'));
let testDb: TestDatabase;
let t: TestKernel;
let siteId: string;

beforeAll(async () => {
  testDb = await createTestDatabase(inject('postgresUrl'));
  t = await openTestKernel(testDb.url, { clock: clock.now });
  for (const c of [createClient, createSite, recordStoreFact, settleStoreFact, storeFacts, programmeTracker])
    t.grant(pm, c.permission);
  const client = { shortCode: 'CLIENTA', name: 'Client A' };
  const { id: clientId } = await t.kernel.execute(createClient, pm, client, 'test');
  const place = {
    countryCode: 'ES',
    cityCode: 'MAD',
    cityName: 'Madrid',
    name: 'Store 1',
    standard: 'S' as const,
  };
  ({ id: siteId } = await t.kernel.execute(createSite, pm, { clientId, ...place }, 'test'));
  await plan('2027-01-18');
});

afterAll(async () => {
  await t.close();
  await testDb.drop();
});

const plan = (date: string) =>
  runAsOwner(testDb.url, `UPDATE site SET planned_installation_date = $1 WHERE id = $2`, [date, siteId]);
const fact = 'installation_date' as const;
const state = (value: string, sourceRef: string, more: object = {}, actor = pm) =>
  t.kernel.execute(
    recordStoreFact,
    actor,
    { siteId, fact, value, sourceKind: 'email', sourceRef, statedOn: '2026-12-10', ...more },
    'test',
  );
const settle = (value: string, actor = pm) =>
  t.kernel.execute(settleStoreFact, actor, { siteId, fact, value, reason: 'Confirmed by the store' }, 'test');
const toConfirm = async () => (await t.kernel.read(programmeTracker, pm, {})).map((r) => r.dateToConfirm);
const read = async () => (await t.kernel.read(storeFacts, pm, { siteId })).find((f) => f.fact === fact);

it('the value OCS already has raises no question; a different one does, once per source', async () => {
  expect(await state('2027-01-18', 'Mail of 10 Dec')).toEqual({ id: null, used: '2027-01-18' });
  expect(await read()).toMatchObject({ state: 'agreed', statements: [] });
  expect(await toConfirm()).toEqual([false]);
  expect((await state('2027-01-25', 'Mail of 12 Dec', {}, agent)).id).not.toBeNull();
  expect((await state('2027-01-25', 'Mail of 12 Dec')).id).toBeNull();
  // It now speaks for one side, so it is kept.
  expect((await state('2027-01-18', 'Mail of 10 Dec')).id).not.toBeNull();
  const now = await read();
  expect(now).toMatchObject({ state: 'confirm', used: '2027-01-18' });
  expect(now?.statements.map((s) => [s.value, s.byAgent])).toEqual([
    ['2027-01-25', true],
    ['2027-01-18', false],
  ]);
});

it('a person settles on a value a source stated; an AI agent may not', async () => {
  await expect(settle('2027-01-25', agent)).rejects.toThrow(Forbidden);
  await expect(settle('2027-02-01')).rejects.toThrow(ValidationFailed);
  expect(await settle('2027-01-25')).toEqual({ value: '2027-01-25', changeNeeded: true });
  expect(await read()).toMatchObject({ state: 'change' });
  // The client report prints no date that is settled as wrong.
  expect(await toConfirm()).toEqual([true]);
  await expect(settle('2027-01-25')).rejects.toThrow(Conflict);
  await plan('2027-01-25');
  const now = await read();
  expect(now).toMatchObject({ state: 'agreed' });
  expect(await toConfirm()).toEqual([false]);
  expect(now?.statements.every((s) => s.settleReason === 'Confirmed by the store')).toBe(true);
});

it('refuses a value of the wrong kind, a day to come and an unknown store', async () => {
  await expect(state('soon', 'Mail')).rejects.toThrow(ValidationFailed);
  await expect(state('4.5', 'Layout', { fact: 'sensor_count' })).rejects.toThrow(ValidationFailed);
  await expect(state('2027-02-02', 'Mail', { statedOn: '2026-12-15' })).rejects.toThrow(ValidationFailed);
  await expect(state('2027-02-02', 'Mail', { siteId: randomUUID() })).rejects.toThrow(NotFound);
});

it('sensors: "05" is 5, and without a plan any count is to confirm', async () => {
  await state('05', 'Layout v3', { fact: 'sensor_count', sourceKind: 'file' });
  const sensors = (await t.kernel.read(storeFacts, pm, { siteId })).find((f) => f.fact === 'sensor_count');
  expect(sensors).toMatchObject({ used: null, state: 'confirm', statements: [{ value: '5' }] });
});

it('D-103: a source may name the types; they add up, and the same source read again may add them', async () => {
  const sensors = [
    { type: 'G6S-B', count: 1 },
    { type: 'G6', count: 4 },
  ];
  const as = (more: object, value = '5') =>
    state(value, 'Layout v3', { fact: 'sensor_count', sourceKind: 'file', ...more });
  for (const wrong of [{ sensors: [{ type: 'G6', count: 4 }] }, { sensors: [{ type: 'X1', count: 5 }] }])
    await expect(as(wrong)).rejects.toThrow(ValidationFailed);
  await expect(state('2027-02-02', 'Mail', { sensors })).rejects.toThrow(ValidationFailed);
  // The number alone stands already (above): with its types it is kept as well, once.
  expect((await as({ sensors })).id).not.toBeNull();
  expect((await as({ sensors: [...sensors].reverse() })).id).toBeNull();
  const read = (await t.kernel.read(storeFacts, pm, { siteId })).find((f) => f.fact === 'sensor_count');
  expect(read?.statements.map((x) => x.sensors)).toEqual([null, [...sensors].reverse()]);
});
