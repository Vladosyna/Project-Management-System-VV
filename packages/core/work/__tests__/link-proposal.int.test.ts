// Vlad, 23 Dec: an AI agent proposes further stores for a client PO, quotation or invoice; nothing changes until a person
// accepts, and what nobody could accept is refused at once (D-44, D-45, D-58). Anonymised data only.
import { afterAll, beforeAll, expect, it } from 'vitest';
import { aStaffActor, countRows } from '@ocs/testing';
import { linkSites, proposeRecord } from '../../commercial/index.ts';
import { Forbidden, RuleViolation } from '../../kernel/index.ts';
import { createSite } from '../../org/index.ts';
import { createAiProposal } from '../commands/create-proposal.ts';
import { decideAiProposal } from '../commands/decide-proposal.ts';
import { openWorkWorld, type WorkWorld } from './fixture.ts';

const pm = aStaffActor({ roles: ['pm'] });
const rnd = aStaffActor({ roles: ['rnd'] });
const agent = { ...pm, via: 'mcp:test-agent' };
let w: WorkWorld;
let recordId: string;
const stores: string[] = [];
const propose = (siteIds: string[], siteId = w.siteId) =>
  w.t.kernel.execute(
    createAiProposal,
    agent,
    {
      siteId,
      targetCommand: 'commercial.record.linkSites',
      input: { recordId, siteIds },
      source: { kind: 'mail', ref: 'message-0001' },
    },
    'test',
  );
const decide = (proposalId: string | null, actor = pm) =>
  w.t.kernel.execute(decideAiProposal, actor, { proposalId, decision: 'accept' }, 'test');
const links = () =>
  countRows(w.testDb.url, 'commercial_record_site_link WHERE record_id = $1 AND archived_at IS NULL', [
    recordId,
  ]);

beforeAll(async () => {
  w = await openWorkWorld();
  w.t.grant(pm, createSite.permission, proposeRecord.permission, linkSites.permission);
  w.t.grant(pm, createAiProposal.permission, decideAiProposal.permission);
  w.t.grant(rnd, decideAiProposal.permission);
  const es = { countryCode: 'ES', cityCode: 'MAD', cityName: 'Madrid', standard: 'S' };
  const pt = { ...es, countryCode: 'PT', cityCode: 'LIS', cityName: 'Lisbon' };
  for (const [name, place] of [
    ['Site 002', es],
    ['Site 003', es],
    ['Site 004', pt],
  ] as const)
    stores.push(
      (await w.t.kernel.execute(createSite, pm, { clientId: w.clientId, name, ...place }, 'test')).id,
    );
  const po = { kind: 'client_po', reference: 'PO-BATCH-1', status: 'received', recordDate: '2026-12-01' };
  ({ id: recordId } = await w.t.kernel.execute(proposeRecord, pm, { siteId: w.siteId, ...po }, 'test'));
});
afterAll(async () => {
  await w.close();
});

it('refuses what nobody could accept: another country, or a proposal on another store than the record', async () => {
  const [es2 = '', , pt = ''] = stores;
  await expect(propose([pt])).rejects.toBeInstanceOf(RuleViolation);
  await expect(propose([w.siteId])).rejects.toBeInstanceOf(RuleViolation);
  await expect(propose([es2], stores[1])).rejects.toBeInstanceOf(RuleViolation);
  expect(await countRows(w.testDb.url, 'ai_proposal')).toBe(0);
});

it('links nothing until a person who may link accepts it', async () => {
  const [es2 = '', es3 = ''] = stores;
  const { proposalId } = await propose([es2, es3]);
  expect(await links()).toBe(0);
  await expect(decide(proposalId, agent)).rejects.toBeInstanceOf(Forbidden);
  await expect(decide(proposalId, rnd)).rejects.toBeInstanceOf(Forbidden);
  expect(await decide(proposalId)).toEqual({ status: 'accepted', resultId: recordId });
  expect(await links()).toBe(2);
});

it('the same stores again are no proposal: the record covers them already', async () => {
  expect(await propose(stores.slice(0, 2))).toMatchObject({
    proposalId: null,
    alreadyRecorded: { type: 'commercial_record', id: recordId },
  });
  expect(await countRows(w.testDb.url, 'ai_proposal')).toBe(1);
});
