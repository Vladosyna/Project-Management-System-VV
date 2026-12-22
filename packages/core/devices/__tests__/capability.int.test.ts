// Capability matrix (D-34 C9) and R21: one answer in force per question. Anonymised data only.
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, expect, inject, it } from 'vitest';
import { aStaffActor, createTestDatabase, runAsOwner, type TestDatabase } from '@ocs/testing';
import {
  Conflict,
  Forbidden,
  NotFound,
  openTestKernel,
  ValidationFailed,
  type TestKernel,
} from '../../kernel/index.ts';
import * as devices from '../index.ts';

const dev = aStaffActor({ roles: ['rnd'] });
const sales = aStaffActor({ roles: ['sales'] });
let testDb: TestDatabase;
let t: TestKernel;

beforeAll(async () => {
  testDb = await createTestDatabase(inject('postgresUrl'));
  t = await openTestKernel(testDb.url, { clock: () => new Date('2027-01-11T10:00:00Z') });
  t.grant(dev, devices.recordCapability.permission, devices.withdrawCapability.permission);
  t.grant(sales, devices.capabilities.permission);
  await runAsOwner(
    testDb.url,
    `INSERT INTO auth."user" (id, name, email, kind) VALUES ($1, 'Person 01', 'person01@example.com', 'staff')`,
    [dev.id],
  );
});

afterAll(async () => {
  await t.close();
  await testDb.drop();
});

const answer = {
  feature: 'Age groups',
  model: 'Model A',
  status: 'available' as 'available' | 'not_possible',
  evidence: 'Test report 0001',
  ownerId: dev.id,
  answeredOn: '2027-01-10',
};
const record = (more: Partial<typeof answer> & Record<string, string> = {}) =>
  t.kernel.execute(devices.recordCapability, dev, { ...answer, ...more }, 'test');
const matrix = (feature?: string) => t.kernel.read(devices.capabilities, sales, feature ? { feature } : {});

it('one answer per question; another one needs its reason and keeps the earlier (R21)', async () => {
  const first = await record();
  await record({ countryCode: 'DE', status: 'not_possible', evidence: 'Legal note 0001' });
  await record({ firmware: '2.0' });
  expect(await matrix('age')).toHaveLength(3);
  const other = { feature: 'AGE groups', status: 'not_possible' as const, evidence: 'Test report 0002' };
  await expect(record(other)).rejects.toThrow(/answer in force is "available"/);
  const second = await record({ ...other, changeReason: 'The first test used another firmware' });
  expect(second.replaced).toBe(first.id);
  const now = (await matrix()).find((c) => c.id === second.id);
  expect(now).toMatchObject({
    status: 'not_possible',
    owner: 'Person 01',
    earlier: [{ status: 'available', evidence: 'Test report 0001' }],
  });
  expect(await matrix()).toHaveLength(3);
});

it('the same answer again only renews its evidence; a withdrawn one is gone from the matrix', async () => {
  const { id } = await record({ feature: 'Queue length' });
  const again = await record({ feature: 'Queue length', evidence: 'Test report 0003' });
  expect(again.replaced).toBe(id);
  const input = { capabilityId: again.id, reason: 'Recorded for the wrong model' };
  await t.kernel.execute(devices.withdrawCapability, dev, input, 'test');
  await expect(t.kernel.execute(devices.withdrawCapability, dev, input, 'test')).rejects.toBeInstanceOf(
    NotFound,
  );
  expect(await matrix('queue')).toEqual([]);
});

it('refused: a day in the future, an unknown owner, a reader who records', async () => {
  await expect(record({ answeredOn: '2027-01-12' })).rejects.toBeInstanceOf(ValidationFailed);
  await expect(record({ ownerId: randomUUID() })).rejects.toBeInstanceOf(NotFound);
  await expect(t.kernel.execute(devices.recordCapability, sales, answer, 'test')).rejects.toBeInstanceOf(
    Forbidden,
  );
  await expect(record({ firmware: '2.0', status: 'not_possible' })).rejects.toBeInstanceOf(Conflict);
});
