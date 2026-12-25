// installers.supplierInvoice.record / confirm — E12 AC7 (D-34 N1, N5): an installer's invoice for a job, in its currency
// and in EUR with the rate used. A person's entry is confirmed at once; an AI agent's waits for a person, who confirms
// it (an agent never confirms money data). One active invoice per installer and number. Anonymised data only.
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { aStaffActor, countRows, createTestDatabase, runAsOwner, type TestDatabase } from '@ocs/testing';
import {
  Conflict,
  Forbidden,
  NotFound,
  openTestKernel,
  ValidationFailed,
  type TestKernel,
} from '../../kernel/index.ts';
import { createClient, createSite } from '../../org/index.ts';
import { confirmSupplierInvoice } from '../commands/confirm-supplier-invoice.ts';
import { createJob } from '../commands/create-job.ts';
import { rejectSupplierInvoice } from '../commands/reject-proposal.ts';
import { recordSupplierInvoice } from '../commands/record-supplier-invoice.ts';

const pm = aStaffActor({ roles: ['pm'] });
const agent = { ...pm, via: 'mcp:test-agent' };
const installer = randomUUID();
let testDb: TestDatabase;
let t: TestKernel;
let jobId: string;
const invoice = (reference: string, more: Record<string, unknown> = {}) => ({
  jobId,
  partnerId: installer,
  reference,
  invoiceDate: '2026-11-27',
  amount: '470.00',
  currency: 'PLN',
  fxRate: '0.23',
  fxDate: '2026-11-27',
  ...more,
});
const record = (input: Record<string, unknown>, actor = pm) =>
  t.kernel.execute(recordSupplierInvoice, actor, input, 'test');

beforeAll(async () => {
  testDb = await createTestDatabase(inject('postgresUrl'));
  t = await openTestKernel(testDb.url);
  t.grant(pm, createClient.permission, createSite.permission, createJob.permission);
  t.grant(
    pm,
    recordSupplierInvoice.permission,
    confirmSupplierInvoice.permission,
    rejectSupplierInvoice.permission,
  );
  const a = await t.kernel.execute(createClient, pm, { shortCode: 'CLIENTA', name: 'Client A' }, 'test');
  const place = { countryCode: 'PL', cityCode: 'WAW', cityName: 'Warsaw', name: 'Store 1', standard: 'S' };
  const site = await t.kernel.execute(createSite, pm, { clientId: a.id, ...place }, 'test');
  await runAsOwner(
    testDb.url,
    `INSERT INTO partner (id, real_name, country_code) VALUES ($1, 'Partner X', 'PL')`,
    [installer],
  );
  ({ id: jobId } = await t.kernel.execute(
    createJob,
    pm,
    { siteId: site.id, scope: 'partial', sensorCount: 4 },
    'test',
  ));
});

afterAll(async () => {
  await t.close();
  await testDb.drop();
});

describe('installers.supplierInvoice.record / confirm — E12 AC7', () => {
  it('a person records an invoice: received, confirmed at once, EUR from the rate', async () => {
    expect(await record(invoice('INV-1'))).toMatchObject({ eurAmount: '108.10', confirmed: true });
    expect(
      await countRows(
        testDb.url,
        `supplier_invoice WHERE reference = 'INV-1' AND status = 'received' AND confirmed_at IS NOT NULL AND proposed_via = 'web'`,
      ),
    ).toBe(1);
    await expect(record(invoice('INV-1'))).rejects.toBeInstanceOf(Conflict);
  });

  it("an AI agent's invoice waits; only a person confirms it, once", async () => {
    const { id } = await record(invoice('INV-2', { sourceRef: 'mail 2026-11-27' }), agent);
    expect(await countRows(testDb.url, `supplier_invoice WHERE id = $1 AND confirmed_at IS NULL`, [id])).toBe(
      1,
    );
    const confirm = (actor: typeof pm) =>
      t.kernel.execute(confirmSupplierInvoice, actor, { invoiceId: id }, 'test');
    await expect(confirm(agent)).rejects.toBeInstanceOf(Forbidden);
    await confirm(pm);
    expect(
      await countRows(testDb.url, `supplier_invoice WHERE id = $1 AND confirmed_by = $2`, [id, pm.id]),
    ).toBe(1);
    await expect(confirm(pm)).rejects.toBeInstanceOf(Conflict);
  });

  it("a person refuses an AI agent's invoice; its number is free for the right one", async () => {
    const wrong = await record(invoice('INV-4', { sourceRef: 'mail 2026-11-28' }), agent);
    const refuse = (actor: typeof pm) =>
      t.kernel.execute(rejectSupplierInvoice, actor, { invoiceId: wrong.id, reason: 'Wrong job' }, 'test');
    await expect(refuse(agent)).rejects.toBeInstanceOf(Forbidden);
    await refuse(pm);
    const right = await record(invoice('INV-4'));
    expect(right.id).not.toBe(wrong.id);
  });

  it('refuses a non-EUR invoice without a rate, an unknown job or installer, and a role without the permission', async () => {
    await expect(record(invoice('INV-3', { fxRate: undefined }))).rejects.toBeInstanceOf(ValidationFailed);
    await expect(record(invoice('INV-3', { jobId: randomUUID() }))).rejects.toBeInstanceOf(NotFound);
    await expect(record(invoice('INV-3', { partnerId: randomUUID() }))).rejects.toBeInstanceOf(NotFound);
    await expect(record(invoice('INV-3'), aStaffActor({ roles: ['sales'] }))).rejects.toBeInstanceOf(
      Forbidden,
    );
    expect(await countRows(testDb.url, `supplier_invoice WHERE reference = 'INV-3'`)).toBe(0);
  });

  it("D-58: an AI agent's invoice must name its source message", async () => {
    await expect(record(invoice('INV-SRC'), agent)).rejects.toBeInstanceOf(ValidationFailed);
  });
});
