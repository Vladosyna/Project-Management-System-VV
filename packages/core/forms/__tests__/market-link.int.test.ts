// MI-5 (D-37 decision 1) — staff issue and revoke a market's link: one per client and country, the token shown once and
// stored only as a hash. Anonymised data only.
import { createHash } from 'node:crypto';
import { afterAll, beforeAll, expect, inject, it } from 'vitest';
import { aStaffActor, countRows, createTestDatabase, type TestDatabase } from '@ocs/testing';
import {
  Conflict,
  Forbidden,
  NotFound,
  openTestKernel,
  RuleViolation,
  ValidationFailed,
  type TestKernel,
} from '../../kernel/index.ts';
import { createClient, createSite } from '../../org/index.ts';
import { createMarketLink } from '../commands/create-market-link.ts';
import { revokeMarketLink } from '../commands/revoke-market-link.ts';
import { marketLinks } from '../queries/market-links.ts';

const pm = aStaffActor({ roles: ['pm'] });
const other = aStaffActor();
const inDays = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);
let testDb: TestDatabase;
let t: TestKernel;
let clientId: string;
const create = (more: Record<string, unknown> = {}, actor = pm) =>
  t.kernel.execute(
    createMarketLink,
    actor,
    { clientId, countryCode: 'ES', lastDay: inDays(90), emailDomains: ['example.test'], ...more },
    'test',
  );
const states = async () => (await t.kernel.read(marketLinks, pm, { clientId })).map((l) => l.state);

beforeAll(async () => {
  testDb = await createTestDatabase(inject('postgresUrl'));
  t = await openTestKernel(testDb.url);
  t.grant(
    pm,
    createClient.permission,
    createSite.permission,
    createMarketLink.permission,
    revokeMarketLink.permission,
    marketLinks.permission,
  );
  ({ id: clientId } = await t.kernel.execute(
    createClient,
    pm,
    { shortCode: 'CLIENTA', name: 'Client A' },
    'test',
  ));
  await t.kernel.execute(
    createSite,
    pm,
    { clientId, countryCode: 'ES', cityCode: 'MAD', cityName: 'Madrid', name: 'Store', standard: 'S' },
    'test',
  );
});

afterAll(async () => {
  await t.close();
  await testDb.drop();
});

it('a person with the permission only, a market with stores only, a last day within a year', async () => {
  await expect(create({}, other)).rejects.toBeInstanceOf(Forbidden);
  await expect(create({}, { ...pm, via: 'claude' })).rejects.toThrow('a person');
  await expect(create({ countryCode: 'FR' })).rejects.toBeInstanceOf(NotFound);
  await expect(create({ lastDay: inDays(-1) })).rejects.toBeInstanceOf(ValidationFailed);
  await expect(create({ lastDay: inDays(400) })).rejects.toBeInstanceOf(ValidationFailed);
});

it("D-99: names the client's e-mail domains; a free mail service is refused", async () => {
  for (const emailDomains of [[], ['example'], ['person@example.test'], ['']])
    await expect(create({ emailDomains }), String(emailDomains)).rejects.toBeInstanceOf(ValidationFailed);
  await expect(create({ emailDomains: ['example.test', 'Gmail.com'] })).rejects.toBeInstanceOf(RuleViolation);
});

it('the token is returned once: the table holds its hash, the audit and the list neither', async () => {
  const link = await create();
  const hash = createHash('sha256').update(link.token).digest('hex');
  expect(await countRows(testDb.url, 'market_link WHERE token_hash = $1', [hash])).toBe(1);
  for (const secret of [link.token, hash]) {
    expect(await countRows(testDb.url, 'audit_event WHERE strpos(after::text, $1) > 0', [secret])).toBe(0);
    expect(JSON.stringify(await t.kernel.read(marketLinks, pm, { clientId }))).not.toContain(secret);
  }
  await expect(create()).rejects.toBeInstanceOf(Conflict);
});

it('revoking closes it for good and lets a new one be issued', async () => {
  const [open] = await t.kernel.read(marketLinks, pm, { clientId });
  const revoke = () =>
    t.kernel.execute(revokeMarketLink, pm, { linkId: open?.id, reason: 'Sent to the wrong person' }, 'test');
  await revoke();
  await expect(revoke()).rejects.toBeInstanceOf(Conflict);
  expect(await states()).toEqual(['revoked']);
  await create();
  expect(await states()).toEqual(['active', 'revoked']);
});
