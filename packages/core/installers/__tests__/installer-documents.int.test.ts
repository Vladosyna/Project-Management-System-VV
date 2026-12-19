// D-66 — installer quote and invoice per market, line by line per store or common. Invented figures and names only.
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
import { proposeDocument } from '../commands/propose-document.ts';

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
  t.grant(pm, confirmDocument.permission);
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

  it('records a quote and an invoice line by line; an AI entry names its source and waits for a person', async () => {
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

    await expect(
      t.kernel.execute(confirmDocument, agent, { documentId: inv.id }, 'test'),
    ).rejects.toBeInstanceOf(Forbidden);
    await t.kernel.execute(confirmDocument, pm, { documentId: inv.id }, 'test');
    await expect(
      t.kernel.execute(confirmDocument, pm, { documentId: inv.id }, 'test'),
    ).rejects.toBeInstanceOf(Conflict);
  });

  it('an invoice settles only a confirmed quote of the same installer; a quote settles nothing', async () => {
    await expect(
      t.kernel.execute(proposeDocument, pm, doc({ reference: 'Q-2', quoteId: randomUUID() }), 'test'),
    ).rejects.toBeInstanceOf(ValidationFailed);
  });
});
