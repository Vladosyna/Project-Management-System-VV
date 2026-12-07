// installers.supplierInvoice.check / requestPayment — E12 AC7 (P-05, P-07): an installer invoice is checked against the
// CEO-approved quote of the same installer (at most +10 % in EUR, D-56) and the visit outcome (done); otherwise it is refused
// with the reasons, and a person may dispute it with a note. Only a checked invoice gets a payment request (DingTalk OA
// reference). A person only; an AI agent's invoice must be confirmed first. Anonymised data only.
import { randomUUID } from 'node:crypto';
import type { z } from 'zod';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { aStaffActor, countRows, createTestDatabase, runAsOwner, type TestDatabase } from '@ocs/testing';
import {
  Forbidden,
  openTestKernel,
  RuleViolation,
  type Command,
  type TestKernel,
} from '../../kernel/index.ts';
import { createClient, createSite } from '../../org/index.ts';
import { checkSupplierInvoice } from '../commands/check-supplier-invoice.ts';
import { createJob } from '../commands/create-job.ts';
import { proposeQuote } from '../commands/propose-quote.ts';
import { recordApproval } from '../commands/record-approval.ts';
import { recordSupplierInvoice } from '../commands/record-supplier-invoice.ts';
import { requestSupplierPayment } from '../commands/request-supplier-payment.ts';
import { siteJobs } from '../queries/site-jobs.ts';

const pm = aStaffActor({ roles: ['pm'] });
const agent = { ...pm, via: 'mcp:test-agent' };
const installer = randomUUID();
const other = randomUUID();
let testDb: TestDatabase;
let t: TestKernel;
let jobId: string;
let siteId: string;
const run = <S extends z.ZodType, R>(cmd: Command<S, R>, input: unknown, actor: typeof pm = pm) =>
  t.kernel.execute(cmd, actor, input, 'test');
const invoice = async (reference: string, more: Record<string, unknown> = {}, actor = pm) =>
  (
    await run(
      recordSupplierInvoice,
      {
        jobId,
        partnerId: installer,
        reference,
        invoiceDate: '2026-12-16',
        amount: '450.00',
        currency: 'EUR',
        fxDate: '2026-12-16',
        sourceRef: 'Message 0001',
        ...more,
      },
      actor,
    )
  ).id;
const statusOf = (id: string, status: string) =>
  countRows(testDb.url, 'supplier_invoice WHERE id = $1 AND status = $2', [id, status]);

beforeAll(async () => {
  testDb = await createTestDatabase(inject('postgresUrl'));
  t = await openTestKernel(testDb.url);
  t.grant(pm, createClient.permission, createSite.permission, createJob.permission, proposeQuote.permission);
  t.grant(pm, recordApproval.permission, recordSupplierInvoice.permission, checkSupplierInvoice.permission);
  t.grant(pm, requestSupplierPayment.permission, siteJobs.permission);
  const a = await run(createClient, { shortCode: 'CLIENTA', name: 'Client A' });
  const site = await run(createSite, {
    clientId: a.id,
    countryCode: 'PL',
    cityCode: 'WAW',
    cityName: 'Warsaw',
    name: 'Store 1',
    standard: 'S',
  });
  for (const id of [installer, other])
    await runAsOwner(testDb.url, `INSERT INTO partner (id, real_name, country_code) VALUES ($1, $2, 'PL')`, [
      id,
      `Partner ${id.slice(0, 4)}`,
    ]);
  siteId = site.id;
  ({ id: jobId } = await run(createJob, { siteId: site.id, scope: 'partial', sensorCount: 4 }));
  const quote = await run(proposeQuote, {
    jobId,
    partnerId: installer,
    lines: [{ kind: 'unit', description: 'Mount and cable a sensor', quantity: 4, unitPrice: '120.00' }],
    currency: 'EUR',
    fxDate: '2026-12-01',
    source: { kind: 'pdf' },
  });
  await run(recordApproval, {
    jobId,
    quoteId: quote.id,
    approvalRef: 'OA-2026-001',
    approvedOn: '2026-12-02',
    singleQuoteReason: 'Only installer in the region',
  });
});

afterAll(async () => {
  await t.close();
  await testDb.drop();
});

describe('installers.supplierInvoice.check / requestPayment — E12 AC7', () => {
  it('refuses to check before the visit is done, and names the reasons', async () => {
    const id = await invoice('INV-10');
    await expect(run(checkSupplierInvoice, { invoiceId: id, outcome: 'checked' })).rejects.toThrow(/visit/);
    expect(await statusOf(id, 'received')).toBe(1);
  });

  it('checks an invoice of the approved installer within the approved quote; then requests payment', async () => {
    await runAsOwner(testDb.url, `UPDATE installer_job SET status = 'done' WHERE id = $1`, [jobId]);
    const id = await invoice('INV-11');
    await run(checkSupplierInvoice, { invoiceId: id, outcome: 'checked' });
    expect(await statusOf(id, 'checked')).toBe(1);
    await run(requestSupplierPayment, { invoiceId: id, paymentRef: 'OA-PAY-2026-007' });
    expect(
      await countRows(
        testDb.url,
        `supplier_invoice WHERE id = $1 AND status = 'payment_requested' AND payment_ref = 'OA-PAY-2026-007'`,
        [id],
      ),
    ).toBe(1);
  });

  it('refuses an invoice above the approved quote or from another installer; a person disputes it with a note', async () => {
    const atLimit = await invoice('INV-15', { amount: '528.00' }); // exactly +10 % passes
    await run(checkSupplierInvoice, { invoiceId: atLimit, outcome: 'checked' });
    const above = await invoice('INV-12', { amount: '528.05' }); // +10.01 % is refused, with the amounts
    await expect(run(checkSupplierInvoice, { invoiceId: above, outcome: 'checked' })).rejects.toThrow(
      'invoiced 528.05 EUR against the approved 480.00 EUR (+10.01 %; at most +10 %)',
    );
    const stranger = await invoice('INV-13', { partnerId: other });
    await expect(
      run(checkSupplierInvoice, { invoiceId: stranger, outcome: 'checked' }),
    ).rejects.toBeInstanceOf(RuleViolation);
    await run(checkSupplierInvoice, {
      invoiceId: above,
      outcome: 'disputed',
      note: 'Above the approved quote by 0.01 EUR',
    });
    expect(
      await countRows(
        testDb.url,
        `supplier_invoice WHERE id = $1 AND status = 'disputed' AND check_note IS NOT NULL`,
        [above],
      ),
    ).toBe(1);
    await expect(
      run(requestSupplierPayment, { invoiceId: above, paymentRef: 'OA-PAY-X' }),
    ).rejects.toBeInstanceOf(RuleViolation);
  });

  it("an AI agent's invoice must be confirmed first; an agent never checks or requests payment", async () => {
    const proposed = await invoice('INV-14', {}, agent);
    await expect(run(checkSupplierInvoice, { invoiceId: proposed, outcome: 'checked' })).rejects.toThrow(
      /confirm/,
    );
    await expect(
      run(checkSupplierInvoice, { invoiceId: proposed, outcome: 'checked' }, agent),
    ).rejects.toBeInstanceOf(Forbidden);
    await expect(
      run(requestSupplierPayment, { invoiceId: proposed, paymentRef: 'OA-1' }, agent),
    ).rejects.toBeInstanceOf(Forbidden);
  });

  it("the site's jobs list each job's invoices: installer, amounts, status, note, payment request, confirmed", async () => {
    const [job] = await t.kernel.read(siteJobs, pm, { siteId });
    const byRef = new Map(job?.invoices.map((i) => [i.reference, i]));
    expect(job?.invoices.map((i) => i.reference)).toEqual([
      'INV-10',
      'INV-11',
      'INV-15',
      'INV-12',
      'INV-13',
      'INV-14',
    ]);
    expect(byRef.get('INV-11')).toMatchObject({
      installer: `Partner ${installer.slice(0, 4)}`,
      amount: '450.00',
      currency: 'EUR',
      eur: '450.00',
      status: 'payment_requested',
      paymentRef: 'OA-PAY-2026-007',
      confirmed: true,
    });
    expect(byRef.get('INV-12')).toMatchObject({
      status: 'disputed',
      note: 'Above the approved quote by 0.01 EUR',
    });
    expect(byRef.get('INV-14')).toMatchObject({
      status: 'received',
      confirmed: false,
      sourceRef: 'Message 0001',
    });
  });
});
