// MI-5 (D-37 decision 1) — the market proposes a store missing from its list. Anonymised data only.
import { afterAll, beforeAll, expect, inject, it } from 'vitest';
import type { Actor } from '@ocs/contracts';
import { aStaffActor, createTestDatabase, type TestDatabase } from '@ocs/testing';
import {
  Conflict,
  Forbidden,
  openTestKernel,
  RuleViolation,
  systemActor,
  type TestKernel,
} from '../../kernel/index.ts';
import { createClient, createSite } from '../../org/index.ts';
import {
  confirmMarketCode,
  createMarketLink,
  marketActor,
  marketForms,
  proposeStore,
  requestMarketCode,
  revokeMarketLink,
} from '../index.ts';
import { marketLinkPolicy } from '../market-link.config.ts';

const staff = aStaffActor({ roles: ['director'] });
const system = systemActor('market-link');
let testDb: TestDatabase;
let t: TestKernel;
let market: Actor;
let linkId = '';
const propose = (name: string, more: Record<string, unknown> = {}) =>
  t.kernel.execute(proposeStore, market, { name, cityName: 'Seville', ...more }, 'test');
const page = () => t.kernel.read(marketForms, market, {});

beforeAll(async () => {
  testDb = await createTestDatabase(inject('postgresUrl'));
  t = await openTestKernel(testDb.url);
  const mine = [createClient, createSite, createMarketLink, revokeMarketLink];
  t.grant(staff, ...mine.map((c) => c.permission));
  t.grant(system, requestMarketCode.permission, confirmMarketCode.permission, marketActor.permission);
  const owner = { shortCode: 'CLIENTA', name: 'Client A' };
  const { id: clientId } = await t.kernel.execute(createClient, staff, owner, 'test');
  const place = { clientId, countryCode: 'ES', cityCode: 'SVQ', cityName: 'Seville', name: 'Store 01' };
  await t.kernel.execute(createSite, staff, { ...place, standard: 'S' }, 'test');
  const lastDay = new Date(Date.now() + 90 * 86_400_000).toISOString().slice(0, 10);
  const link = await t.kernel.execute(
    createMarketLink,
    staff,
    { clientId, countryCode: 'ES', lastDay },
    'test',
  );
  linkId = link.id;
  const person = { token: link.token, email: 'person01@example.test' };
  const { code } = await t.kernel.execute(
    requestMarketCode,
    system,
    { ...person, name: 'Person 01' },
    'test',
  );
  const { session } = await t.kernel.execute(confirmMarketCode, system, { ...person, code }, 'test');
  const actor = await t.kernel.read(marketActor, system, { session: session?.token });
  if (!actor) throw new Error('no market session');
  market = actor;
  t.grant(market, proposeStore.permission, marketForms.permission);
});
afterAll(async () => {
  await t.close();
  await testDb.drop();
});

it('a proposed store is on the page as waiting; nothing is created', async () => {
  await propose('Store 02', { address: 'Street 1', openingOn: '2027-03-01', note: 'New' });
  const read = await page();
  expect(read.proposed).toMatchObject([{ name: 'Store 02', city: 'Seville', status: 'open', reason: null }]);
  expect(read.stores).toHaveLength(1);
});

it('a store in the list or proposed already is refused, whatever the case', async () => {
  await expect(propose('STORE  01')).rejects.toBeInstanceOf(Conflict);
  await propose('Store 03');
  await expect(propose('store 03 ', { cityName: 'seville' })).rejects.toBeInstanceOf(Conflict);
});

it('only so many stores wait at once, and a closed link proposes nothing', async () => {
  for (let n = 2; n < marketLinkPolicy.openStoreProposals; n += 1) await propose(`Store X${String(n)}`);
  await expect(propose('One more')).rejects.toBeInstanceOf(RuleViolation);
  await t.kernel.execute(revokeMarketLink, staff, { linkId, reason: 'Rollout is over' }, 'test');
  await expect(propose('Store 99')).rejects.toBeInstanceOf(Forbidden);
});
