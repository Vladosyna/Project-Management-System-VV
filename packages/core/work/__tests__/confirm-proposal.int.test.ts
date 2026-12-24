// D-94: an agent proposes that a person confirms a record. It names a source the record did not come with; the person
// confirms, and a proposal whose record is settled elsewhere leaves the list. Invented data only.
import { afterAll, beforeAll, expect, it } from 'vitest';
import type { z } from 'zod';
import { aStaffActor } from '@ocs/testing';
import { confirmCountry, confirmRecord, proposeCountry, proposeRecord } from '../../commercial/index.ts';
import { Conflict, Forbidden, ValidationFailed, type Command } from '../../kernel/index.ts';
import { createSite } from '../../org/index.ts';
import { createAiProposal, decideAiProposal, openAiProposals } from '../index.ts';
import { openWorkWorld, type WorkWorld } from './fixture.ts';

const pm = aStaffActor({ roles: ['pm'] });
const agent = { ...pm, via: 'mcp:test-agent' };
let w: WorkWorld;
const run = <S extends z.ZodType, R>(cmd: Command<S, R>, input: unknown, actor: typeof pm = pm) =>
  w.t.kernel.execute(cmd, actor, input, 'test');
const letter = async (reference: string) =>
  (
    await run(
      proposeRecord,
      {
        ...{ siteId: w.siteId, kind: 'client_po', reference, recordDate: '2026-12-01' },
        ...{ sourceRef: '<po@client-a.example>', money: { amount: '100.00', currency: 'EUR' } },
      },
      agent,
    )
  ).id;
const suggest = (recordId: string, ref = '<reply@client-a.example>', siteId = w.siteId) =>
  run(
    createAiProposal,
    {
      ...{ siteId, targetCommand: 'commercial.record.confirm', input: { recordId } },
      source: { kind: 'mail', ref },
    },
    agent,
  );
const open = () => w.t.kernel.read(openAiProposals, pm, {});

beforeAll(async () => {
  w = await openWorkWorld();
  w.t.grant(pm, proposeRecord.permission, confirmRecord.permission, createSite.permission);
  w.t.grant(pm, proposeCountry.permission, confirmCountry.permission);
  w.t.grant(pm, createAiProposal.permission, decideAiProposal.permission, openAiProposals.permission);
});
afterAll(async () => {
  await w.close();
});

it('the agent proposes, a person confirms', async () => {
  const recordId = await letter('PO-T1');
  await expect(run(confirmRecord, { recordId }, agent)).rejects.toBeInstanceOf(Forbidden);
  const { proposalId } = await suggest(recordId);
  expect(await open()).toMatchObject([{ id: proposalId, clientId: w.clientId, input: { recordId } }]);
  await expect(run(decideAiProposal, { proposalId, decision: 'accept' }, agent)).rejects.toBeInstanceOf(
    Forbidden,
  );
  await run(decideAiProposal, { proposalId, decision: 'accept' });
  await expect(suggest(recordId, '<other@client-a.example>')).rejects.toBeInstanceOf(Conflict);
});

it('refuses the source the record came with, and another store', async () => {
  const recordId = await letter('PO-T2');
  await expect(suggest(recordId, '<po@client-a.example>')).rejects.toBeInstanceOf(ValidationFailed);
  const place = { countryCode: 'ES', cityCode: 'MAD', cityName: 'Madrid', name: 'Site 002', standard: 'S' };
  const other = await run(createSite, { clientId: w.clientId, ...place });
  await expect(suggest(recordId, undefined, other.id)).rejects.toBeInstanceOf(ValidationFailed);
  expect(await open()).toEqual([]);
});

it('leaves the list once the record is confirmed directly', async () => {
  const recordId = await letter('PO-T3');
  await suggest(recordId);
  expect(await open()).toHaveLength(1);
  await run(confirmRecord, { recordId });
  expect(await open()).toEqual([]);
});

it('a country record belongs to its client, not to a store', async () => {
  const country = { clientId: w.clientId, countryCode: 'ES', kind: 'dpia', status: 'approved' };
  const { id: recordId } = await run(proposeCountry, { ...country, recordDate: '2026-12-01' }, agent);
  await run(
    createAiProposal,
    {
      ...{ targetCommand: 'commercial.country.confirm', input: { recordId } },
      source: { kind: 'mail', ref: '<dpo@client-a.example>' },
    },
    agent,
  );
  expect(await open()).toMatchObject([{ clientId: w.clientId, siteId: null }]);
});
