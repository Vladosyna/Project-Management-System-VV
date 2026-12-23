// Vlad, 23 Dec: an AI agent proposes what the device, shipment, note and form comment screens do (D-58). Refused at once
// where no person could accept, kept out of the records until one does. Invented data only.
import { afterAll, beforeAll, expect, it } from 'vitest';
import type { z } from 'zod';
import { aStaffActor, countRows } from '@ocs/testing';
import { importDevices } from '../../devices/index.ts';
import { addFormComment, createTemplate, openRequest } from '../../forms/index.ts';
import { Conflict, Forbidden, NotFound, ValidationFailed, type Command } from '../../kernel/index.ts';
import { createSite } from '../../org/index.ts';
import { confirmArrival, importDeviceCodes, proposeShipment, recordMovement } from '../../shipments/index.ts';
import { createAiProposal } from '../commands/create-proposal.ts';
import { decideAiProposal } from '../commands/decide-proposal.ts';
import { saveNote } from '../commands/save-note.ts';
import { openWorkWorld, type WorkWorld } from './fixture.ts';

const pm = aStaffActor({ roles: ['pm'] });
const agent = { ...pm, via: 'mcp:test-agent' };
let w: WorkWorld;
let otherStore: string;
let shipmentId: string;
const run = <S extends z.ZodType, R>(cmd: Command<S, R>, input: unknown, actor: typeof pm = pm) =>
  w.t.kernel.execute(cmd, actor, input, 'test');
const propose = (targetCommand: string, input: Record<string, unknown>, siteId = w.siteId) =>
  run(
    createAiProposal,
    { siteId, targetCommand, input, source: { kind: 'kb_file', ref: 'packing-list-1' } },
    agent,
  );
const accept = async (p: ReturnType<typeof propose>) =>
  run(decideAiProposal, { proposalId: (await p).proposalId, decision: 'accept' });
const count = (what: string) => countRows(w.testDb.url, what);

beforeAll(async () => {
  w = await openWorkWorld();
  w.t.grant(pm, createSite.permission, importDevices.permission, confirmArrival.permission);
  w.t.grant(pm, importDeviceCodes.permission, proposeShipment.permission, recordMovement.permission);
  w.t.grant(pm, createTemplate.permission, openRequest.permission, addFormComment.permission);
  w.t.grant(pm, saveNote.permission, createAiProposal.permission, decideAiProposal.permission);
  const place = { countryCode: 'ES', cityCode: 'MAD', cityName: 'Madrid', name: 'Site 002', standard: 'S' };
  otherStore = (await run(createSite, { clientId: w.clientId, ...place })).id;
  const codes = [{ deviceId: 'AAAA-0000-0000-0001', sn: 'VV-0001', model: 'G6' }];
  await run(importDeviceCodes, { codes, source: 'factory_list' });
  shipmentId = (
    await run(proposeShipment, {
      carrier: 'DHL',
      awb: 'AWB-1',
      countryCode: 'ES',
      consignee: 'Store manager',
      declared: { amount: '10.00', currency: 'EUR' },
      items: [{ siteId: w.siteId }],
    })
  ).id;
});
afterAll(async () => {
  await w.close();
});

it('a device list waits for a person, then registers every device', async () => {
  const input = {
    siteId: w.siteId,
    rows: [1, 2, 3].map((n) => ({ sn: `VV-010${String(n)}`, model: 'G6' })),
    source: 'Packing list 1',
  };
  await expect(run(importDevices, input, agent)).rejects.toBeInstanceOf(Forbidden);
  const open = propose('devices.device.import', input);
  await open;
  expect(await count('device')).toBe(0);
  await accept(open);
  expect(await count('device')).toBe(3);
});

it('an arrival is proposed on a store the shipment goes to, once', async () => {
  const input = { shipmentId, deliveredOn: '2026-12-20' };
  await expect(propose('shipments.shipment.confirmArrival', input, otherStore)).rejects.toBeInstanceOf(
    ValidationFailed,
  );
  await accept(propose('shipments.shipment.confirmArrival', input));
  expect(await count("shipment WHERE status = 'delivered'")).toBe(1);
  await expect(propose('shipments.shipment.confirmArrival', input)).rejects.toBeInstanceOf(Conflict);
});

it('a movement needs a device OCS knows', async () => {
  const input = { code: 'VV-0001', purpose: 'installation', siteId: w.siteId, via: 'web' };
  await expect(
    propose('shipments.device.recordMovement', { ...input, code: 'VV-9999' }),
  ).rejects.toBeInstanceOf(NotFound);
  await accept(propose('shipments.device.recordMovement', input));
  expect(await count("device_movement WHERE sn = 'VV-0001'")).toBe(1);
});

it('a note is written once a person accepts it', async () => {
  const open = propose('work.note.save', { siteId: w.siteId, body: 'The rear door is used for deliveries' });
  await open;
  expect(await count('project_note')).toBe(0);
  await accept(open);
  expect(await count("project_note WHERE visibility = 'internal'")).toBe(1);
});

it('a comment to the market is written by a person who accepts it, on the store of the form', async () => {
  const field = {
    key: 'opening_date',
    section: 'A',
    labelEn: 'Opening date',
    labelZh: '开业日期',
    type: 'date',
    requirement: 'required',
    answeredBy: 'market',
  };
  const { id: templateId } = await run(createTemplate, { name: 'Market Input', version: 1, fields: [field] });
  const { id: requestId } = await run(openRequest, { siteId: w.siteId, templateId });
  const input = { requestId, field: 'opening_date', body: 'Is this the public opening?' };
  await expect(propose('forms.comment.add', input, otherStore)).rejects.toBeInstanceOf(ValidationFailed);
  const open = propose('forms.comment.add', input);
  await open;
  expect(await count('form_comment')).toBe(0);
  await accept(open);
  expect(await count('form_comment')).toBe(1);
});
