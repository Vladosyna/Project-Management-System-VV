// D-69 (4) (Vlad, 22 Dec): a second pass over the same file creates nothing. An AI proposal equal to the record is not
// stored; the audit names the record. One different value makes it a proposal again.
import { afterAll, beforeAll, expect, it } from 'vitest';
import { aStaffActor, countRows } from '@ocs/testing';
import { registerDevice } from '../../devices/index.ts';
import { saveProposal } from '../../quotations/index.ts';
import { createAction } from '../commands/create-action.ts';
import { createAiProposal } from '../commands/create-proposal.ts';
import { openWorkWorld, type WorkWorld } from './fixture.ts';

const pm = aStaffActor({ roles: ['pm'] });
const agent = { ...pm, via: 'mcp:test-agent' };
let w: WorkWorld;
let n = 0;
const propose = (targetCommand: string, input: Record<string, unknown>) =>
  w.t.kernel.execute(
    createAiProposal,
    agent,
    {
      siteId: w.siteId,
      targetCommand,
      input: { siteId: w.siteId, ...input },
      source: { kind: 'kb_file', ref: `file-${String((n += 1))}` },
    },
    'test',
  );
const stored = () => countRows(w.testDb.url, 'ai_proposal');

beforeAll(async () => {
  w = await openWorkWorld();
  w.t.grant(
    pm,
    createAiProposal.permission,
    registerDevice.permission,
    saveProposal.permission,
    createAction.permission,
  );
});
afterAll(async () => {
  await w.close();
});

it('a device with the same values is dropped, and the audit names it; another firmware is a proposal', async () => {
  const device = { sn: 'SN-0001', model: 'G6', mac: 'aa-bb-cc-dd-ee-01', firmware: '1.0' };
  const { id } = await w.t.kernel.execute(
    registerDevice,
    pm,
    { siteId: w.siteId, ...device, status: 'online' },
    'test',
  );
  for (const same of [{ ...device, status: 'online' }, device, { sn: 'sn-0001', model: 'G6' }])
    expect(await propose('devices.device.register', same)).toEqual({
      proposalId: null,
      duplicate: false,
      alreadyRecorded: { type: 'device', id },
    });
  expect(await stored()).toBe(0);
  expect(
    await countRows(w.testDb.url, `audit_event WHERE object_id = $1 AND after->>'alreadyRecorded' = 'true'`, [
      id,
    ]),
  ).toBe(3);
  expect(
    (await propose('devices.device.register', { ...device, firmware: '1.1' })).proposalId,
  ).not.toBeNull();
});

it('the current installation plan is dropped in any item order; another count or reference is a proposal', async () => {
  const items = [
    { code: 'G6-W', count: 2 },
    { code: 'G6S-W', count: 1 },
  ];
  const plan = { proposalRef: 'P-1', items };
  const { id } = await w.t.kernel.execute(saveProposal, pm, { siteId: w.siteId, ...plan }, 'test');
  const again = await propose('quotations.proposal.save', { ...plan, items: [...items].reverse() });
  expect(again.alreadyRecorded).toEqual({ type: 'site_proposal', id });
  for (const other of [
    { ...plan, proposalRef: 'P-2' },
    { ...plan, items: [{ code: 'G6-W', count: 3 }] },
  ])
    expect((await propose('quotations.proposal.save', other)).alreadyRecorded).toBeNull();
});

it('the same action is dropped; another date is a proposal', async () => {
  const action = {
    title: 'Ask for the floor plan',
    owner: { name: 'Person A' },
    due: '2027-01-15',
    source: { kind: 'mail' },
  };
  const { id } = await w.t.kernel.execute(createAction, pm, { siteId: w.siteId, ...action }, 'test');
  expect((await propose('work.action.create', action)).alreadyRecorded).toEqual({ type: 'action', id });
  expect((await propose('work.action.create', { ...action, due: '2027-01-16' })).alreadyRecorded).toBeNull();
});
