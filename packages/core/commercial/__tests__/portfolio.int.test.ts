// commercial.portfolio.read — one row per site; only confirmed records count; proposals are counted apart.
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { aStaffActor, createTestDatabase, type TestDatabase } from '@ocs/testing';
import { Forbidden, openTestKernel, type TestKernel } from '../../kernel/index.ts';
import { createClient, createSite, setComplianceScope } from '../../org/index.ts';
import { proposeCountry } from '../commands/propose-country.ts';
import { proposeRecord } from '../commands/propose-record.ts';
import { linkSites } from '../commands/link-sites.ts';
import { portfolio } from '../queries/portfolio.ts';
import { draftQuotation, markSent, saveConfig, savePrice } from '../../quotations/index.ts';

const pm = aStaffActor({ roles: ['pm'] });
const agent = { ...pm, via: 'mcp:test-agent' };
const rnd = aStaffActor({ roles: ['rnd'] });
let testDb: TestDatabase;
let t: TestKernel;
let siteA: string;
let siteB: string;
let po1: string;
let clientA: string;

beforeAll(async () => {
  testDb = await createTestDatabase(inject('postgresUrl'));
  t = await openTestKernel(testDb.url);
  t.grant(pm, createClient.permission, createSite.permission, proposeRecord.permission, portfolio.permission);
  t.grant(pm, setComplianceScope.permission, proposeCountry.permission, linkSites.permission);
  const a = await t.kernel.execute(createClient, pm, { shortCode: 'CLIENTA', name: 'Client A' }, 'test');
  clientA = a.id;
  const place = { countryCode: 'GB', cityCode: 'LON', cityName: 'London', name: 'Mall A', standard: 'S' };
  ({ id: siteA } = await t.kernel.execute(createSite, pm, { clientId: a.id, ...place }, 'test'));
  ({ id: siteB } = await t.kernel.execute(
    createSite,
    pm,
    { clientId: a.id, ...place, name: 'Mall B' },
    'test',
  ));
  const gbp = (amount: string) => ({
    amount,
    currency: 'GBP',
    fxRate: '1.16',
    fxDate: '2026-11-20',
    fxSource: 'manual',
  });
  const add = (input: Record<string, unknown>, actor = pm) =>
    t.kernel.execute(
      proposeRecord,
      actor,
      { siteId: siteA, recordDate: '2026-11-20', sourceRef: 'Message 0001', ...input },
      'test',
    );
  ({ id: po1 } = await add({ kind: 'client_po', reference: 'PO-1', money: gbp('1000.00') }));
  await add({ kind: 'client_po', reference: 'PO-2', money: { amount: '100.00', currency: 'EUR' } });
  await add({ kind: 'client_invoice', reference: 'INV-1', status: 'paid', money: gbp('500.00') });
  await add({ kind: 'dpia', status: 'approved' });
  await add({ kind: 'client_po', reference: 'PO-AI', money: gbp('9999.00') }, agent);
});

afterAll(async () => {
  await t.close();
  await testDb.drop();
});

describe('commercial.portfolio.read', () => {
  it('sums confirmed records in EUR per site; AI proposals are counted, not summed', async () => {
    const rows = await t.kernel.read(portfolio, pm, {});
    expect(rows.filter((r) => r.siteId === siteA)).toHaveLength(1);
    expect(rows.find((r) => r.siteId === siteA)).toMatchObject({
      poCount: 2,
      poEur: '1260.00',
      invoicedEur: '580.00',
      paidEur: '580.00',
      dpia: 'approved',
      priceEur: null,
      proposals: 1,
    });
    expect(rows.find((r) => r.siteId !== siteA)).toMatchObject({ poCount: 0, poEur: '0.00', proposals: 0 });
  });

  it('a store without its own DPIA shows its country DPIA, whatever the scope (D-62)', async () => {
    const b = await t.kernel.execute(createClient, pm, { shortCode: 'CLIENTB', name: 'Client B' }, 'test');
    const place = { countryCode: 'ES', cityCode: 'MAD', cityName: 'Madrid', standard: 'S' };
    const { id: siteB } = await t.kernel.execute(
      createSite,
      pm,
      { clientId: b.id, ...place, name: 'Mall C' },
      'test',
    );
    const country = {
      clientId: b.id,
      countryCode: 'ES',
      status: 'approved',
      recordDate: '2026-11-20',
    } as const;
    await t.kernel.execute(proposeCountry, pm, { ...country, kind: 'dpia' }, 'test');
    const dpiaOf = async () => (await t.kernel.read(portfolio, pm, {})).find((r) => r.siteId === siteB)?.dpia;
    // D-62: the country record covers the store whatever the scope setting.
    expect(await dpiaOf()).toBe('approved');
    await t.kernel.execute(setComplianceScope, pm, { clientId: b.id, scope: 'country' }, 'test');
    expect(await dpiaOf()).toBe('approved');
    // Vlad, 9 Dec: LPA is shown too; it only exists as a country record.
    const lpaOf = async () => (await t.kernel.read(portfolio, pm, {})).find((r) => r.siteId === siteB)?.lpa;
    expect(await lpaOf()).toBeNull();
    await t.kernel.execute(proposeCountry, pm, { ...country, kind: 'lpa', status: 'pending' }, 'test');
    expect(await lpaOf()).toBe('pending');
  });

  it('a PO is split by our quotation per store; a store without one is reported; a different total too (D-44 (3))', async () => {
    await t.kernel.execute(linkSites, pm, { recordId: po1, siteIds: [siteB] }, 'test');
    let rows = await t.kernel.read(portfolio, pm, {});
    // No quotations yet: both stores are reported, PO-1 stays whole on A (with PO-2: 1260.00 EUR).
    expect(rows.find((r) => r.siteId === siteA)).toMatchObject({
      poCount: 2,
      poEur: '1260.00',
      poNoQuote: true,
    });
    expect(rows.find((r) => r.siteId === siteB)).toMatchObject({
      poCount: 1,
      poEur: '0.00',
      poNoQuote: true,
    });

    // Invented figures: GBP settings and price, a sent quotation for A only.
    t.grant(pm, saveConfig.permission, savePrice.permission, draftQuotation.permission, markSent.permission);
    await t.kernel.execute(
      saveConfig,
      pm,
      {
        clientId: clientA,
        countryCode: 'GB',
        currency: 'GBP',
        hourlyRate: '10.00',
        taxMode: 'reverse_charge',
        seller: { name: 'Vionvision Entity A' },
        buyer: { name: 'Client A' },
        bank: { beneficiary: 'Vionvision Entity A' },
        terms: ['Example terms.'],
        numberPrefix: 'QA',
      },
      'test',
    );
    await t.kernel.execute(
      savePrice,
      pm,
      { clientId: clientA, model: 'G6', unitPrice: '100.00', currency: 'GBP' },
      'test',
    );
    const quote = async (siteId: string, count: number) => {
      const { id } = await t.kernel.execute(
        draftQuotation,
        pm,
        {
          clientId: clientA,
          countryCode: 'GB',
          title: 'Example batch',
          issueDate: '2026-11-10',
          model: 'Sensor model A',
          stores: [{ siteId, scope: 'full', devices: [{ model: 'G6', count }] }],
        },
        'test',
      );
      await t.kernel.execute(markSent, pm, { quotationId: id }, 'test');
    };
    await quote(siteA, 3);
    rows = await t.kernel.read(portfolio, pm, {});
    // B has no quotation: reported, no share; A carries the whole PO-1. A's quotation is not 1000.00 GBP: reported.
    const a = rows.find((r) => r.siteId === siteA);
    // A stays reported for PO-2: it is in EUR, and A has no quotation in EUR.
    expect(a).toMatchObject({ poEur: '1260.00', poNoQuote: true });
    expect(a?.poMismatch).toEqual([expect.objectContaining({ po: '1000.00', currency: 'GBP' })]);
    expect(rows.find((r) => r.siteId === siteB)).toMatchObject({ poEur: '0.00', poNoQuote: true });

    await quote(siteB, 1);
    rows = await t.kernel.read(portfolio, pm, {});
    const [ra, rb] = [siteA, siteB].map((id) => rows.find((r) => r.siteId === id));
    // Split by the two quotations: A more than B, together PO-1 + PO-2 = 1260.00 EUR, nothing reported missing.
    expect(rb).toMatchObject({ poNoQuote: false });
    expect(Number(rb?.poEur)).toBeGreaterThan(0);
    expect(Number(ra?.poEur) - 100).toBeGreaterThan(Number(rb?.poEur));
    expect(Math.round((Number(ra?.poEur) + Number(rb?.poEur)) * 100)).toBe(126000);
  });

  it('only roles that work with the money may read it', async () => {
    await expect(t.kernel.read(portfolio, rnd, {})).rejects.toBeInstanceOf(Forbidden);
  });
});
