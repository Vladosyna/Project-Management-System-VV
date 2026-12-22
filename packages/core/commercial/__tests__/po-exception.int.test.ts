// commercial.poException — I3 (D-58; SOP-DEL-01 §8 C2): a letter of commitment, accepted by the sponsor in person, holds
// R14 back until the PO is due; then R46. Anonymised data only.
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, expect, inject, it } from 'vitest';
import {
  aStaffActor,
  createFakeClock,
  createTestDatabase,
  runAsOwner,
  type TestDatabase,
} from '@ocs/testing';
import { Conflict, Forbidden, openTestKernel, systemActor, type TestKernel } from '../../kernel/index.ts';
import { createClient, createSite } from '../../org/index.ts';
import { approvePoException, requestPoException, withdrawPoException } from '../commands/po-exception.ts';
import { gaps } from '../queries/gaps.ts';
import { poExceptionQuery } from '../queries/po-exception.ts';

const pm = aStaffActor({ roles: ['pm'] });
const sponsor = aStaffActor({ roles: ['sponsor'] });
const system = systemActor('commercial-alerts');
const clock = createFakeClock(new Date('2026-12-22T09:00:00Z'));
let testDb: TestDatabase;
let t: TestKernel;
let siteId: string;

beforeAll(async () => {
  testDb = await createTestDatabase(inject('postgresUrl'));
  t = await openTestKernel(testDb.url, { clock: clock.now });
  t.grant(pm, createClient.permission, createSite.permission, requestPoException.permission);
  t.grant(pm, withdrawPoException.permission, poExceptionQuery.permission);
  t.grant(sponsor, approvePoException.permission);
  t.grant(system, gaps.permission);
  const client = { shortCode: 'CLIENTA', name: 'Client A' };
  const { id: clientId } = await t.kernel.execute(createClient, pm, client, 'test');
  const place = { countryCode: 'ES', cityCode: 'MAD', cityName: 'Madrid', standard: 'S', name: 'Store 1' };
  ({ id: siteId } = await t.kernel.execute(createSite, pm, { clientId, ...place }, 'test'));
  await runAsOwner(
    testDb.url,
    `INSERT INTO site_step (id, client_id, site_id, step, done_on, actor_id) VALUES ($1, $2, $3, 'installed', '2026-12-10', $4)`,
    [randomUUID(), clientId, siteId, pm.id],
  );
});
afterAll(async () => {
  await t.close();
  await testDb.drop();
});

const request = (poDue: string) =>
  t.kernel.execute(requestPoException, pm, { siteId, letterRef: 'Letter in 02_Commercial', poDue }, 'test');
const approve = (actor = sponsor) => t.kernel.execute(approvePoException, actor, { siteId }, 'test');
const flags = async () => {
  const s = (await t.kernel.read(gaps, system, {})).sites[0];
  return [s?.r14, s?.r46];
};

it('holds R14 back only once the sponsor accepted it, until the PO is due', async () => {
  await request('2027-01-15');
  expect(await flags()).toEqual([true, false]);
  await expect(request('2027-02-01')).rejects.toBeInstanceOf(Conflict);
  await expect(approve(pm)).rejects.toBeInstanceOf(Forbidden);
  const agent = { ...sponsor, via: 'mcp:test-agent' };
  await expect(approve(agent)).rejects.toBeInstanceOf(Forbidden);
  expect(await approve()).toMatchObject({ poDue: '2027-01-15' });
  await expect(approve()).rejects.toBeInstanceOf(Conflict);
  expect(await flags()).toEqual([false, false]);
  expect(await t.kernel.read(poExceptionQuery, pm, { siteId })).toEqual({
    letterRef: 'Letter in 02_Commercial',
    poDue: '2027-01-15',
    approvedAt: '2026-12-22T09:00:00.000Z',
  });
});

it('is late the day after: R46 instead of R14; withdrawn, R14 is back', async () => {
  clock.set(new Date('2027-01-16T09:00:00Z'));
  expect(await flags()).toEqual([false, true]);
  const input = { siteId, reason: 'The PO is not coming' };
  await t.kernel.execute(withdrawPoException, pm, input, 'test');
  expect(await flags()).toEqual([true, false]);
  expect(await t.kernel.read(poExceptionQuery, pm, { siteId })).toBeNull();
});

it('refuses a day in the past, and accepting after the PO was due', async () => {
  await expect(request('2027-01-15')).rejects.toMatchObject({ code: 'validation_failed' });
  await request('2027-01-20');
  clock.set(new Date('2027-01-21T09:00:00Z'));
  await expect(approve()).rejects.toMatchObject({ code: 'rule_violation' });
});
