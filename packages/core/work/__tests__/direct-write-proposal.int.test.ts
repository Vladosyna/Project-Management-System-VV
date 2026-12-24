// Vlad, 23-24 Dec: what an agent could only write at once may wait for a person instead: the status of a store, a step, the
// status of a case, a task that is done. The rules for agents hold when it is proposed, not only when it is accepted.
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, expect, it } from 'vitest';
import type { z } from 'zod';
import { aStaffActor } from '@ocs/testing';
import { caseDetail, openCase, setCaseStatus } from '../../cases/index.ts';
import type { Command } from '../../kernel/index.ts';
import { recordStep, siteLifecycle } from '../../lifecycle/index.ts';
import { createSite, setSiteStatus, siteList } from '../../org/index.ts';
import { completeAction, createAction, createAiProposal, decideAiProposal, openActions } from '../index.ts';
import { openWorkWorld, type WorkWorld } from './fixture.ts';

const pm = aStaffActor({ roles: ['pm', 'director'] });
const agent = { ...pm, via: 'mcp:test-agent' };
let w: WorkWorld;
let otherStore: string;
const run = <S extends z.ZodType, R>(cmd: Command<S, R>, input: unknown, actor: typeof pm = pm) =>
  w.t.kernel.execute(cmd, actor, input, 'test');
const propose = (targetCommand: string, input: Record<string, unknown>, siteId = w.siteId) =>
  run(
    createAiProposal,
    { siteId, targetCommand, input, source: { kind: 'mail', ref: 'message-0001' } },
    agent,
  );
const accept = async (p: ReturnType<typeof propose>) =>
  run(decideAiProposal, { proposalId: (await p).proposalId, decision: 'accept' });

beforeAll(async () => {
  w = await openWorkWorld({ clock: () => new Date('2026-12-10T08:00:00Z') });
  await w.account(pm);
  for (const x of [createSite, setSiteStatus, siteList, recordStep, siteLifecycle, openCase, caseDetail])
    w.t.grant(pm, x.permission);
  for (const x of [setCaseStatus, createAction, completeAction, openActions]) w.t.grant(pm, x.permission);
  w.t.grant(pm, createAiProposal.permission, decideAiProposal.permission);
  const place = { countryCode: 'ES', cityCode: 'MAD', cityName: 'Madrid', name: 'Site 002', standard: 'S' };
  otherStore = (await run(createSite, { clientId: w.clientId, ...place })).id;
});
afterAll(async () => {
  await w.close();
});

it('a store goes on hold only when a person accepts; the same status again is refused at once', async () => {
  const hold = { siteId: w.siteId, status: 'on_hold', reason: 'The opening moved' };
  const status = async () => (await w.t.kernel.read(siteList, pm, {})).find((s) => s.id === w.siteId)?.status;
  const p = propose('org.site.setStatus', hold);
  await p;
  expect(await status()).toBe('open');
  await accept(p);
  expect(await status()).toBe('on_hold');
  await expect(propose('org.site.setStatus', { ...hold, reason: hold.reason })).rejects.toThrow('already');
  await run(setSiteStatus, { siteId: w.siteId, status: 'open' });
});

it('a step waits for a person; what an agent may not record it may not propose (D-90)', async () => {
  const up = { siteId: w.siteId, step: 'installed', doneOn: '2026-12-01', withEarlier: true };
  const proof = { evidence: 'Letter of 1 Dec', evidenceKind: 'email' };
  await expect(propose('lifecycle.step.record', { ...up, ...proof, doneOn: '2026-12-20' })).rejects.toThrow(
    'not over',
  );
  const p = propose('lifecycle.step.record', { ...up, ...proof });
  await p;
  const steps = async () =>
    (await w.t.kernel.read(siteLifecycle, pm, { siteId: w.siteId })).steps.map((s) => s.step);
  expect(await steps()).toEqual([]);
  await accept(p);
  expect(await steps()).toContain('installed');
});

it('a case and a task move on only on their own store', async () => {
  const source = { kind: 'manual', ref: 'Call' };
  const about = { clientId: w.clientId, siteId: w.siteId, ownerId: pm.id, source };
  const { id: caseId } = await run(openCase, { ...about, type: 'data', priority: 'P2', title: 'Counts' });
  const triaged = { caseId, status: 'triaged' };
  await expect(propose('cases.caseStatus.set', triaged, otherStore)).rejects.toThrow();
  await accept(propose('cases.caseStatus.set', triaged));
  expect((await w.t.kernel.read(caseDetail, pm, { caseId })).status).toBe('triaged');

  const task = { siteId: w.siteId, title: 'Send the drawing', owner: { userId: pm.id }, due: '2026-12-12' };
  const { id: actionId } = await run(createAction, { ...task, source });
  await expect(propose('work.action.complete', { actionId }, otherStore)).rejects.toThrow();
  await expect(propose('work.action.complete', { actionId: randomUUID() })).rejects.toThrow();
  await accept(propose('work.action.complete', { actionId }));
  expect(await w.t.kernel.read(openActions, pm, { siteId: w.siteId })).toEqual([]);
});
