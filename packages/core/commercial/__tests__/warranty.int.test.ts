// commercial.warranty — D-107 (SOP-DEL-01 A5): terms per client or country, from the recorded step. Invented data only.
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, expect, inject, it } from 'vitest';
import { aStaffActor, countRows, createTestDatabase, runAsOwner, type TestDatabase } from '@ocs/testing';
import {
  Conflict,
  Forbidden,
  NotFound,
  openTestKernel,
  ValidationFailed,
  type TestKernel,
} from '../../kernel/index.ts';
import { createClient, createSite } from '../../org/index.ts';
import { setWarranty } from '../commands/set-warranty.ts';
import { warranty } from '../queries/warranty.ts';

const pm = aStaffActor({ roles: ['pm'] });
let now = new Date('2027-01-02T09:00:00Z');
let testDb: TestDatabase;
let t: TestKernel;
let clientId: string;
let siteId: string;
const set = (more: Record<string, unknown> = {}, actor: typeof pm = pm) => {
  const terms = { clientId, countryCode: null, months: 24, startsAt: 'accepted', reference: 'Contract §9' };
  return t.kernel.execute(setWarranty, actor, { ...terms, ...more }, 'test');
};
const read = () => t.kernel.read(warranty, pm, { siteId });
const step = (name: string, on: string) =>
  runAsOwner(
    testDb.url,
    `INSERT INTO site_step (id, client_id, site_id, step, done_on, actor_id) VALUES ($1, $2, $3, $4, $5, $6)`,
    [randomUUID(), clientId, siteId, name, on, pm.id],
  );

beforeAll(async () => {
  testDb = await createTestDatabase(inject('postgresUrl'));
  t = await openTestKernel(testDb.url, { clock: () => now });
  for (const op of [createClient, createSite, setWarranty, warranty]) t.grant(pm, op.permission);
  const client = { shortCode: 'CLIENTA', name: 'Client A' };
  ({ id: clientId } = await t.kernel.execute(createClient, pm, client, 'test'));
  const place = { countryCode: 'ES', cityCode: 'MAD', cityName: 'Madrid', standard: 'S', name: 'Store 1' };
  ({ id: siteId } = await t.kernel.execute(createSite, pm, { clientId, ...place }, 'test'));
});
afterAll(async () => {
  await t.close();
  await testDb.drop();
});

it('refuses without the permission, from an AI agent, without a source or a client', async () => {
  await expect(set({}, aStaffActor())).rejects.toBeInstanceOf(Forbidden);
  await expect(set({}, { ...pm, via: 'mcp:test-agent' })).rejects.toBeInstanceOf(Forbidden);
  await expect(set({ reference: ' ' })).rejects.toBeInstanceOf(ValidationFailed);
  await expect(set({ clientId: randomUUID() })).rejects.toBeInstanceOf(NotFound);
  await expect(set({ months: null })).rejects.toBeInstanceOf(Conflict);
});

it('runs from the day of the step; the last day is still covered', async () => {
  expect(await read()).toMatchObject({ state: 'no_terms', terms: null, until: null });
  await set();
  await expect(set()).rejects.toBeInstanceOf(Conflict);
  await step('installed', '2025-01-03');
  expect(await read()).toMatchObject({ state: 'not_started', until: null, terms: { wholeClient: true } });
  await step('accepted', '2025-01-03');
  expect(await read()).toMatchObject({ state: 'running', from: '2025-01-03', until: '2027-01-02' });
  now = new Date('2027-01-03T09:00:00Z');
  expect(await read()).toMatchObject({ state: 'ended', until: '2027-01-02' });
});

it('the terms of the country go first; taken away, those of the client hold again', async () => {
  await set({ countryCode: 'ES', months: 36, startsAt: 'installed' });
  await set({ countryCode: 'PT', months: 12 });
  expect(await read()).toMatchObject({
    state: 'running',
    until: '2028-01-02',
    terms: { months: 36, startsAt: 'installed', wholeClient: false },
  });
  await set({ countryCode: 'ES', months: null, reference: 'Entered by mistake' });
  expect(await read()).toMatchObject({ state: 'ended', terms: { months: 24, wholeClient: true } });
  expect(await countRows(testDb.url, 'warranty_term', [])).toBe(3);
});
