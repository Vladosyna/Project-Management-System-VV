// quotations.settings.read — E15 AC1 (D-40): a client's active quotation settings per country and its active model
// prices, for the director's settings screen and the PM's draft. Replaced rows are not shown; other clients' rows are
// left out. Anonymised data only.
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { aStaffActor, createTestDatabase, runAsOwner, type TestDatabase } from '@ocs/testing';
import { Forbidden, openTestKernel, type TestKernel } from '../../kernel/index.ts';
import { createClient } from '../../org/index.ts';
import { saveConfig } from '../commands/save-config.ts';
import { savePrice } from '../commands/save-price.ts';
import { quotationSettings } from '../queries/quotation-settings.ts';

const director = aStaffActor({ roles: ['director'] });
const other = aStaffActor();
let testDb: TestDatabase;
let t: TestKernel;
let clientA: string;
let clientB: string;
const config = (clientId: string, countryCode: string, hourlyRate: string) => ({
  clientId,
  countryCode,
  currency: 'EUR',
  hourlyRate,
  taxMode: 'reverse_charge',
  seller: { name: 'Vionvision Entity A' },
  buyer: { name: 'Client A' },
  bank: { beneficiary: 'Vionvision Entity A' },
  terms: ['Prices are net.'],
  numberPrefix: 'QA',
});
const run = (cmd: typeof saveConfig | typeof savePrice, input: unknown) =>
  t.kernel.execute(cmd as typeof saveConfig, director, input, 'test');

beforeAll(async () => {
  testDb = await createTestDatabase(inject('postgresUrl'));
  t = await openTestKernel(testDb.url);
  t.grant(
    director,
    createClient.permission,
    saveConfig.permission,
    savePrice.permission,
    quotationSettings.permission,
  );
  ({ id: clientA } = await t.kernel.execute(
    createClient,
    director,
    { shortCode: 'CLIENTA', name: 'Client A' },
    'test',
  ));
  ({ id: clientB } = await t.kernel.execute(
    createClient,
    director,
    { shortCode: 'CLIENTB', name: 'Client B' },
    'test',
  ));
  await run(saveConfig, config(clientA, 'ES', '100.00'));
  await run(saveConfig, config(clientA, 'ES', '120.00')); // replaces the ES row
  await run(saveConfig, config(clientA, 'PL', '90.00'));
  await run(saveConfig, config(clientB, 'ES', '999.00'));
  await run(savePrice, { clientId: clientA, model: 'G6', unitPrice: '300.00', currency: 'EUR' });
  await run(savePrice, { clientId: clientA, model: 'G6', unitPrice: '310.00', currency: 'EUR' });
  await run(savePrice, { clientId: clientA, model: 'G6S', unitPrice: '350.00', currency: 'EUR' });
});

afterAll(async () => {
  await t.close();
  await testDb.drop();
});

describe('quotations.settings.read — E15 AC1', () => {
  it("shows the client's active settings per country and active prices only", async () => {
    const s = await t.kernel.read(quotationSettings, director, { clientId: clientA });
    expect(s.configs.map((c) => [c.countryCode, c.hourlyRate])).toEqual([
      ['ES', '120.00'],
      ['PL', '90.00'],
    ]);
    expect(s.configs[0]).toMatchObject({
      taxMode: 'reverse_charge',
      seller: { name: 'Vionvision Entity A' },
    });
    expect(s.prices.map((p) => [p.model, p.unitPrice, p.currency])).toEqual([
      ['G6', '310.00', 'EUR'],
      ['G6S', '350.00', 'EUR'],
    ]);
  });

  it('a malformed stored seller, buyer, bank or terms is a clear error, not a silent shape drift (NOTE on PR 195)', async () => {
    await runAsOwner(
      testDb.url,
      `UPDATE client_quote_config SET bank = '{"iban": 5}' WHERE client_id = $1 AND archived_at IS NULL`,
      [clientB],
    );
    await expect(t.kernel.read(quotationSettings, director, { clientId: clientB })).rejects.toThrow(
      /stored quotation settings for ES are malformed: bank.iban/,
    );
  });

  it('refuses an actor without the permission', async () => {
    await expect(t.kernel.read(quotationSettings, other, { clientId: clientA })).rejects.toBeInstanceOf(
      Forbidden,
    );
  });
});
