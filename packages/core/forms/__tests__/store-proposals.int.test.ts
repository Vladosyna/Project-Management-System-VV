// MI-5 (D-37 decision 1) — the market proposes a store missing from its list; a person creates it or refuses it with a
// reason. Anonymised data only.
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, expect, inject, it } from 'vitest';
import type { Actor } from '@ocs/contracts';
import { aStaffActor, createTestDatabase, type TestDatabase } from '@ocs/testing';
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
import { createClient, createSite, siteList } from '../../org/index.ts';
import {
  confirmMarketCode,
  createMarketLink,
  createTemplate,
  decideStore,
  marketActor,
  marketForms,
  openRequest,
  proposeStore,
  requestMarketCode,
  revokeMarketLink,
  storeProposals,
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
const decide = (proposalId: string, input: Record<string, unknown>, actor = staff) =>
  t.kernel.execute(decideStore, actor, { proposalId, ...input }, 'test');
const page = () => t.kernel.read(marketForms, market, {});
const accept = { decision: 'accept', cityCode: 'svq', standard: 'S' };

beforeAll(async () => {
  testDb = await createTestDatabase(inject('postgresUrl'));
  t = await openTestKernel(testDb.url);
  const mine = [
    createTemplate,
    openRequest,
    createClient,
    createSite,
    createMarketLink,
    revokeMarketLink,
    decideStore,
    storeProposals,
  ];
  t.grant(staff, ...mine.map((c) => c.permission), siteList.permission);
  t.grant(system, requestMarketCode.permission, confirmMarketCode.permission, marketActor.permission);
  const owner = { shortCode: 'CLIENTA', name: 'Client A' };
  const { id: clientId } = await t.kernel.execute(createClient, staff, owner, 'test');
  const place = { clientId, countryCode: 'ES', cityCode: 'SVQ', cityName: 'Seville', name: 'Store 01' };
  const { id: siteId } = await t.kernel.execute(createSite, staff, { ...place, standard: 'S' }, 'test');
  const contact = { key: 'contact', section: 'A1', labelEn: 'Contact', labelZh: '联系人', type: 'text' };
  const fields = [{ ...contact, requirement: 'required', answeredBy: 'market' }];
  for (const [name, version] of [
    ['Market Input', 1],
    ['Market Input', 2],
    ['Not used here', 1],
  ] as const) {
    const input = { name, version, fields };
    const { id: templateId } = await t.kernel.execute(createTemplate, staff, input, 'test');
    if (version === 2) await t.kernel.execute(openRequest, staff, { siteId, templateId }, 'test');
  }
  const lastDay = new Date(Date.now() + 90 * 86_400_000).toISOString().slice(0, 10);
  const link = await t.kernel.execute(
    createMarketLink,
    staff,
    { clientId, countryCode: 'ES', lastDay, emailDomains: ['example.test'] },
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

it('a proposed store waits for a person, who creates it with its Project ID', async () => {
  const { id } = await propose('Store 02', { address: 'Street 1', openingOn: '2027-03-01', note: 'New' });
  expect((await page()).proposed).toMatchObject([{ name: 'Store 02', city: 'Seville', status: 'open' }]);
  expect((await page()).stores).toHaveLength(1);
  const waiting = await t.kernel.read(storeProposals, staff, {});
  expect(waiting).toMatchObject([
    { id, countryCode: 'ES', address: 'Street 1', openingOn: '2027-03-01', proposedBy: 'Person 01' },
  ]);
  // Only the form the market's other store has open, in its version.
  expect(waiting[0]?.forms.map((f) => f.name)).toEqual(['Market Input']);
  const templateIds = waiting[0]?.forms.map((f) => f.templateId);

  await expect(decide(id, accept, { ...staff, via: 'mcp:test' })).rejects.toBeInstanceOf(Forbidden);
  await expect(decide(id, { ...accept, name: 'store  01' })).rejects.toBeInstanceOf(Conflict);
  await expect(decide(id, { ...accept, cityCode: 'S1' })).rejects.toBeInstanceOf(RuleViolation);
  for (const half of [{ decision: 'accept', cityCode: 'SVQ' }, { decision: 'reject' }])
    await expect(decide(id, half)).rejects.toBeInstanceOf(ValidationFailed);
  // A form that cannot be opened creates no store either.
  await expect(decide(id, { ...accept, templateIds: [randomUUID()] })).rejects.toBeInstanceOf(NotFound);
  expect((await page()).stores).toHaveLength(1);
  expect(await decide(id, { ...accept, templateIds })).toMatchObject({
    status: 'accepted',
    projectId: 'CLIENTA-ES-SVQ-002',
  });
  await expect(decide(id, accept)).rejects.toBeInstanceOf(Conflict);

  const after = await page();
  expect(after.proposed).toEqual([]);
  expect(after.stores.map((s) => s.name)).toEqual(['Store 01', 'Store 02']);
  expect(after.stores.map((s) => s.forms.length)).toEqual([1, 1]);
  expect(await t.kernel.read(storeProposals, staff, {})).toEqual([]);
});

it('a store in the list or proposed already is refused, whatever the case', async () => {
  await expect(propose('STORE  01')).rejects.toBeInstanceOf(Conflict);
  await propose('Store 03');
  await expect(propose('store 03 ', { cityName: 'seville' })).rejects.toBeInstanceOf(Conflict);
});

it('the market reads why a store was refused, and may propose it again', async () => {
  const id = (await page()).proposed.find((p) => p.name === 'Store 03')?.id ?? '';
  await decide(id, { decision: 'reject', reason: 'Not in this rollout' });
  const read = await page();
  expect(read.proposed).toMatchObject([{ status: 'rejected', reason: 'Not in this rollout' }]);
  expect(JSON.stringify(read)).not.toContain(staff.id);
  await propose('Store 03');
});

it('only so many stores wait at once, and a closed link proposes nothing', async () => {
  for (let n = 1; n < marketLinkPolicy.openStoreProposals; n += 1) await propose(`Store X${String(n)}`);
  await expect(propose('One more')).rejects.toBeInstanceOf(RuleViolation);
  await t.kernel.execute(revokeMarketLink, staff, { linkId, reason: 'Rollout is over' }, 'test');
  await expect(propose('Store 99')).rejects.toBeInstanceOf(Forbidden);
  await expect(decide(randomUUID(), accept)).rejects.toThrow();
});
