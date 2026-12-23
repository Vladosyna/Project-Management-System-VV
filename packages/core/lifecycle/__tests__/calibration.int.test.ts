// A store's calibration (R3, R10, R11; D-34 C2). Anonymised data.
import { afterAll, beforeAll, expect, inject, it } from 'vitest';
import { aStaffActor, createFakeClock, createTestDatabase, type TestDatabase } from '@ocs/testing';
import {
  Conflict,
  NotFound,
  openTestKernel,
  RuleViolation,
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
import { siteCalibration } from '../queries/calibration.ts';

const pm = aStaffActor({ roles: ['pm'] });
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

it('asked for once; without a DPIA it goes no further (D-34 C2)', async () => {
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
  await expect(complete()).rejects.toBeInstanceOf(RuleViolation); // no access recorded yet
  expect(await open()).toMatchObject({ accessUntil: '2027-02-12T08:00:00.000Z' });
  clock.set(new Date('2027-02-12T03:00:00Z'));
  // Other hours replace the first ones; one calibration stays under way.
  const first = (await t.kernel.read(siteCalibration, pm, { siteId })).running?.id;
  await open();
  const { running } = await t.kernel.read(siteCalibration, pm, { siteId });
  expect(running?.id).not.toBe(first);
  expect(running).toMatchObject({ requestRef: 'Message 0001' });
  await expect(complete('2027-02-08')).rejects.toBeInstanceOf(ValidationFailed);
  await complete('2027-02-11');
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
