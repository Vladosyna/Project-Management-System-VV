// MI-5 (D-37 decision 1, D-73) — a person of the market signs in with the link and a one-time code: hashes only, few
// guesses, few codes, and nothing works once the link is revoked. Anonymised data only.
import { afterAll, beforeAll, beforeEach, expect, inject, it } from 'vitest';
import { aStaffActor, countRows, createTestDatabase, type TestDatabase } from '@ocs/testing';
import {
  Conflict,
  NotFound,
  RuleViolation,
  openTestKernel,
  systemActor,
  type TestKernel,
} from '../../kernel/index.ts';
import { createClient, createSite } from '../../org/index.ts';
import { confirmMarketCode } from '../commands/confirm-market-code.ts';
import { createMarketLink } from '../commands/create-market-link.ts';
import { requestMarketCode } from '../commands/request-market-code.ts';
import { revokeMarketLink } from '../commands/revoke-market-link.ts';
import { marketActor } from '../queries/market-actor.ts';

const pm = aStaffActor({ roles: ['pm'] });
const system = systemActor('market-link');
const MINUTE = 60_000;
let now = new Date();
let testDb: TestDatabase;
let t: TestKernel;
let link: { id: string; token: string };
let email = '';
let people = 0;
const request = (more: Record<string, unknown> = {}) =>
  t.kernel.execute(requestMarketCode, system, { token: link.token, name: 'Person', email, ...more }, 'test');
const confirm = async (code: string, more: Record<string, unknown> = {}) =>
  (await t.kernel.execute(confirmMarketCode, system, { token: link.token, email, code, ...more }, 'test'))
    .session;
const wrong = (code: string) => (code === '000000' ? '000001' : '000000');
const actorOf = (session: string) => t.kernel.read(marketActor, system, { session });

beforeAll(async () => {
  testDb = await createTestDatabase(inject('postgresUrl'));
  t = await openTestKernel(testDb.url, { clock: () => now });
  t.grant(
    pm,
    createClient.permission,
    createSite.permission,
    createMarketLink.permission,
    revokeMarketLink.permission,
  );
  t.grant(system, requestMarketCode.permission, confirmMarketCode.permission, marketActor.permission);
  const { id: clientId } = await t.kernel.execute(
    createClient,
    pm,
    { shortCode: 'CLIENTA', name: 'Client A' },
    'test',
  );
  await t.kernel.execute(
    createSite,
    pm,
    { clientId, countryCode: 'ES', cityCode: 'MAD', cityName: 'Madrid', name: 'Store', standard: 'S' },
    'test',
  );
  const lastDay = new Date(now.getTime() + 90 * 86_400_000).toISOString().slice(0, 10);
  link = await t.kernel.execute(
    createMarketLink,
    pm,
    { clientId, countryCode: 'ES', lastDay, emailDomains: ['example.test'] },
    'test',
  );
});
beforeEach(() => {
  people += 1;
  email = `person${String(people)}@example.test`;
});

afterAll(async () => {
  await t.close();
  await testDb.drop();
});

it('the right code starts a session for a named person, once', async () => {
  const { code, email: to } = await request({ email: email.toUpperCase() });
  expect(to).toBe(email);
  const session = await confirm(code);
  expect(await actorOf(session?.token ?? '')).toMatchObject({
    kind: 'market',
    clientIds: [],
    roles: ['market'],
  });
  expect(await confirm(code)).toBeNull();
  // Neither secrets nor the address reach the audit.
  for (const secret of [code, session?.token, email])
    expect(
      await countRows(
        testDb.url,
        `audit_event WHERE strpos(description || coalesce(after::text, ''), $1) > 0`,
        [secret],
      ),
    ).toBe(0);
  now = new Date(now.getTime() + 12 * 60 * MINUTE);
  expect(await actorOf(session?.token ?? '')).toBeNull();
});

it('five wrong guesses spend a code; an expired or replaced one does not work', async () => {
  const first = await request();
  for (let i = 0; i < 5; i += 1) expect(await confirm(wrong(first.code))).toBeNull();
  expect(await confirm(first.code)).toBeNull();
  const second = await request();
  now = new Date(now.getTime() + 10 * MINUTE);
  expect(await confirm(second.code)).toBeNull();
  const third = await request();
  now = new Date(now.getTime() + MINUTE);
  const fourth = await request();
  if (third.code !== fourth.code) expect(await confirm(third.code)).toBeNull();
  expect(await confirm(fourth.code)).not.toBeNull();
});

it('a code belongs to its person and link; an unknown link gives nothing', async () => {
  const { code } = await request();
  expect(await confirm(code, { email: 'someone@example.test' })).toBeNull();
  const token = 'x'.repeat(43);
  expect(await confirm(code, { token })).toBeNull();
  await expect(request({ token })).rejects.toBeInstanceOf(NotFound);
});

it("D-99: a forwarded link gives no code outside the client's e-mail domains and keeps nothing of the person", async () => {
  for (const address of ['person@other.test', 'person@sub.example.test', 'person@example.test.other.test'])
    await expect(request({ email: address }), address).rejects.toBeInstanceOf(RuleViolation);
  expect(await countRows(testDb.url, "market_contributor WHERE email NOT LIKE '%@example.test'")).toBe(0);
});

it('five codes an hour for one person', async () => {
  for (let i = 0; i < 5; i += 1) await request();
  await expect(request()).rejects.toBeInstanceOf(Conflict);
  now = new Date(now.getTime() + 61 * MINUTE);
  await request();
});

it('until the e-mail is confirmed the last name counts; then nobody else changes it', async () => {
  const late = 'person09@example.test';
  const named = (name: string) =>
    countRows(testDb.url, 'market_contributor WHERE email = $1 AND name = $2', [late, name]);
  await request({ email: late, name: 'Someone else' });
  const { code } = await request({ email: late, name: 'Person 09' });
  expect(await named('Person 09')).toBe(1);
  expect(await confirm(code, { email: late })).not.toBeNull();
  await request({ email: late, name: 'Someone else' });
  expect(await named('Person 09')).toBe(1);
});

it('revoking the link ends its sessions and codes at once', async () => {
  const session = await confirm((await request()).code);
  const { code } = await request();
  expect(await actorOf(session?.token ?? '')).not.toBeNull();
  await t.kernel.execute(revokeMarketLink, pm, { linkId: link.id, reason: 'Rollout over' }, 'test');
  expect(await actorOf(session?.token ?? '')).toBeNull();
  expect(await confirm(code)).toBeNull();
  await expect(request()).rejects.toBeInstanceOf(NotFound);
});
