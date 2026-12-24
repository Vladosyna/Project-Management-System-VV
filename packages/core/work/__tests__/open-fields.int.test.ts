// Vlad, 24 Dec: what is not filled in, in one call. Filled fields leave the list, a waiting proposal is counted, and a role
// sees only the parts it may read and is offered only what it may do. Invented data only.
import { afterAll, beforeAll, expect, it } from 'vitest';
import type { z } from 'zod';
import { aStaffActor } from '@ocs/testing';
import { proposeRecord, siteCommercial } from '../../commercial/index.ts';
import { createTemplate, openRequest, proposeAnswers, requestForm, siteForms } from '../../forms/index.ts';
import { openProposals } from '../../forms/index.ts';
import { aiAgentActor, type Command } from '../../kernel/index.ts';
import { siteLifecycle } from '../../lifecycle/index.ts';
import { siteList } from '../../org/index.ts';
import { createAiProposal, openFields } from '../index.ts';
import { openWorkWorld, type WorkWorld } from './fixture.ts';

const pm = aStaffActor({ roles: ['pm'] });
const rnd = aStaffActor({ roles: ['rnd'] });
const agent = { ...pm, via: 'mcp:test-agent' };
const central = aiAgentActor();
let w: WorkWorld;
const run = <S extends z.ZodType, R>(cmd: Command<S, R>, input: unknown, actor: typeof pm = pm) =>
  w.t.kernel.execute(cmd, actor, input, 'test');
const read = async (actor: typeof pm = agent) => {
  const { stores } = await w.t.kernel.read(openFields, actor, { siteId: w.siteId });
  return stores[0]?.fields ?? [];
};

beforeAll(async () => {
  w = await openWorkWorld();
  w.t.grant(pm, openFields.permission, siteList.permission, siteForms.permission, requestForm.permission);
  w.t.grant(pm, openProposals.permission, siteLifecycle.permission, siteCommercial.permission);
  w.t.grant(pm, createTemplate.permission, openRequest.permission, proposeAnswers.permission);
  w.t.grant(pm, proposeRecord.permission, createAiProposal.permission);
  w.t.grant(central, openFields.permission, siteList.permission, siteForms.permission);
  w.t.grant(central, requestForm.permission, openProposals.permission, proposeAnswers.permission);
  w.t.grant(rnd, openFields.permission, siteLifecycle.permission);
  const field = { labelZh: '问题', section: 'A1', requirement: 'required', answeredBy: 'market' };
  const template = await run(createTemplate, {
    name: 'Market input',
    version: 1,
    fields: [
      { ...field, key: 'ceiling_height_m', labelEn: 'Ceiling height', type: 'number' },
      { ...field, key: 'poe', labelEn: 'PoE', type: 'enum', options: ['yes', 'no'] },
    ],
  });
  await run(openRequest, { siteId: w.siteId, templateId: template.id });
});
afterAll(async () => {
  await w.close();
});

it('names every empty question with its format, and counts what already waits', async () => {
  const height = (await read()).find((f) => f.key.endsWith('ceiling_height_m'));
  expect(height).toMatchObject({ required: true, by: 'you', tool: 'forms.answer.propose', waiting: 0 });
  expect((await read()).find((f) => f.key.endsWith('poe'))?.format).toBe('yes | no');
  const { requestId } = height?.input as { requestId: string };
  const answers = [{ field: 'ceiling_height_m', value: 4 }];
  await run(proposeAnswers, { requestId, answers, sourceMessage: '<m1@client-a.example>' }, agent);
  expect((await read()).find((f) => f.key.endsWith('ceiling_height_m'))?.waiting).toBe(1);
});

it('the central agent sees the same questions and proposes an answer (D-88)', async () => {
  const poe = async () => (await read(central)).find((f) => f.key.endsWith('poe'));
  const { requestId } = (await poe())?.input as { requestId: string };
  expect(await poe()).toMatchObject({ by: 'you', waiting: 0 });
  const answers = [{ field: 'poe', value: 'yes' }];
  await run(proposeAnswers, { requestId, answers, sourceMessage: 'Letter (case_mail:1)' }, central);
  expect((await poe())?.waiting).toBe(1);
});

it('a record that is there leaves the list; unconfirmed, it asks for a second source (D-94)', async () => {
  const keys = async () => (await read()).map((f) => f.key);
  expect(await keys()).toEqual(expect.arrayContaining(['pm', 'client_po', 'client_quote', 'dpia']));
  const record = { siteId: w.siteId, kind: 'client_po', reference: 'PO-T1', recordDate: '2026-12-01' };
  const money = { amount: '100.00', currency: 'EUR' };
  await run(proposeRecord, { ...record, money, sourceRef: '<po@client-a.example>' }, agent);
  expect(await keys()).not.toContain('client_po');
  expect((await read()).find((f) => f.key === 'confirm: client_po PO-T1')).toMatchObject({
    ...{ by: 'you', tool: 'work.proposal.create', target: 'commercial.record.confirm' },
  });
});

it('a role sees only what it may read, and what it may only propose', async () => {
  const fields = await read(rnd);
  expect(fields.map((f) => f.key)).toEqual(expect.arrayContaining(['pm']));
  expect(fields.some((f) => f.key.startsWith('Market input') || f.key.startsWith('client_'))).toBe(false);
  // R&D may not enter these records; its agent may propose them for a person to accept.
  expect(new Set(fields.flatMap((f) => (f.by === 'you' ? [f.tool] : [])))).toEqual(
    new Set(['work.proposal.create']),
  );
});

it('a market comes in pages of its open stores', async () => {
  const market = { clientId: w.clientId, countryCode: 'ES' };
  const page = await w.t.kernel.read(openFields, agent, market);
  expect(page).toMatchObject({ stores: [{ siteId: w.siteId }], next: null });
  const other = await w.t.kernel.read(openFields, agent, { ...market, countryCode: 'FR' });
  expect(other.stores).toEqual([]);
});
