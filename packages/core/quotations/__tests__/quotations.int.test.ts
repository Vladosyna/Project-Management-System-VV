// Client quotations (D-40, E15) — an invented quotation: 6 stores, 30 sensors at net 8765.43
// (10606.17 with 21 % VAT), full installation; standard 2N + 2 per store = 72 h, quoted 70 h with a reason at net
// 543.21/h (657.28 with VAT); DDP with local VAT paid by Vionvision → no VAT on the document; total 364 194.70. A draft only.
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { aStaffActor, createTestDatabase, runAsOwner, type TestDatabase } from '@ocs/testing';
import {
  Conflict,
  Forbidden,
  NotFound,
  openTestKernel,
  RuleViolation,
  ValidationFailed,
  type TestKernel,
} from '../../kernel/index.ts';
import { createClient, createSite } from '../../org/index.ts';
import { archiveQuotation } from '../commands/archive-quotation.ts';
import { draftQuotation } from '../commands/draft-quotation.ts';
import { markSent } from '../commands/mark-sent.ts';
import { saveConfig } from '../commands/save-config.ts';
import { savePrice } from '../commands/save-price.ts';
import { saveProposal } from '../commands/save-proposal.ts';
import { quotationDocument } from '../queries/quotation-document.ts';
import { quotationList } from '../queries/quotation-list.ts';
import { storeAmounts } from '../queries/store-amounts.ts';
import { saveSitePricing } from '../commands/save-site-pricing.ts';

const director = aStaffActor({ roles: ['director'] });
const pm = aStaffActor({ roles: ['pm'] });
const agent = { ...pm, via: 'mcp:test-agent' };
let testDb: TestDatabase;
let t: TestKernel;
let clientId: string;
const stores: { siteId: string; scope: 'full'; devices: { model: string; count: number }[] }[] = [];
const draft = (more: Record<string, unknown> = {}) =>
  t.kernel.execute(
    draftQuotation,
    pm,
    {
      clientId,
      countryCode: 'ES',
      title: 'Rollout batch 1',
      issueDate: '2026-10-26',
      model: 'Sensor model A',
      stores,
      ...more,
    },
    'test',
  );

beforeAll(async () => {
  testDb = await createTestDatabase(inject('postgresUrl'));
  t = await openTestKernel(testDb.url);
  t.grant(
    director,
    createClient.permission,
    createSite.permission,
    saveConfig.permission,
    savePrice.permission,
  );
  t.grant(
    pm,
    draftQuotation.permission,
    markSent.permission,
    archiveQuotation.permission,
    storeAmounts.permission,
    quotationList.permission,
    quotationDocument.permission,
    saveProposal.permission,
    saveSitePricing.permission,
  );
  ({ id: clientId } = await t.kernel.execute(
    createClient,
    director,
    { shortCode: 'CLIENTA', name: 'Client A' },
    'test',
  ));
  for (const [n, sensors] of [5, 6, 6, 5, 4, 4].entries()) {
    const place = {
      clientId,
      countryCode: 'ES',
      cityCode: 'MAD',
      cityName: 'Madrid',
      name: `Store ${String(n)}`,
      standard: 'S',
    };
    const { id } = await t.kernel.execute(createSite, director, place, 'test');
    stores.push({ siteId: id, scope: 'full', devices: [{ model: 'G6', count: sensors }] });
  }
  await t.kernel.execute(
    saveConfig,
    director,
    {
      clientId,
      countryCode: 'ES',
      currency: 'EUR',
      hourlyRate: '543.21',
      taxMode: 'ddp_local_vat',
      vatRate: '21',
      seller: { name: 'Vionvision Entity A' },
      buyer: { name: 'Client A' },
      bank: { beneficiary: 'Vionvision Entity A' },
      terms: ['All devices carry a 3-year warranty.'],
      numberPrefix: 'QA',
    },
    'test',
  );
  await t.kernel.execute(
    savePrice,
    director,
    { clientId, model: 'G6', unitPrice: '8765.43', currency: 'EUR' },
    'test',
  );
});

afterAll(async () => {
  await t.close();
  await testDb.drop();
});

describe('client quotations (D-40)', () => {
  it('an override of the time standard needs a reason', async () => {
    await expect(draft({ quotedHours: 70 })).rejects.toBeInstanceOf(RuleViolation);
  });

  it('calculates the quotation to the cent', async () => {
    const q = await draft({ quotedHours: 70, hoursReason: 'Agreed with the client' });
    expect(q).toMatchObject({
      number: 'QA2026102601',
      standardHours: 72,
      quotedHours: 70,
      subtotal: '364194.70',
      total: '364194.70',
      taxMode: 'ddp_local_vat',
    });
    expect(q.lines.map((l) => [l.kind, l.unitPrice, l.units, l.subtotal])).toEqual([
      ['device', '10606.17', 30, '318185.10'],
      ['installation', '657.28', 70, '46009.60'],
    ]);
  });

  it('no settings for the country → refused', async () => {
    await expect(draft({ countryCode: 'PT' })).rejects.toBeInstanceOf(NotFound);
  });

  it('several models: one line per model; CBox priced but not in the hours (D-42)', async () => {
    await t.kernel.execute(
      savePrice,
      director,
      { clientId, model: 'CBox', unitPrice: '500', currency: 'EUR' },
      'test',
    );
    const [first] = stores;
    const q = await draft({
      stores: [
        {
          ...first,
          devices: [
            { model: 'G6', count: 4 },
            { model: 'CBox', count: 1 },
          ],
        },
      ],
    });
    expect(q.standardHours).toBe(10);
    expect(q.lines.map((l) => [l.label, l.unitPrice, l.units])).toEqual([
      ['G6', '10606.17', 4],
      ['CBox', '605.00', 1],
      ['Full on-site installation support and cabling 10 hours', '657.28', 10],
    ]);
  });

  it("a store's devices default to its active proposal (D-43)", async () => {
    const [first, second] = stores;
    const row = (version: number, items: unknown, archived: boolean) =>
      runAsOwner(
        testDb.url,
        `INSERT INTO site_proposal (id, client_id, site_id, version, items, proposal_ref, created_by, archived_at)
         VALUES (gen_random_uuid(), $1, $2, $3, $4, 'Proposal 1', gen_random_uuid(), ${archived ? 'now()' : 'NULL'})`,
        [clientId, first?.siteId, version, JSON.stringify(items)],
      );
    await row(1, [{ model: 'G6', count: 9 }], true);
    await row(
      2,
      [
        { model: 'G6', count: 3 },
        { model: 'CBox', count: 1 },
      ],
      false,
    );
    const q = await draft({ stores: [{ siteId: first?.siteId, scope: 'partial' }] });
    expect([q.standardHours, q.lines[0]?.units]).toEqual([5, 3]);
    await expect(draft({ stores: [{ siteId: second?.siteId, scope: 'partial' }] })).rejects.toThrow(
      RuleViolation,
    );
  });

  it('a D-60 plan quotes its sensors and edge devices by model; accessories are not quoted', async () => {
    const [, second] = stores;
    await runAsOwner(
      testDb.url,
      `INSERT INTO site_proposal (id, client_id, site_id, version, items, proposal_ref, created_by)
       VALUES (gen_random_uuid(), $1, $2, 1, $3, 'Proposal 2', gen_random_uuid())`,
      [
        clientId,
        second?.siteId,
        JSON.stringify([
          { code: 'G6-W', count: 2 },
          { code: 'G6-B', count: 1 },
          { code: 'CBOX', count: 1 },
          { code: 'MOUNT-POLE', count: 3 },
        ]),
      ],
    );
    const q = await draft({ stores: [{ siteId: second?.siteId, scope: 'partial' }] });
    expect(q.standardHours).toBe(5);
    expect(q.lines.filter((l) => l.kind !== 'installation').map((l) => l.units)).toEqual([3, 1]);
  });

  it('a person marks it sent, once; an AI agent may not (E15 AC4)', async () => {
    const { id } = await draft();
    await expect(t.kernel.execute(markSent, agent, { quotationId: id }, 'test')).rejects.toBeInstanceOf(
      Forbidden,
    );
    await t.kernel.execute(markSent, pm, { quotationId: id }, 'test');
    await expect(t.kernel.execute(markSent, pm, { quotationId: id }, 'test')).rejects.toBeInstanceOf(
      Conflict,
    );
    const listed = (await t.kernel.read(quotationList, pm, { clientId })).find((q) => q.id === id);
    expect(listed).toMatchObject({ status: 'sent', sentBy: pm.id, countryCode: 'ES' });
    expect(listed?.stores).toHaveLength(6);
  });

  it('a wrong draft is archived with a reason, its number stays used; a sent one is not archived', async () => {
    const { id, number } = await draft({ issueDate: '2026-11-02' });
    const archive = (quotationId: string, reason = 'Wrong stores') =>
      t.kernel.execute(archiveQuotation, pm, { quotationId, reason }, 'test');
    await expect(archive(id, ' ')).rejects.toBeInstanceOf(ValidationFailed);
    expect(await archive(id)).toEqual({ id, number });
    expect((await t.kernel.read(quotationList, pm, { clientId })).map((q) => q.id)).not.toContain(id);
    await expect(t.kernel.read(quotationDocument, pm, { quotationId: id })).rejects.toBeInstanceOf(NotFound);
    await expect(t.kernel.execute(markSent, pm, { quotationId: id }, 'test')).rejects.toBeInstanceOf(
      NotFound,
    );
    await expect(archive(id)).rejects.toBeInstanceOf(NotFound);
    const next = await draft({ issueDate: '2026-11-02' });
    expect([number, next.number]).toEqual(['QA2026110201', 'QA2026110202']);
    await t.kernel.execute(markSent, pm, { quotationId: next.id }, 'test');
    await expect(archive(next.id)).rejects.toBeInstanceOf(Conflict);
  });

  it('the document keeps the settings it was drafted with after they are replaced (E15 AC3)', async () => {
    const { id, number } = await draft();
    const before = await t.kernel.read(quotationDocument, pm, { quotationId: id });
    expect(before).toMatchObject({ number, taxMode: 'ddp_local_vat', internal: { standardHours: 72 } });
    await runAsOwner(testDb.url, 'UPDATE client_quote_config SET archived_at = now() WHERE client_id = $1', [
      clientId,
    ]);
    const after = await t.kernel.read(quotationDocument, pm, { quotationId: id });
    await runAsOwner(testDb.url, 'UPDATE client_quote_config SET archived_at = NULL WHERE client_id = $1', [
      clientId,
    ]);
    expect(after).toEqual(before);
    await expect(
      t.kernel.read(quotationDocument, aStaffActor({ roles: ['rnd'] }), { quotationId: id }),
    ).rejects.toBeInstanceOf(Forbidden);
  });

  it('a store amount by the price list and the time standard, next to the sent quotation (D-62)', async () => {
    const siteId = stores[0]?.siteId ?? '';
    await t.kernel.execute(
      saveProposal,
      pm,
      { siteId, items: [{ code: 'G6-W', count: 5 }], proposalRef: 'Proposal 0001' },
      'test',
    );
    const [row] = await t.kernel.read(storeAmounts, pm, { siteIds: [siteId] });
    // 5 × 10606.17 + (2 × 5 + 2) h × 657.28 = 53030.85 + 7887.36 (full; DDP, VAT in the prices).
    expect(row?.calculated).toMatchObject({ amount: '60918.21', currency: 'EUR', sensors: 5, scope: 'full' });
    expect(row?.quotations.length).toBeGreaterThan(0);
    const [hw] = await t.kernel.read(storeAmounts, pm, { siteIds: [siteId], part: 'hardware' });
    expect(hw?.calculated?.amount).toBe('53030.85');
  });

  it('a confirmed quotation recorded from outside OCS counts for each store it covers; a proposal does not (D-68)', async () => {
    const [first, second] = [stores[0]?.siteId ?? '', stores[1]?.siteId ?? ''];
    const record = async (reference: string, confirmed: boolean) => {
      const id = randomUUID();
      await runAsOwner(
        testDb.url,
        `INSERT INTO commercial_record (id, client_id, site_id, kind, reference, status, record_date, amount, currency,
           eur_amount, fx_rate, fx_date, fx_source, proposed_by, proposed_via, confirmed_by, confirmed_at)
         SELECT $1, client_id, id, 'client_quote', $3, 'issued', '2026-12-01', 700, 'EUR', 700, 1, '2026-12-01', 'manual',
           $4, 'web', CASE WHEN $5 THEN $4::uuid END, CASE WHEN $5 THEN now() END FROM site WHERE id = $2`,
        [id, first, reference, pm.id, confirmed],
      );
      await runAsOwner(
        testDb.url,
        `INSERT INTO commercial_record_site_link (record_id, client_id, site_id, created_by)
         SELECT $1, client_id, id, $3 FROM site WHERE id = $2`,
        [id, second, pm.id],
      );
    };
    await record('Q-OUT-1', true);
    await record('Q-OUT-2', false);
    const rows = await t.kernel.read(storeAmounts, pm, { siteIds: [first, second] });
    for (const r of rows) {
      const outside = r.quotations.filter((q) => q.number.startsWith('Q-OUT'));
      expect(outside).toEqual([
        { number: 'Q-OUT-1', part: 'all', currency: 'EUR', total: '700.00', wider: false },
      ]);
    }
    // D-78: asked for one of its two stores, the quotation says it also covers another.
    const [alone] = await t.kernel.read(storeAmounts, pm, { siteIds: [second] });
    expect(alone?.quotations.find((q) => q.number === 'Q-OUT-1')?.wider).toBe(true);
  });

  it("a store's own pricing as installed replaces the standard hours and rate (D-63)", async () => {
    const siteId = stores[0]?.siteId ?? '';
    const actual = {
      siteId,
      basis: 'actual',
      hours: 10,
      hourlyRate: '150.00',
      reason: 'Installer report',
    } as const;
    t.grant(agent, saveSitePricing.permission);
    await expect(t.kernel.execute(saveSitePricing, agent, actual, 'test')).rejects.toThrow('source');
    await t.kernel.execute(saveSitePricing, pm, actual, 'test');
    const [row] = await t.kernel.read(storeAmounts, pm, { siteIds: [siteId], part: 'installation' });
    // 10 h × 181.50 (150 + 21 % VAT under DDP).
    expect(row?.calculated).toMatchObject({
      amount: '1815.00',
      basis: 'actual',
      pricingReason: 'Installer report',
    });
  });

  it("a draft takes each store's own planned pricing, one installation line per rate (D-63)", async () => {
    const [, , third, fourth] = stores;
    const own = (siteId: string | undefined, more: Record<string, unknown>) =>
      t.kernel.execute(
        saveSitePricing,
        pm,
        { siteId, basis: 'planned', reason: 'Night work', ...more },
        'test',
      );
    const two = [third, fourth].map((s) => ({ siteId: s?.siteId, scope: 'full' }));
    const given = { stores: [{ ...two[0], devices: [{ model: 'G6', count: 6 }] }, fourth] };
    // Planned hours and devices of one store; the other by the time standard: 5 sensors → 12 h.
    await own(third?.siteId, {
      hours: 20,
      devices: [
        { model: 'G6', count: 7 },
        { model: 'CBox', count: 0 },
      ],
    });
    const q = await draft({ stores: [two[0], fourth] });
    expect(q).toMatchObject({ standardHours: 28, quotedHours: 32 });
    expect(q.lines.map((l) => [l.kind, l.units])).toEqual([
      ['device', 12],
      ['installation', 32],
    ]);
    const doc = await t.kernel.read(quotationDocument, pm, { quotationId: q.id });
    expect(doc.internal.hoursReason).toBe('CLIENTA-ES-MAD-003: Night work');
    // Devices given by hand go before the planned ones.
    expect((await draft(given)).lines[0]?.units).toBe(11);
    await expect(draft({ stores: [two[0], fourth], quotedHours: 30 })).rejects.toThrow('planned hours (32)');

    // An own rate (100 + 21 % VAT) makes a second line; hours for the whole batch are then refused.
    await own(third?.siteId, { hours: 20, hourlyRate: '100', devices: [{ model: 'G6', count: 7 }] });
    const split = await draft({ stores: [two[0], fourth] });
    expect(split.lines.slice(1).map((l) => [l.unitPrice, l.units, l.subtotal])).toEqual([
      ['121.00', 20, '2420.00'],
      ['657.28', 12, '7887.36'],
    ]);
    await expect(draft({ stores: [two[0], fourth], quotedHours: 30, hoursReason: 'Agreed' })).rejects.toThrow(
      'different hourly rates',
    );

    // As installed is for billing: the draft goes back to the plan, which this store does not have.
    await own(third?.siteId, { basis: 'actual', hours: 20 });
    await expect(draft({ stores: [two[0], fourth] })).rejects.toThrow('has no proposal');
  });
});
