// D-58 (Vlad, 8 Dec): an AI agent proposes records on a store; a person accepts (as is or edited) or rejects each one.
// Accepting runs the target command as the person. Anonymised data only.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { aStaffActor, countRows } from '@ocs/testing';
import { Conflict, Forbidden, ValidationFailed } from '../../kernel/index.ts';
import { acceptanceFormS, createTemplate, openRequest, requestForm } from '../../forms/index.ts';
import { createAiProposal } from '../commands/create-proposal.ts';
import { decideAiProposal } from '../commands/decide-proposal.ts';
import { openAiProposals } from '../queries/open-proposals.ts';
import { openWorkWorld, type WorkWorld } from './fixture.ts';

const pm = aStaffActor({ roles: ['pm'] });
const agent = { ...pm, via: 'mcp:test-agent' };
const sales = aStaffActor({ roles: ['sales'] });
let w: WorkWorld;
const source = { kind: 'mail' as const, ref: '<m1@example.test>', label: 'Partner A mail' };
const device = (sn: string) => ({ siteId: w.siteId, sn, model: 'G6' });
const propose = (sn: string, ref = source.ref) =>
  w.t.kernel.execute(
    createAiProposal,
    agent,
    {
      siteId: w.siteId,
      targetCommand: 'devices.device.register',
      input: device(sn),
      source: { ...source, ref },
    },
    'test',
  );
const decide = (actor: typeof pm, input: Record<string, unknown>) =>
  w.t.kernel.execute(decideAiProposal, actor, input, 'test');
const devices = (sn: string) => countRows(w.testDb.url, 'device WHERE sn = $1', [sn]);

beforeAll(async () => {
  w = await openWorkWorld();
  w.t.grant(pm, createAiProposal.permission, decideAiProposal.permission, openAiProposals.permission);
  w.t.grant(sales, decideAiProposal.permission);
});

afterAll(async () => {
  await w.close();
});

describe('work.proposal.create', () => {
  it('stores an open proposal with its source; the same source and record again is the same proposal', async () => {
    const a = await propose('SN-0001');
    expect(await propose('SN-0001')).toEqual({
      proposalId: a.proposalId,
      duplicate: true,
      alreadyRecorded: null,
    });
    const open = await w.t.kernel.read(openAiProposals, pm, { siteId: w.siteId });
    expect(open.map((p) => [p.id, p.agent, p.source.ref, p.source.label])).toEqual([
      [a.proposalId, 'mcp:test-agent', source.ref, source.label],
    ]);
    expect(await devices('SN-0001')).toBe(0);
  });

  it('refuses an input the target command would refuse', async () => {
    await expect(
      w.t.kernel.execute(
        createAiProposal,
        agent,
        { siteId: w.siteId, targetCommand: 'devices.device.register', input: { siteId: w.siteId }, source },
        'test',
      ),
    ).rejects.toBeInstanceOf(ValidationFailed);
  });
});

describe('work.proposal.decide', () => {
  it('an agent cannot decide; a person without the target permission cannot accept', async () => {
    const { proposalId } = await propose('SN-0002');
    await expect(decide(agent, { proposalId, decision: 'accept' })).rejects.toBeInstanceOf(Forbidden);
    await expect(decide(sales, { proposalId, decision: 'accept' })).rejects.toBeInstanceOf(Forbidden);
    expect(await devices('SN-0002')).toBe(0);
  });

  it('accepting creates the record as the person, once; the proposal leaves the open list', async () => {
    const { proposalId } = await propose('SN-0002');
    const r = await decide(pm, { proposalId, decision: 'accept' });
    expect(r.status).toBe('accepted');
    expect(await devices('SN-0002')).toBe(1);
    await expect(decide(pm, { proposalId, decision: 'accept' })).rejects.toBeInstanceOf(Conflict);
    const open = await w.t.kernel.read(openAiProposals, pm, {});
    expect(open.map((p) => p.id)).not.toContain(proposalId);
  });

  it('edit accepts the corrected input; reject keeps a reason and creates nothing', async () => {
    const edited = await propose('SN-0003', '<m2@example.test>');
    await decide(pm, { proposalId: edited.proposalId, decision: 'edit', input: device('SN-0004') });
    expect([await devices('SN-0003'), await devices('SN-0004')]).toEqual([0, 1]);
    const rejected = await propose('SN-0005', '<m3@example.test>');
    await decide(pm, { proposalId: rejected.proposalId, decision: 'reject', reason: 'Not our store' });
    // The Decided tab (D-69): what was decided in the last seven days, by whom and why; the open list has none of it.
    const decided = await w.t.kernel.read(openAiProposals, pm, { state: 'decided' });
    expect(decided.find((p) => p.id === rejected.proposalId)).toMatchObject({
      status: 'rejected',
      decidedBy: pm.id,
      rejectReason: 'Not our store',
    });
    expect(decided.map((p) => p.status)).not.toContain('open');
    expect(await devices('SN-0005')).toBe(0);
    expect(
      await countRows(
        w.testDb.url,
        "ai_proposal WHERE status = 'rejected' AND reject_reason = 'Not our store'",
      ),
    ).toBe(1);
    expect(await countRows(w.testDb.url, "audit_event WHERE command = 'work.proposal.decide'")).toBe(3);
  });

  it('D-72: an agent proposes a checklist item; a PM cannot accept it, a director can', async () => {
    const director = aStaffActor({ roles: ['director'] });
    w.t.grant(
      director,
      createTemplate.permission,
      openRequest.permission,
      requestForm.permission,
      decideAiProposal.permission,
    );
    const { siteId } = w;
    const { id: templateId } = await w.t.kernel.execute(createTemplate, director, acceptanceFormS, 'test');
    const { id: requestId } = await w.t.kernel.execute(openRequest, director, { siteId, templateId }, 'test');
    const item = { labelEn: 'Old sensors removed', labelZh: '旧传感器已拆除', requirement: 'required' };
    const input = { siteId, requestId, appliesTo: 'client', reason: 'Replacement project', ...item };
    const chat = { kind: 'chat', ref: 'Director, 22 Dec' };
    const { proposalId } = await w.t.kernel.execute(
      createAiProposal,
      agent,
      { siteId, targetCommand: 'forms.field.add', input, source: chat },
      'test',
    );
    const labels = async () =>
      (await w.t.kernel.read(requestForm, director, { requestId })).fields.map((f) => f.labelEn);
    await expect(decide(pm, { proposalId, decision: 'accept' })).rejects.toBeInstanceOf(Forbidden);
    expect(await labels()).not.toContain(item.labelEn);
    await decide(director, { proposalId, decision: 'accept' });
    expect(await labels()).toContain(item.labelEn);
  });
});
