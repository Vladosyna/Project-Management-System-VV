// D-66 — installer quote and invoice per market, split per store; R42. Invented figures and names only.
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { aStaffActor, createTestDatabase, runAsOwner, type TestDatabase } from '@ocs/testing';
import {
  Conflict,
  Forbidden,
  openTestKernel,
  ValidationFailed,
  type TestKernel,
} from '../../kernel/index.ts';
import { createClient, createSite } from '../../org/index.ts';
import { confirmDocument } from '../commands/confirm-document.ts';
import { createJob } from '../commands/create-job.ts';
import { proposeQuote } from '../commands/propose-quote.ts';
import { recordApproval } from '../commands/record-approval.ts';
import { recordSupplierInvoice } from '../commands/record-supplier-invoice.ts';
import { setJobStatus } from '../commands/set-job-status.ts';
import { proposeDocument } from '../commands/propose-document.ts';
import { rejectDocument } from '../commands/reject-proposal.ts';
import { marketCosts } from '../queries/market-costs.ts';

const pm = aStaffActor({ roles: ['pm'] });
const agent = { ...pm, via: 'mcp:test-agent' };
const installer = randomUUID();
let testDb: TestDatabase;
let t: TestKernel;
let clientId: string;
let s1: string;
let s2: string;
let other: string;

const doc = (more: Record<string, unknown>) => ({
  clientId,
  countryCode: 'PT',
  partnerId: installer,
  kind: 'quote',
  reference: 'Q-1',
  documentDate: '2026-12-01',
  currency: 'EUR',
  fxDate: '2026-12-01',
  sites: [{ siteId: s1 }, { siteId: s2 }],
  lines: [
    { siteId: s1, kind: 'unit', description: 'Sensor installation', quantity: 3, unitPrice: '100.00' },
    { siteId: s2, kind: 'unit', description: 'Sensor installation', quantity: 1, unitPrice: '100.00' },
    { siteId: null, kind: 'travel', description: 'Trip', quantity: 1, unitPrice: '50.00' },
  ],
  ...more,
});

beforeAll(async () => {
  testDb = await createTestDatabase(inject('postgresUrl'));
  t = await openTestKernel(testDb.url);
  t.grant(pm, createClient.permission, createSite.permission, proposeDocument.permission);
  t.grant(pm, confirmDocument.permission, rejectDocument.permission, marketCosts.permission);
  ({ id: clientId } = await t.kernel.execute(
    createClient,
    pm,
    { shortCode: 'CLIENTA', name: 'Client A' },
    'test',
  ));
  const place = { countryCode: 'PT', cityCode: 'LIS', cityName: 'Lisbon', standard: 'S' };
  ({ id: s1 } = await t.kernel.execute(createSite, pm, { clientId, ...place, name: 'Store 1' }, 'test'));
  ({ id: s2 } = await t.kernel.execute(createSite, pm, { clientId, ...place, name: 'Store 2' }, 'test'));
  ({ id: other } = await t.kernel.execute(
    createSite,
    pm,
    { clientId, countryCode: 'ES', cityCode: 'MAD', cityName: 'Madrid', standard: 'S', name: 'Store ES' },
    'test',
  ));
  await runAsOwner(
    testDb.url,
    `INSERT INTO partner (id, real_name, country_code) VALUES ($1, 'Partner X', 'PT')`,
    [installer],
  );
});

afterAll(async () => {
  await t.close();
  await testDb.drop();
});

describe('installer documents (D-66)', () => {
  it('refuses a store of another country and a line for a store not listed', async () => {
    await expect(
      t.kernel.execute(proposeDocument, pm, doc({ sites: [{ siteId: s1 }, { siteId: other }] }), 'test'),
    ).rejects.toBeInstanceOf(ValidationFailed);
    await expect(
      t.kernel.execute(
        proposeDocument,
        pm,
        doc({
          sites: [{ siteId: s1 }],
          lines: [{ siteId: s2, kind: 'unit', description: 'x', quantity: 1, unitPrice: '1' }],
        }),
        'test',
      ),
    ).rejects.toBeInstanceOf(ValidationFailed);
  });

  it('splits per store with common lines equally; an invoice above the quote raises R42 for that store', async () => {
    const q = await t.kernel.execute(proposeDocument, pm, doc({}), 'test');
    expect(q).toMatchObject({ amount: '450.00', confirmed: true });
    // An AI agent's invoice waits for a person and must name its source.
    const invoice = doc({
      kind: 'invoice',
      reference: 'INV-1',
      quoteId: q.id,
      sites: [
        { siteId: s1, outcome: 'done' },
        { siteId: s2, outcome: 'skipped' },
      ],
      lines: [
        { siteId: s1, kind: 'unit', description: 'Sensor installation', quantity: 3, unitPrice: '100.00' },
        { siteId: s1, kind: 'extra', description: 'Extra cable', quantity: 1, unitPrice: '40.00' },
        { siteId: s2, kind: 'wasted_visit', description: 'Store not ready', quantity: 1, unitPrice: '60.00' },
        { siteId: s1, kind: 'deduction', description: 'Late arrival', quantity: 1, unitPrice: '10.00' },
        { siteId: null, kind: 'travel', description: 'Trip', quantity: 1, unitPrice: '50.00' },
      ],
    });
    await expect(t.kernel.execute(proposeDocument, agent, invoice, 'test')).rejects.toBeInstanceOf(
      ValidationFailed,
    );
    const inv = await t.kernel.execute(
      proposeDocument,
      agent,
      { ...invoice, sourceRef: 'Message 0001' },
      'test',
    );
    expect(inv).toMatchObject({ amount: '440.00', confirmed: false });

    // Before confirmation only the quote counts.
    let costs = await t.kernel.read(marketCosts, pm, { clientId, countryCode: 'PT' });
    expect(costs.stores.find((s) => s.siteId === s1)).toMatchObject({
      quotedEur: '325.00',
      invoicedEur: null,
      planGap: 'quoted_not_planned',
    });
    // I2: a date closes the gap.
    await runAsOwner(testDb.url, `UPDATE site SET planned_installation_date = '2026-12-10' WHERE id = $1`, [
      s1,
    ]);
    costs = await t.kernel.read(marketCosts, pm, { clientId, countryCode: 'PT' });
    expect(costs.stores.find((s) => s.siteId === s1)).toMatchObject({
      plannedInstallationDate: '2026-12-10',
      planGap: null,
    });

    await expect(
      t.kernel.execute(confirmDocument, agent, { documentId: inv.id }, 'test'),
    ).rejects.toBeInstanceOf(Forbidden);
    await t.kernel.execute(confirmDocument, pm, { documentId: inv.id }, 'test');
    await expect(
      t.kernel.execute(confirmDocument, pm, { documentId: inv.id }, 'test'),
    ).rejects.toBeInstanceOf(Conflict);
    costs = await t.kernel.read(marketCosts, pm, { clientId, countryCode: 'PT' });
    // Store 1: 300 + 40 − 10 + 25 = 355 against 325 quoted → R42. Store 2: 60 + 25 = 85 against 125 → fine, skipped.
    expect(costs.stores.find((s) => s.siteId === s1)).toMatchObject({
      quotedEur: '325.00',
      invoicedEur: '355.00',
      differenceEur: '30.00',
      outcome: 'done',
      aboveQuote: true,
    });
    expect(costs.stores.find((s) => s.siteId === s2)).toMatchObject({
      invoicedEur: '85.00',
      differenceEur: '-40.00',
      outcome: 'skipped',
      aboveQuote: false,
      planGap: 'quoted_not_planned',
    });
    expect(costs.documents).toHaveLength(2);
  });

  it("a person refuses an AI agent's document; it leaves the market's costs, a confirmed one stays", async () => {
    const paper = doc({ reference: 'Q-WRONG', sourceRef: 'Message 0009' });
    const { id } = await t.kernel.execute(proposeDocument, agent, paper, 'test');
    const documents = async () =>
      (await t.kernel.read(marketCosts, pm, { clientId, countryCode: 'PT' })).documents.map((d) => d.id);
    const refuse = (who: typeof pm, documentId?: string) =>
      t.kernel.execute(rejectDocument, who, { documentId, reason: 'Sent twice' }, 'test');
    await expect(refuse(agent, id)).rejects.toBeInstanceOf(Forbidden);
    await refuse(pm, id);
    const left = await documents();
    expect(left).not.toContain(id);
    await expect(refuse(pm, left[0])).rejects.toBeInstanceOf(Conflict);
  });

  it('an invoice settles only a confirmed quote of the same installer; a quote settles nothing', async () => {
    await expect(
      t.kernel.execute(proposeDocument, pm, doc({ reference: 'Q-2', quoteId: randomUUID() }), 'test'),
    ).rejects.toBeInstanceOf(ValidationFailed);
  });

  it('a one-store quote approved on an installer job and its invoice count as documents with one store (D-66)', async () => {
    t.grant(pm, createJob.permission, proposeQuote.permission, recordApproval.permission);
    t.grant(pm, recordSupplierInvoice.permission, setJobStatus.permission);
    const place = { countryCode: 'PT', cityCode: 'LIS', cityName: 'Lisbon', standard: 'S' };
    const s3 = (await t.kernel.execute(createSite, pm, { clientId, ...place, name: 'Store 3' }, 'test')).id;
    const job = await t.kernel.execute(
      createJob,
      pm,
      { siteId: s3, scope: 'partial', sensorCount: 2 },
      'test',
    );
    const quote = (unitPrice: string) =>
      t.kernel.execute(
        proposeQuote,
        pm,
        {
          jobId: job.id,
          partnerId: installer,
          lines: [{ kind: 'unit', description: 'Sensor installation', quantity: 2, unitPrice }],
          currency: 'EUR',
          fxDate: '2026-12-01',
          source: { kind: 'manual' },
        },
        'test',
      );
    const chosen = await quote('90.00');
    await quote('120.00');
    const approval = {
      jobId: job.id,
      quoteId: chosen.id,
      approvalRef: 'OA-0001',
      approvedOn: '2026-12-02',
      singleQuoteReason: 'One installer in the market',
    };
    await t.kernel.execute(recordApproval, pm, approval, 'test');
    await t.kernel.execute(
      setJobStatus,
      pm,
      { jobId: job.id, status: 'scheduled', scheduledOn: '2026-12-05' },
      'test',
    );
    await t.kernel.execute(setJobStatus, pm, { jobId: job.id, status: 'done' }, 'test');
    const inv = { jobId: job.id, partnerId: installer, reference: 'INV-9', invoiceDate: '2026-12-06' };
    await t.kernel.execute(
      recordSupplierInvoice,
      pm,
      { ...inv, amount: '200.00', currency: 'EUR', fxDate: '2026-12-06' },
      'test',
    );
    const costs = await t.kernel.read(marketCosts, pm, { clientId, countryCode: 'PT' });
    // Only the approved quote is a plan; the competing one is not counted.
    expect(costs.stores.find((s) => s.siteId === s3)).toMatchObject({
      quotedEur: '180.00',
      invoicedEur: '200.00',
      differenceEur: '20.00',
      outcome: 'done',
      aboveQuote: true,
    });
    expect(costs.documents.filter((d) => d.fromJob)).toHaveLength(2);
  });
});
