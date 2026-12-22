// tickets.platform.linkTicket, unlinkTicket, autoLink and list — E6 AC7, D-65 (2).
import { afterAll, beforeAll, expect, inject, it } from 'vitest';
import { aStaffActor, countRows, createTestDatabase, type TestDatabase } from '@ocs/testing';
import {
  Conflict,
  Forbidden,
  NotFound,
  openTestKernel,
  RuleViolation,
  systemActor,
  type TestKernel,
  ValidationFailed,
} from '../../kernel/index.ts';
import { createClient, createSite } from '../../org/index.ts';
import { createAiProposal, decideAiProposal, projectFeed } from '../../work/index.ts';
import { autoLink, linkTicket, syncTickets, ticketList, unlinkTicket } from '../index.ts';

const sync = systemActor('platform-tickets');
const pm = aStaffActor({ roles: ['pm'] });
let testDb: TestDatabase;
let t: TestKernel;
let clientA: string;
let a1: string;
let a2: string;
let b1: string;
const ticket = (externalId: string, storeCode: string | null, accountName = 'acc-a') => ({
  externalId,
  title: `Title ${externalId}`,
  description: 'free text',
  category: null,
  priority: 'P1',
  status: externalId === 'done' ? 'CLOSED' : 'ASSIGNED',
  platformName: null,
  accountName,
  storeRef: null,
  storeName: null,
  storeCode,
  deviceSn: null,
  handlerName: null,
  reopenCount: 0,
  deadline: null,
  ticketCreatedAt: '2026-11-28T10:00:00Z',
  ticketResolvedAt: null,
  ticketClosedAt: null,
});
const list = async (input: { unlinked?: boolean; siteId?: string; done?: boolean } = {}) =>
  (await t.kernel.read(ticketList, pm, input)).tickets;
const byNumber = async (number: string) => {
  const found = (await list({ done: true })).find((x) => x.number === number);
  if (!found) throw new Error(`no ticket ${number}`);
  return found;
};
const link = (input: unknown, actor = pm) => t.kernel.execute(linkTicket, actor, input, 'test');
const follow = () => t.kernel.execute(autoLink, sync, { center: 'eu' }, 'system');

beforeAll(async () => {
  testDb = await createTestDatabase(inject('postgresUrl'));
  t = await openTestKernel(testDb.url);
  t.grant(sync, syncTickets.permission, autoLink.permission);
  t.grant(pm, createClient.permission, createSite.permission, projectFeed.permission);
  t.grant(pm, createAiProposal.permission, decideAiProposal.permission);
  t.grant(pm, linkTicket.permission, unlinkTicket.permission, ticketList.permission);
  const client = async (shortCode: string) =>
    (await t.kernel.execute(createClient, pm, { shortCode, name: shortCode }, 'test')).id;
  const site = async (clientId: string, name: string) =>
    (
      await t.kernel.execute(
        createSite,
        pm,
        { clientId, countryCode: 'ES', cityCode: 'MAD', cityName: 'Madrid', name, standard: 'S' },
        'test',
      )
    ).id;
  clientA = await client('CLIENTA');
  a1 = await site(clientA, 'Site 001');
  a2 = await site(clientA, 'Site 002');
  b1 = await site(await client('CLIENTB'), 'Site 001');
  const tickets = [ticket('1', 'X-1'), ticket('2', 'X-1'), ticket('3', 'Site 002'), ticket('4', null)];
  tickets.push(ticket('5', 'X-1', 'acc-new'), ticket('done', null, 'acc-other'));
  await t.kernel.execute(syncTickets, sync, { center: 'eu', tickets }, 'system');
});
afterAll(async () => {
  await t.close();
  await testDb.drop();
});

it('nothing is linked before a person linked something; the list leaves out finished tickets', async () => {
  expect(await follow()).toEqual({ linked: 0 });
  expect((await list({ unlinked: true })).map((x) => x.number).sort()).toEqual(['1', '2', '3', '4', '5']);
});

it('a person links to a project once, never across clients', async () => {
  const { id: ticketId } = await byNumber('1');
  await link({ ticketId, siteId: a1 });
  await expect(link({ ticketId, siteId: a1 })).rejects.toBeInstanceOf(Conflict);
  await expect(link({ ticketId, siteId: b1 })).rejects.toBeInstanceOf(RuleViolation);
  await expect(link({ ticketId, clientId: clientA, countryCode: 'FR' })).rejects.toBeInstanceOf(NotFound);
  await expect(link({ ticketId, clientId: clientA })).rejects.toBeInstanceOf(ValidationFailed);
  await expect(link({ ticketId, siteId: a1 }, aStaffActor())).rejects.toBeInstanceOf(Forbidden);
  expect(await byNumber('1')).toMatchObject({
    clientId: clientA,
    links: [{ siteId: a1, automatic: false }],
  });
});

it('the next run follows the store code and an unambiguous store name; an account alone waits', async () => {
  expect(await follow()).toEqual({ linked: 3 });
  expect((await byNumber('2')).links).toMatchObject([{ siteId: a1, automatic: true }]);
  expect((await byNumber('5')).links).toMatchObject([{ siteId: a1, automatic: true }]);
  expect((await byNumber('3')).links).toMatchObject([{ siteId: a2, automatic: true }]);
  expect(await list({ unlinked: true })).toMatchObject([{ number: '4', candidateClientIds: [clientA] }]);
  const audits = `audit_event WHERE command = 'tickets.platform.autoLink'`;
  expect(await countRows(testDb.url, audits)).toBe(1);
  expect(await follow()).toEqual({ linked: 0 });
  expect(await countRows(testDb.url, audits)).toBe(1);
});

it('a removed link is archived, not made again, and frees the ticket for the right client', async () => {
  const wrong = await byNumber('2');
  const linkId = wrong.links[0]?.id ?? '';
  await t.kernel.execute(unlinkTicket, pm, { linkId }, 'test');
  await expect(t.kernel.execute(unlinkTicket, pm, { linkId }, 'test')).rejects.toBeInstanceOf(NotFound);
  expect(await follow()).toEqual({ linked: 0 });
  expect(await byNumber('2')).toMatchObject({ clientId: null, links: [] });
  expect(
    await countRows(testDb.url, 'platform_ticket_link WHERE id = $1 AND archived_at IS NOT NULL', [linkId]),
  ).toBe(1);
  await link({ ticketId: wrong.id, siteId: b1 });
  expect((await byNumber('2')).links).toMatchObject([{ siteId: b1 }]);
});

it('a ticket of a whole country belongs to each of its projects, in the list and in the feed', async () => {
  const { id: ticketId } = await byNumber('4');
  await link({ ticketId, clientId: clientA, countryCode: 'ES' });
  expect((await list({ siteId: a2 })).map((x) => x.number).sort()).toEqual(['3', '4']);
  const items = (await t.kernel.read(projectFeed, pm, { siteId: a2 })).items.filter(
    (x) => x.kind === 'ticket_linked',
  );
  expect(items.map((x) => x.text).sort()).toEqual(['Ticket 3: Title 3', 'Ticket 4: Title 4']);
  expect(JSON.stringify(items)).not.toContain('free text');
});

it('an AI proposal links nothing until a person accepts it, and never hides another store', async () => {
  const { id: ticketId } = await byNumber('done');
  const propose = (siteId: string) =>
    t.kernel.execute(
      createAiProposal,
      pm,
      {
        siteId: a2,
        targetCommand: 'tickets.platform.linkTicket',
        input: { ticketId, siteId },
        source: { kind: 'minutes', ref: 'minutes-1' },
      },
      'test',
    );
  await expect(propose(a1)).rejects.toBeInstanceOf(ValidationFailed);
  const { proposalId } = await propose(a2);
  expect((await byNumber('done')).links).toEqual([]);
  await t.kernel.execute(decideAiProposal, pm, { proposalId, decision: 'accept' }, 'test');
  expect((await byNumber('done')).links).toMatchObject([{ siteId: a2, automatic: false }]);
});
