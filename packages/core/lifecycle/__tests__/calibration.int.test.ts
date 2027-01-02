// A store's calibration (R3, R10, R11; D-34 C2). Anonymised data.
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
  RuleViolation,
  systemActor,
  ValidationFailed,
  type TestKernel,
} from '../../kernel/index.ts';
import { proposeRecord } from '../../commercial/index.ts';
import { syncDevices } from '../../devices/index.ts';
import { createClient, createSite, setCalibrationApproval, setDeviceAlerts } from '../../org/index.ts';
import {
  completeCalibration,
  openCalibrationAccess,
  requestCalibration,
  withdrawCalibration,
} from '../commands/calibration.ts';
import { calibrationGaps } from '../queries/calibration-gaps.ts';
import { calibrationQueue } from '../queries/calibration-queue.ts';
import { siteCalibration } from '../queries/calibration.ts';

const pm = aStaffActor({ roles: ['pm'] });
const system = systemActor('calibration-alerts');
const clock = createFakeClock(new Date('2027-02-10T10:00:00Z'));
let testDb: TestDatabase;
let t: TestKernel;
let siteId: string;

beforeAll(async () => {
  testDb = await createTestDatabase(inject('postgresUrl'));
  t = await openTestKernel(testDb.url, { clock: clock.now });
  for (const c of [createClient, createSite, proposeRecord, requestCalibration, openCalibrationAccess])
    t.grant(pm, c.permission);
  t.grant(pm, completeCalibration.permission, withdrawCalibration.permission, siteCalibration.permission);
  t.grant(pm, calibrationQueue.permission);
  t.grant(system, calibrationGaps.permission);
  const { id: clientId } = await t.kernel.execute(
    createClient,
    pm,
    { shortCode: 'CLIENTA', name: 'Client A' },
    'test',
  );
  ({ id: siteId } = await t.kernel.execute(
    createSite,
    pm,
    { clientId, countryCode: 'ES', cityCode: 'MAD', cityName: 'Madrid', name: 'Store 1', standard: 'S' },
    'test',
  ));
  t.grant(pm, setCalibrationApproval.permission);
  await t.kernel.execute(setCalibrationApproval, pm, { clientId, required: true }, 'test');
  await runAsOwner(
    testDb.url,
    `INSERT INTO site_step (id, client_id, site_id, step, done_on, actor_id) VALUES ($1, $2, $3, 'installed', '2027-02-01', $4)`,
    [randomUUID(), clientId, siteId, pm.id],
  );
});

afterAll(async () => {
  await t.close();
  await testDb.drop();
});

/** An installed store of a client of its own; Client C approves calibrations. */
const aStore = async (shortCode: string, standard: 'L' | 'S') => {
  const { id: clientId } = await t.kernel.execute(
    createClient,
    pm,
    { shortCode, name: `Client ${shortCode.slice(-1)}` },
    'test',
  );
  if (shortCode === 'CLIENTC')
    await t.kernel.execute(setCalibrationApproval, pm, { clientId, required: true }, 'test');
  const { id } = await t.kernel.execute(
    createSite,
    pm,
    { clientId, countryCode: 'ES', cityCode: 'MAD', cityName: 'Madrid', name: 'Site 1', standard },
    'test',
  );
  await runAsOwner(
    testDb.url,
    `INSERT INTO site_step (id, client_id, site_id, step, done_on, actor_id) VALUES ($1, $2, $3, 'installed', '2027-02-01', $4)`,
    [randomUUID(), clientId, id, pm.id],
  );
  return id;
};
const approve = (id: string) =>
  t.kernel.execute(
    proposeRecord,
    pm,
    { siteId: id, kind: 'dpia', reference: `DPIA-${id}`, recordDate: '2027-02-01', status: 'approved' },
    'test',
  );
const stateOf = async (id: string) =>
  (await t.kernel.read(calibrationQueue, pm, {})).find((s) => s.siteId === id);
const request = () =>
  t.kernel.execute(
    requestCalibration,
    pm,
    { siteId, requestedOn: '2027-02-09', requestRef: 'Message 0001' },
    'test',
  );
const open = () =>
  t.kernel.execute(openCalibrationAccess, pm, { siteId, from: '2027-02-10T08:00:00Z' }, 'test');
const complete = (doneOn = '2027-02-10') =>
  t.kernel.execute(completeCalibration, pm, { siteId, doneOn, result: 'Counts match' }, 'test');

const waiting = async () => (await t.kernel.read(calibrationQueue, pm, {})).map((s) => s.state);

it('asked for once; without a DPIA it goes no further (D-34 C2)', async () => {
  expect(await waiting()).toEqual(['waiting_dpia']);
  await expect(open()).rejects.toBeInstanceOf(NotFound);
  await request();
  await expect(request()).rejects.toBeInstanceOf(Conflict);
  await expect(open()).rejects.toBeInstanceOf(RuleViolation);
  await expect(complete()).rejects.toBeInstanceOf(RuleViolation);
});

it('with the DPIA: access for 48 hours, then done', async () => {
  await t.kernel.execute(
    proposeRecord,
    pm,
    { siteId, kind: 'dpia', reference: 'DPIA-1', recordDate: '2027-02-10', status: 'approved' },
    'test',
  );
  expect(await waiting()).toEqual(['requested']);
  await expect(complete()).rejects.toBeInstanceOf(RuleViolation); // no access recorded yet
  expect(await open()).toMatchObject({ accessUntil: '2027-02-12T08:00:00.000Z' });
  expect(await waiting()).toEqual(['access_open']);
  clock.set(new Date('2027-02-12T03:00:00Z'));
  // Other hours replace the first ones; one calibration stays under way.
  const first = (await t.kernel.read(siteCalibration, pm, { siteId })).running?.id;
  await open();
  const { running } = await t.kernel.read(siteCalibration, pm, { siteId });
  expect(running?.id).not.toBe(first);
  expect(running).toMatchObject({ requestRef: 'Message 0001' });
  await expect(complete('2027-02-08')).rejects.toBeInstanceOf(ValidationFailed);
  expect(await waiting()).toEqual(['access_open']);
  await complete('2027-02-11');
  expect(await waiting()).toEqual([]);
  expect(await t.kernel.read(siteCalibration, pm, { siteId })).toMatchObject({
    dpiaApproved: true,
    running: null,
    done: [{ doneOn: '2027-02-11', result: 'Counts match' }],
  });
});

it('a new one may start after that and be withdrawn', async () => {
  await request();
  await t.kernel.execute(withdrawCalibration, pm, { siteId, reason: 'Asked for twice' }, 'test');
  expect((await t.kernel.read(siteCalibration, pm, { siteId })).running).toBeNull();
});

const gaps = async () =>
  (await t.kernel.read(calibrationGaps, system, {})).stores.find((g) => g.siteId === siteId);

it('R3, R10, R11: a calibrated store is quiet; a new calibration warns under its own id', async () => {
  expect(await gaps()).toMatchObject({ r3: false, r10: false, r11: false, runningId: null });
  const { id } = await request();
  clock.set(new Date('2027-02-10T08:00:00Z'));
  const opened = await open();
  expect(await gaps()).toMatchObject({ r11: false, runningId: id });
  clock.set(new Date('2027-02-12T03:00:00Z'));
  expect(await gaps()).toMatchObject({ r11: true, runningId: id, accessUntil: opened.accessUntil });
  const other = await open();
  const now = await gaps();
  expect(now?.runningId).toBe(other.id);
  expect(now?.endedIds).toContain(id);
  await expect(t.kernel.read(calibrationGaps, pm, {})).rejects.toBeInstanceOf(Forbidden);
});

it('no approval asked: recorded in one step, or planned without a message (D-98)', async () => {
  const shop = await aStore('CLIENTB', 'S');
  const on = { siteId: shop, doneOn: '2027-02-10', result: 'Counts match' };
  await expect(t.kernel.execute(completeCalibration, pm, on, 'test')).rejects.toBeInstanceOf(RuleViolation);
  await approve(shop);
  await expect(
    t.kernel.execute(completeCalibration, pm, { ...on, part: 'Shop 01' }, 'test'),
  ).rejects.toBeInstanceOf(ValidationFailed); // only a large site has parts
  await t.kernel.execute(requestCalibration, pm, { siteId: shop, requestedOn: '2027-02-09' }, 'test');
  expect(await stateOf(shop)).toMatchObject({ state: 'ready', requestedOn: '2027-02-09' });
  await t.kernel.execute(completeCalibration, pm, on, 'test');
  expect(await stateOf(shop)).toBeUndefined();
});

it('a large site goes part by part, for a client that approves too, until no part is to come (D-98)', async () => {
  const mall = await aStore('CLIENTC', 'L');
  await approve(mall);
  const part = (name: string, more = {}) =>
    t.kernel.execute(
      completeCalibration,
      pm,
      { siteId: mall, part: name, doneOn: '2027-02-10', result: 'Counts match', ...more },
      'test',
    );
  const ask = (name: string) =>
    t.kernel.execute(requestCalibration, pm, { siteId: mall, part: name, requestedOn: '2027-02-09' }, 'test');
  await ask('Shop 01');
  await ask('Shop 02');
  await expect(ask('shop 02')).rejects.toBeInstanceOf(Conflict);
  await part('Shop 01');
  await part('Shop 03');
  expect(await stateOf(mall)).toMatchObject({ state: 'ready', partsDone: 2, partsUnderWay: ['Shop 02'] });
  expect(await t.kernel.read(siteCalibration, pm, { siteId: mall })).toMatchObject({
    approvalNeeded: false,
    byParts: true,
    running: null,
    partsUnderWay: [{ part: 'Shop 02' }],
  });
  const { stores } = await t.kernel.read(calibrationGaps, system, {});
  const states = stores
    .find((s) => s.siteId === mall)
    ?.calibrations.map((c) => `${c.part ?? ''} ${c.state ?? '-'}`);
  expect(states?.sort()).toEqual(['Shop 01 -', 'Shop 02 ready', 'Shop 03 -']);
  await part('Shop 02', { moreToCome: false });
  expect(await stateOf(mall)).toBeUndefined();
});

it('R58: pending opening on the platform with cameras up waits too, until calibrated or open', async () => {
  const { id: clientId } = await t.kernel.execute(
    createClient,
    pm,
    { shortCode: 'CLIENTE', name: 'Client E' },
    'test',
  );
  const { id } = await t.kernel.execute(
    createSite,
    pm,
    { clientId, countryCode: 'ES', cityCode: 'MAD', cityName: 'Madrid', name: 'Store 9', standard: 'S' },
    'test',
  );
  const link = (platformRef: string) =>
    t.kernel.execute(setDeviceAlerts, pm, { siteId: id, platformRef, alertsEnabled: false }, 'test');
  t.grant(pm, setDeviceAlerts.permission);
  t.grant(system, syncDevices.permission);
  await link('mall-9');
  const reads = (storeStatus: 'open' | 'pending' | undefined, status: 'online' | 'disabled') =>
    t.kernel.execute(
      syncDevices,
      system,
      {
        siteId: id,
        ...(storeStatus ? { storeStatus } : {}),
        devices: [{ sn: 'TEST-0901', model: 'G6', status, channels: [] }],
      },
      'system',
    );
  await reads('pending', 'disabled');
  expect(await stateOf(id)).toBeUndefined();
  await reads('pending', 'online');
  expect(await stateOf(id)).toMatchObject({ state: 'waiting_dpia', openingSoon: true, installedOn: null });
  // A reading without the list of stores keeps what is known.
  await reads(undefined, 'online');
  expect(await stateOf(id)).toMatchObject({ openingSoon: true });
  await reads('open', 'online');
  expect(await stateOf(id)).toBeUndefined();
  await reads('pending', 'online');
  await link('mall-10');
  expect(await stateOf(id)).toBeUndefined();
});
