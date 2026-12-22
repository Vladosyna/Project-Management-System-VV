// installers.terms — I1 (D-58): terms per installer, replaced and never edited; the open balance counts confirmed
// invoices without a payment request. Invented figures.
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, expect, inject, it } from 'vitest';
import {
  aStaffActor,
  createFakeClock,
  createTestDatabase,
  runAsOwner,
  type TestDatabase,
} from '@ocs/testing';
import { Forbidden, NotFound, openTestKernel, type TestKernel } from '../../kernel/index.ts';
import { createClient, createPartner } from '../../org/index.ts';
import { recordTerms } from '../commands/record-terms.ts';
import { terms } from '../queries/terms.ts';

const finance = aStaffActor({ roles: ['finance'] });
const clock = createFakeClock(new Date('2026-12-22T09:00:00Z'));
let testDb: TestDatabase;
let t: TestKernel;
let partnerId: string;
let clientId: string;

beforeAll(async () => {
  testDb = await createTestDatabase(inject('postgresUrl'));
  t = await openTestKernel(testDb.url, { clock: clock.now });
  t.grant(finance, createClient.permission, createPartner.permission);
  t.grant(finance, recordTerms.permission, terms.permission);
  const client = { shortCode: 'CLIENTA', name: 'Client A' };
  ({ id: clientId } = await t.kernel.execute(createClient, finance, client, 'test'));
  const partner = { realName: 'Installer One', countryCode: 'GB' };
  ({ id: partnerId } = await t.kernel.execute(createPartner, finance, partner, 'test'));
});
afterAll(async () => {
  await t.close();
  await testDb.drop();
});

const record = (over: object = {}) => {
  const agreed = { currency: 'EUR', creditLimit: 500, paymentDays: 14, validFrom: '2026-12-01' };
  const input = { partnerId, ...agreed, sourceRef: 'Frame contract', ...over };
  return t.kernel.execute(recordTerms, finance, input, 'test');
};
const invoice = (reference: string, amount: number, status: string, confirmed = true) =>
  runAsOwner(
    testDb.url,
    `INSERT INTO installer_document (id, client_id, country_code, partner_id, kind, reference, document_date, amount,
       currency, eur_amount, fx_rate, fx_date, fx_source, status, payment_ref, proposed_by, proposed_via,
       confirmed_by, confirmed_at)
     VALUES ($1, $2, 'GB', $3, 'invoice', $4, '2026-12-05', $5, 'EUR', $5, 1, '2026-12-05', 'manual', $6,
       CASE WHEN $6 = 'payment_requested' THEN 'OA-1' END, $7, 'web', CASE WHEN $8 THEN $7::uuid END,
       CASE WHEN $8 THEN now() END)`,
    [randomUUID(), clientId, partnerId, reference, amount, status, finance.id, confirmed],
  );
const read = async () => (await t.kernel.read(terms, finance, {}))[0];

it('sets confirmed invoices without a payment request against the limit and the payment days', async () => {
  expect(await read()).toEqual({ partnerId, partner: 'Installer One', terms: null, open: null });
  await record();
  await invoice('INV-1', 400, 'received');
  await invoice('INV-2', 300, 'payment_requested');
  await invoice('INV-3', 300, 'received', false);
  // 5 December + 14 days = 19 December: past it on the 22nd.
  expect((await read())?.open).toEqual({
    amount: '400.00',
    invoices: 1,
    overLimit: false,
    otherCurrency: [],
    overdue: ['INV-1'],
  });
});

it('new terms replace the ones before, which stay in the database', async () => {
  await record({ creditLimit: 300, paymentDays: 60 });
  expect(await read()).toMatchObject({
    terms: { creditLimit: '300.00', paymentDays: 60, advancePercent: null },
    open: { overLimit: true, overdue: [] },
  });
});

it('refuses an unknown installer, terms without a source and a role without the permission', async () => {
  await expect(record({ partnerId: randomUUID() })).rejects.toBeInstanceOf(NotFound);
  await expect(record({ sourceRef: '' })).rejects.toMatchObject({ code: 'validation_failed' });
  const sales = aStaffActor({ roles: ['sales'] });
  await expect(t.kernel.read(terms, sales, {})).rejects.toBeInstanceOf(Forbidden);
});
