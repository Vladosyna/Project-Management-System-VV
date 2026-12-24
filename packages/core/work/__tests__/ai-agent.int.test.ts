// D-88: the central AI agent with its real role: it reads, everything it enters waits for a person, the rest is refused.
import { afterAll, beforeAll, expect, it } from 'vitest';
import { aStaffActor } from '@ocs/testing';
import { proposeRecord, siteCommercial } from '../../commercial/index.ts';
import { registerDevice } from '../../devices/index.ts';
import { aiAgentActor, Forbidden, grantOf, type Command } from '../../kernel/index.ts';
import { recordStoreFact, storeFacts } from '../../lifecycle/index.ts';
import { setSiteStatus, siteList } from '../../org/index.ts';
import { createRoleChecker } from '../../permissions/index.ts';
import { confirmRecord } from '../../commercial/index.ts';
import {
  createAction,
  createAiProposal,
  decideAiProposal,
  openAiProposals,
  projectNotes,
  saveNote,
} from '../index.ts';
import { openWorkWorld, type WorkWorld } from './fixture.ts';

const pm = aStaffActor({ roles: ['pm'] });
const agent = aiAgentActor();
const source = { kind: 'mail', ref: 'case_mail:1' };
let w: WorkWorld;

/** The test kernel takes grants by hand: give the agent exactly what its role holds. */
const grantRole = (ops: readonly Pick<Command, 'permission'>[]) => {
  for (const op of ops)
    if (grantOf(op.permission)?.roles.includes('ai_agent')) w.t.grant(agent, op.permission);
};

beforeAll(async () => {
  w = await openWorkWorld();
  await w.account(pm);
  w.t.grant(pm, saveNote.permission, decideAiProposal.permission, createAction.permission);
  w.t.grant(pm, siteCommercial.permission, openAiProposals.permission);
  grantRole([siteList, projectNotes, siteCommercial, proposeRecord, confirmRecord, createAiProposal]);
  grantRole([recordStoreFact, storeFacts]);
  grantRole([openAiProposals, decideAiProposal, createAction, saveNote, registerDevice]);
});
afterAll(async () => {
  await w.close();
});

const propose = (targetCommand: string, input: object, siteId: string | undefined = w.siteId) =>
  w.t.kernel.execute(createAiProposal, agent, { siteId, targetCommand, input, source }, 'system');

it('reads a store as staff do: its PM field and internal notes', async () => {
  const { t, siteId } = w;
  await t.kernel.execute(saveNote, pm, { siteId, body: 'Internal: loading dock closed' }, 'test');
  const [site] = await t.kernel.read(siteList, agent, {});
  expect(site).toHaveProperty('pmId');
  expect(await t.kernel.read(projectNotes, agent, { siteId })).toMatchObject([
    { body: 'Internal: loading dock closed', history: [{}] },
  ]);
});

it('a commercial record it enters is a proposal, not a confirmed record', async () => {
  const { t, siteId } = w;
  const po = {
    siteId,
    kind: 'client_po',
    reference: 'PO-TEST-1',
    status: 'received',
    recordDate: '2026-12-01',
    sourceRef: 'case_mail:1',
  };
  await t.kernel.execute(proposeRecord, agent, po, 'system');
  const seen = JSON.stringify(await t.kernel.read(siteCommercial, pm, { siteId }));
  expect(seen).toContain('PO-TEST-1');
  expect(seen).toContain('proposed');
});

it('keeps the sensor count a letter states beside the value OCS uses', async () => {
  const { t, siteId } = w;
  const stated = { sourceKind: 'email', sourceRef: 'case_mail:1', statedOn: '2026-01-01' };
  await t.kernel.execute(
    recordStoreFact,
    agent,
    { siteId, fact: 'sensor_count', value: '6', ...stated },
    'system',
  );
  const [sensors] = await t.kernel.read(storeFacts, agent, { siteId });
  expect(sensors).toMatchObject({ used: null, statements: [{ value: '6', byAgent: true, settledAt: null }] });
});

it('proposes a note, tried out as the person would save it; the PM accepts', async () => {
  const { t, siteId } = w;
  const { proposalId } = await propose('work.note.save', { siteId, body: 'Ladder on site' });
  expect(await t.kernel.read(projectNotes, agent, { siteId })).toHaveLength(1);
  const accept = { proposalId, decision: 'accept' };
  await expect(t.kernel.execute(decideAiProposal, agent, accept, 'system')).rejects.toBeInstanceOf(Forbidden);
  await t.kernel.execute(decideAiProposal, pm, accept, 'web');
  expect(await t.kernel.read(projectNotes, agent, { siteId })).toHaveLength(2);
});

it('proposes what a submitted form says, with the form as the source', async () => {
  const { t, siteId } = w;
  const from = { kind: 'form', ref: 'form_request:1', label: 'Market Input' };
  const note = { siteId, targetCommand: 'work.note.save', input: { siteId, body: 'Early slot only' } };
  await t.kernel.execute(createAiProposal, agent, { ...note, source: from }, 'system');
  const open = await t.kernel.read(openAiProposals, pm, { siteId });
  expect(open.map((p) => p.source)).toContainEqual(expect.objectContaining(from));
});

it('D-91: a store on hold, an installation and a done task wait for a person; what agents may not say is refused', async () => {
  const { t, siteId } = w;
  const today = new Date().toISOString().slice(0, 10);
  const task = { siteId, title: 'Send the plan', owner: { userId: pm.id }, due: today };
  const { id: actionId } = await t.kernel.execute(
    createAction,
    pm,
    { ...task, source: { kind: 'manual', ref: 'Call' } },
    'test',
  );
  const up = { siteId, step: 'installed', withEarlier: true, evidence: 'Letter', evidenceKind: 'email' };
  await propose('work.action.complete', { actionId });
  await propose('org.site.setStatus', { siteId, status: 'on_hold', reason: 'The opening moved' });
  await propose('lifecycle.step.record', { ...up, doneOn: today });
  await expect(propose('lifecycle.step.record', { ...up, doneOn: '2099-01-01' })).rejects.toThrow('not over');
  const [site] = await t.kernel.read(siteList, agent, {});
  expect(site?.status).toBe('open');
  await expect(
    t.kernel.execute(setSiteStatus, agent, { siteId, status: 'on_hold', reason: 'x' }, 'system'),
  ).rejects.toBeInstanceOf(Forbidden);
});

it('writes nothing directly and proposes nothing outside its list', async () => {
  const { t, siteId } = w;
  const action = { siteId, title: 'Call', owner: { userId: pm.id }, due: '2026-12-30' };
  await expect(t.kernel.execute(createAction, agent, action, 'system')).rejects.toBeInstanceOf(Forbidden);
  await expect(t.kernel.execute(saveNote, agent, { siteId, body: 'x' }, 'system')).rejects.toBeInstanceOf(
    Forbidden,
  );
  await expect(
    t.kernel.execute(
      createAiProposal,
      agent,
      { targetCommand: 'work.leaver.flag', input: {}, source },
      'system',
    ),
  ).rejects.toBeInstanceOf(Forbidden);
  expect(createRoleChecker().has({ ...agent, kind: 'staff' }, createAiProposal.permission)).toBe(false);
});
