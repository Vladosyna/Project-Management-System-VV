// Vlad, 23 Dec: an AI agent proposes what the commercial and installer forms do. Each proposal is tried out first: what
// the rules refuse never reaches a person, and trying leaves nothing behind (E12 AC4, AC7; P-11, P-12). Invented data only.
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, expect, it } from 'vitest';
import type { z } from 'zod';
import { aStaffActor, countRows, runAsOwner } from '@ocs/testing';
import { requestPoException } from '../../commercial/index.ts';
import {
  checkSupplierInvoice,
  createJob,
  proposeQuote,
  recordApproval,
  recordSupplierInvoice,
  requestSupplierPayment,
} from '../../installers/index.ts';
import { Forbidden, RuleViolation, ValidationFailed, type Command } from '../../kernel/index.ts';
import { createSite } from '../../org/index.ts';
import { createAiProposal } from '../commands/create-proposal.ts';
import { decideAiProposal } from '../commands/decide-proposal.ts';
import { openWorkWorld, type WorkWorld } from './fixture.ts';

const pm = aStaffActor({ roles: ['pm'] });
const agent = { ...pm, via: 'mcp:test-agent' };
const installer = randomUUID();
let w: WorkWorld;
let otherStore: string;
let jobId: string;
let quoteId: string;
let invoiceId: string;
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
const count = (what: string) => countRows(w.testDb.url, what);
const approval = (more = {}) => ({
  jobId,
  quoteId,
  approvalRef: 'OA-TEST-1',
  approvedOn: '2026-12-02',
  ...more,
});

beforeAll(async () => {
  w = await openWorkWorld();
  w.t.grant(pm, createSite.permission, createJob.permission, proposeQuote.permission);
  w.t.grant(pm, recordApproval.permission, recordSupplierInvoice.permission);
  w.t.grant(pm, checkSupplierInvoice.permission, requestSupplierPayment.permission);
  w.t.grant(pm, requestPoException.permission, createAiProposal.permission, decideAiProposal.permission);
  await runAsOwner(
    w.testDb.url,
    `INSERT INTO partner (id, real_name, country_code) VALUES ($1, 'Partner A', 'ES')`,
    [installer],
  );
  const place = { countryCode: 'ES', cityCode: 'MAD', cityName: 'Madrid', name: 'Site 002', standard: 'S' };
  otherStore = (await run(createSite, { clientId: w.clientId, ...place })).id;
  jobId = (await run(createJob, { siteId: w.siteId, scope: 'partial', sensorCount: 4 })).id;
  const lines = [{ kind: 'unit', description: 'Mount a sensor', quantity: 4, unitPrice: '111.00' }];
  const money = { currency: 'EUR', fxDate: '2026-12-01' };
  quoteId = (
    await run(proposeQuote, { jobId, partnerId: installer, lines, ...money, source: { kind: 'pdf' } })
  ).id;
  const invoice = { reference: 'INV-T1', invoiceDate: '2026-12-16', amount: '444.00', ...money };
  invoiceId = (
    await run(recordSupplierInvoice, { jobId, partnerId: installer, ...invoice, sourceRef: 'Message 0001' })
  ).id;
});
afterAll(async () => {
  await w.close();
});

it('a rule refuses at once, with its clause, and nothing is kept', async () => {
  await expect(propose('installers.approval.record', approval())).rejects.toThrow(/two comparable quotes/);
  await expect(
    propose('installers.supplierInvoice.check', { invoiceId, outcome: 'checked' }),
  ).rejects.toBeInstanceOf(RuleViolation);
  expect(await count('ai_proposal')).toBe(0);
});

it('a proposal stands on the store its record is about', async () => {
  const input = approval({ singleQuoteReason: 'Only installer in the region' });
  await expect(propose('installers.approval.record', input, otherStore)).rejects.toBeInstanceOf(
    ValidationFailed,
  );
});

it('trying out writes nothing; accepted, it runs as the person', async () => {
  const input = approval({ singleQuoteReason: 'Only installer in the region' });
  await expect(run(recordApproval, input, agent)).rejects.toBeInstanceOf(Forbidden);
  const open = propose('installers.approval.record', input);
  await open;
  expect(await count('quote_approval')).toBe(0);
  expect(await count("outbox WHERE event_type = 'installers.approval.recorded'")).toBe(0);
  expect(await accept(open)).toMatchObject({ status: 'accepted' });
  expect(await count('quote_approval')).toBe(1);
});

it('check, then payment request of an installer invoice', async () => {
  await runAsOwner(w.testDb.url, `UPDATE installer_job SET status = 'done' WHERE id = $1`, [jobId]);
  const pay = { invoiceId, paymentRef: 'OA-PAY-TEST-1' };
  await expect(propose('installers.supplierInvoice.requestPayment', pay)).rejects.toThrow(/checked/);
  await accept(propose('installers.supplierInvoice.check', { invoiceId, outcome: 'checked' }));
  await accept(propose('installers.supplierInvoice.requestPayment', pay));
  expect(await count("supplier_invoice WHERE status = 'payment_requested'")).toBe(1);
});

it('a letter of commitment waits for a person before the sponsor is asked', async () => {
  const input = { siteId: w.siteId, letterRef: 'Message 0002', poDue: '2099-01-15' };
  const open = propose('commercial.poException.request', input);
  await open;
  expect(await count('po_exception')).toBe(0);
  await accept(open);
  expect(await count('po_exception')).toBe(1);
});
