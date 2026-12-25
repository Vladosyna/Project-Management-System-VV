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
import { createClient, createSite } from '../../org/index.ts';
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

const gaps = async () => (await t.kernel.read(calibrationGaps, system, {})).find((g) => g.siteId === siteId);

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
