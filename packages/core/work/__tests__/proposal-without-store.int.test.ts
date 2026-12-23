// Vlad, 23 Dec: some forms are about no single store: device codes, a form template, a market's handover, a person who
// leaves. An AI agent proposes them without a store; a person accepts (D-58). Invented data only.
import { afterAll, beforeAll, expect, it } from 'vitest';
import type { z } from 'zod';
import { aStaffActor, countRows } from '@ocs/testing';
import { createTemplate } from '../../forms/index.ts';
import { setHandoverNeeded } from '../../intake/index.ts';
import { Forbidden, RuleViolation, ValidationFailed, type Command } from '../../kernel/index.ts';
import { importDeviceCodes } from '../../shipments/index.ts';
import { createAiProposal } from '../commands/create-proposal.ts';
import { decideAiProposal } from '../commands/decide-proposal.ts';
import { flagLeaver } from '../commands/flag-leaver.ts';
import { transferOwner } from '../commands/transfer-owner.ts';
import { openAiProposals } from '../queries/open-proposals.ts';
import { openWorkWorld, type WorkWorld } from './fixture.ts';

const director = aStaffActor({ roles: ['director'] });
const agent = { ...director, via: 'mcp:test-agent' };
const leaver = aStaffActor({ roles: ['pm'] });
const successor = aStaffActor({ roles: ['pm'] });
let w: WorkWorld;
const run = <S extends z.ZodType, R>(cmd: Command<S, R>, input: unknown, actor: typeof director = director) =>
  w.t.kernel.execute(cmd, actor, input, 'test');
const propose = (targetCommand: string, input: Record<string, unknown>, more = {}) =>
  run(createAiProposal, { targetCommand, input, source: { kind: 'chat', ref: 'chat-0001' }, ...more }, agent);
const accept = async (p: ReturnType<typeof propose>) =>
  run(decideAiProposal, { proposalId: (await p).proposalId, decision: 'accept' });
const count = (what: string) => countRows(w.testDb.url, what);
const codes = { codes: [{ deviceId: 'AAAA-0000-0000-0001', sn: 'VV-0001' }], source: 'factory_list' };

beforeAll(async () => {
  w = await openWorkWorld();
  w.t.grant(director, createAiProposal.permission, decideAiProposal.permission, openAiProposals.permission);
  w.t.grant(director, importDeviceCodes.permission, createTemplate.permission, setHandoverNeeded.permission);
  w.t.grant(director, flagLeaver.permission, transferOwner.permission);
  for (const actor of [leaver, successor]) await w.account(actor);
});
afterAll(async () => {
  await w.close();
});

it('a list of device codes names no store and no client; a store where there is none is refused', async () => {
  await expect(run(importDeviceCodes, codes, agent)).rejects.toBeInstanceOf(Forbidden);
  await expect(propose('shipments.deviceCode.import', codes, { siteId: w.siteId })).rejects.toBeInstanceOf(
    ValidationFailed,
  );
  const open = propose('shipments.deviceCode.import', codes);
  await open;
  expect(await w.t.kernel.read(openAiProposals, director, {})).toMatchObject([
    { clientId: null, siteId: null, targetCommand: 'shipments.deviceCode.import' },
  ]);
  expect(await count('device_code')).toBe(0);
  await accept(open);
  expect(await count('device_code')).toBe(1);
});

it('what is about a store still needs one', async () => {
  await expect(propose('work.note.save', { siteId: w.siteId, body: 'A note' })).rejects.toBeInstanceOf(
    ValidationFailed,
  );
});

it('a market without a handover names its client', async () => {
  const input = { clientId: w.clientId, countryCode: 'ES', needed: false, reason: 'Small market' };
  await accept(propose('intake.handover.setNeeded', input));
  expect(await count(`ai_proposal WHERE client_id = '${w.clientId}' AND site_id IS NULL`)).toBe(1);
});

it('a transfer needs the person flagged as leaving first', async () => {
  const move = { fromUserId: leaver.id, toUserId: successor.id };
  await expect(propose('work.owner.transfer', move)).rejects.toBeInstanceOf(RuleViolation);
  await accept(propose('work.leaver.flag', { userId: leaver.id, leftOn: '2026-12-31' }));
  expect(await accept(propose('work.owner.transfer', move))).toMatchObject({ status: 'accepted' });
});
