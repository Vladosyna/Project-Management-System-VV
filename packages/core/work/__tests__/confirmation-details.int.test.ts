// Audit of 25 Dec: a record to confirm shows its document, amount and every store it covers, so nobody confirms money
// unseen. Invented figures and names only.
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { aStaffActor, runAsOwner } from '@ocs/testing';
import { confirmRecord, linkSites, proposeRecord } from '../../commercial/index.ts';
import {
  confirmDocument,
  confirmQuote,
  confirmSupplierInvoice,
  createJob,
  proposeDocument,
  proposeQuote,
  recordSupplierInvoice,
} from '../../installers/index.ts';
import { createSite } from '../../org/index.ts';
import { proposeShipment } from '../../shipments/index.ts';
import { openConfirmations, type Confirmation } from '../queries/confirmations.ts';
import { openWorkWorld, type WorkWorld } from './fixture.ts';

const pm = aStaffActor({ roles: ['pm'] });
const agent = { ...pm, via: 'mcp:test-agent' };
const partnerId = randomUUID();
let w: WorkWorld;
let second: string;

beforeAll(async () => {
  w = await openWorkWorld();
  w.t.grant(pm, createSite.permission, openConfirmations.permission, proposeRecord.permission);
  w.t.grant(pm, linkSites.permission, confirmRecord.permission, createJob.permission);
  w.t.grant(pm, proposeQuote.permission, recordSupplierInvoice.permission, proposeDocument.permission);
  w.t.grant(pm, confirmQuote.permission, confirmSupplierInvoice.permission, confirmDocument.permission);
  w.t.grant(pm, proposeShipment.permission);
  const place = { countryCode: 'ES', cityCode: 'MAD', cityName: 'Madrid', name: 'Site 002', standard: 'S' };
  ({ id: second } = await w.t.kernel.execute(createSite, pm, { clientId: w.clientId, ...place }, 'test'));
  await runAsOwner(
    w.testDb.url,
    `INSERT INTO partner (id, real_name, country_code) VALUES ($1, 'Partner X', 'ES')`,
    [partnerId],
  );
});
afterAll(async () => {
  await w.close();
});

const waiting = async (kind: string): Promise<Confirmation | undefined> =>
  (await w.t.kernel.read(openConfirmations, pm, {})).find((r) => r.kind === kind);

it('a client PO with its amount, currency and both of its stores', async () => {
  const record = {
    ...{ siteId: w.siteId, kind: 'client_po', reference: 'PO-1', recordDate: '2026-11-20' },
    money: { amount: '500.00', currency: 'EUR', fxDate: '2026-11-20' },
    sourceRef: 'Message 0001',
  };
  const { id } = await w.t.kernel.execute(proposeRecord, agent, record, 'test');
  await w.t.kernel.execute(linkSites, pm, { recordId: id, siteIds: [second] }, 'test');
  const row = await waiting('commercial');
  expect(row).toMatchObject({
    ...{ siteId: w.siteId, sourceRef: 'Message 0001' },
    details: {
      ...{ what: 'client_po', reference: 'PO-1', on: '2026-11-20', who: null },
      money: { amount: '500.00', currency: 'EUR', eur: '500.00' },
    },
  });
  expect([...(row?.details?.siteIds ?? [])].sort()).toEqual([w.siteId, second].sort());
});

it('an installer quote and invoice with the installer, the amount and the store of the job', async () => {
  const job = { siteId: w.siteId, scope: 'partial', sensorCount: 4 };
  const { id: jobId } = await w.t.kernel.execute(createJob, pm, job, 'test');
  const money = { currency: 'EUR', fxDate: '2026-11-27' };
  const lines = [{ kind: 'unit', description: 'Sensor', quantity: 4, unitPrice: '30.00' }];
  const quote = { jobId, partnerId, ...money, lines, source: { kind: 'mail', ref: 'Message 0002' } };
  await w.t.kernel.execute(proposeQuote, agent, quote, 'test');
  const invoice = {
    ...{ jobId, partnerId, ...money, amount: '120.00', reference: 'INV-1' },
    ...{ invoiceDate: '2026-11-27', sourceRef: 'Message 0002' },
  };
  await w.t.kernel.execute(recordSupplierInvoice, agent, invoice, 'test');
  const shown = { who: 'Partner X', money: { amount: '120.00', currency: 'EUR', eur: '120.00' } };
  for (const kind of ['installerQuote', 'supplierInvoice'])
    expect(await waiting(kind)).toMatchObject({
      siteId: w.siteId,
      details: { ...shown, siteIds: [w.siteId] },
    });
});

it('an installer document of a market with its country and stores; a shipment with its declared value', async () => {
  const document = {
    ...{ clientId: w.clientId, countryCode: 'ES', partnerId, kind: 'quote', reference: 'Q-1' },
    ...{ documentDate: '2026-12-01', currency: 'EUR', fxDate: '2026-12-01', sourceRef: 'Message 0003' },
    sites: [{ siteId: w.siteId }, { siteId: second }],
    lines: [{ siteId: null, kind: 'travel', description: 'Trip', quantity: 1, unitPrice: '50.00' }],
  };
  await w.t.kernel.execute(proposeDocument, agent, document, 'test');
  const row = await waiting('installerDocument');
  expect(row?.details).toMatchObject({ what: 'quote', countryCode: 'ES', money: { amount: '50.00' } });
  expect(row?.details?.siteIds).toHaveLength(2);

  const shipment = {
    ...{ carrier: 'DHL', awb: 'AWB-1', countryCode: 'ES', consignee: 'Reception' },
    ...{ items: [{ siteId: w.siteId }, { siteId: w.siteId }], sourceRef: 'Message 0004' },
  };
  await w.t.kernel.execute(proposeShipment, agent, shipment, 'test');
  expect((await waiting('shipment'))?.details).toMatchObject({
    ...{ reference: 'AWB-1', who: 'DHL', money: null, siteIds: [w.siteId] },
  });
});
