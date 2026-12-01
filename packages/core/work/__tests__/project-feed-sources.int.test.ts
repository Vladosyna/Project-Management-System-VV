// work.feed.list — Vlad 1 Dec: the project feed also shows cases, shipments, device movements, devices linked to the
// platform and installer invoices. All internal: a client sees none of them here (cases reach a client only when a
// person publishes, D-53). Anonymised data only.
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { aClientActor, aStaffActor, runAsOwner } from '@ocs/testing';
import { projectFeed } from '../queries/project-feed.ts';
import { openWorkWorld, type WorkWorld } from './fixture.ts';

const pm = aStaffActor({ roles: ['pm'] });
let w: WorkWorld;
const sql = (q: string, p: unknown[]) => runAsOwner(w.testDb.url, q, p);

beforeAll(async () => {
  w = await openWorkWorld();
  w.t.grant(pm, projectFeed.permission);
  await w.account(pm);
  const caseId = randomUUID();
  await sql(
    `INSERT INTO support_case (id, client_id, site_id, type, priority, owner_id, title, source_kind, created_by,
       created_at, status, closed_at, root_cause, category, fix_type)
     VALUES ($1, $2, $3, 'data', 'P1', $4, 'Counting drops at entrance', 'manual', $4,
       '2026-11-20T09:00:00Z', 'closed', '2026-11-25T09:00:00Z', 'Door sensor angle', 'installation', 'on_site')`,
    [caseId, w.clientId, w.siteId, pm.id],
  );
  const shipmentId = randomUUID();
  await sql(
    `INSERT INTO shipment (id, client_id, country_code, carrier, awb, consignee, status, delivered_on, status_at,
       created_at, proposed_by, proposed_via)
     VALUES ($1, $2, 'ES', 'DHL', 'AWB0001', 'Store manager', 'delivered', '2026-11-22', '2026-11-22T10:00:00Z',
       '2026-11-21T09:00:00Z', $3, 'web')`,
    [shipmentId, w.clientId, pm.id],
  );
  await sql(
    `INSERT INTO shipment_item (id, client_id, shipment_id, site_id, sn) VALUES ($1, $2, $3, $4, 'SN-1'),
       ($5, $2, $3, $4, 'SN-2')`,
    [randomUUID(), w.clientId, shipmentId, w.siteId, randomUUID()],
  );
  await sql(
    `INSERT INTO device_movement (id, sn, scanned_code, purpose, client_id, site_id, recorded_by, recorded_via,
       recorded_at)
     VALUES ($1, 'SN-1', 'VV-0001', 'installation', $2, $3, $4, 'scan', '2026-11-23T09:00:00Z')`,
    [randomUUID(), w.clientId, w.siteId, pm.id],
  );
  await sql(
    `INSERT INTO device (id, client_id, site_id, sn, model, status, registered_at, created_at)
     VALUES ($1, $2, $3, 'SN-1', 'G6', 'installed', '2026-11-24T09:00:00Z', '2026-11-19T09:00:00Z')`,
    [randomUUID(), w.clientId, w.siteId],
  );
  const partnerId = randomUUID();
  const jobId = randomUUID();
  await sql(`INSERT INTO partner (id, real_name, country_code) VALUES ($1, 'Installer Company Z', 'ES')`, [
    partnerId,
  ]);
  await sql(
    `INSERT INTO installer_job (id, client_id, site_id, partner_id, scope, sensor_count, created_by, created_at)
     VALUES ($1, $2, $3, $4, 'full', 2, $5, '2026-11-18T09:00:00Z')`,
    [jobId, w.clientId, w.siteId, partnerId, pm.id],
  );
  await sql(
    `INSERT INTO supplier_invoice (id, client_id, site_id, job_id, partner_id, reference, invoice_date, amount,
       currency, eur_amount, fx_rate, fx_date, fx_source, status, created_at, proposed_by, proposed_via)
     VALUES ($1, $2, $3, $4, $5, 'INV-0001', '2026-11-26', '470.00', 'PLN', '108.10', '0.23', '2026-11-26', 'manual',
       'received', '2026-11-26T09:00:00Z', $6, 'web')`,
    [randomUUID(), w.clientId, w.siteId, jobId, partnerId, pm.id],
  );
});

afterAll(async () => {
  await w.close();
});

describe('project feed — more sources (Vlad, 1 Dec)', () => {
  it('shows cases, shipments, device movements, linked devices and installer invoices, newest first', async () => {
    const page = await w.t.kernel.read(projectFeed, pm, { siteId: w.siteId });
    const added = page.items.filter((f) => f.kind !== 'installer_job');
    expect(added.map((f) => [f.kind, f.text])).toEqual([
      ['supplier_invoice', 'INV-0001'],
      ['case_closed', 'Case 1: Counting drops at entrance'],
      ['device_linked', 'SN-1'],
      ['device_moved', 'SN-1'],
      ['shipment_delivered', 'DHL AWB0001'],
      ['shipment', 'DHL AWB0001'],
      ['case_opened', 'Case 1: Counting drops at entrance'],
    ]);
    const byKind = Object.fromEntries(page.items.map((f) => [f.kind, f]));
    expect(byKind.supplier_invoice?.detail).toEqual({ status: 'received', eurAmount: '108.10' });
    expect(byKind.case_opened?.detail).toMatchObject({ priority: 'P1', status: 'closed' });
    expect(byKind.shipment?.detail).toMatchObject({ devices: 2 });
    expect(byKind.device_moved?.detail).toMatchObject({ purpose: 'installation' });
    expect(page.items.every((f) => f.visibility === 'internal')).toBe(true);
    // An installer invoice never carries the partner's name (CLAUDE.md §3 rule 5).
    expect(JSON.stringify(page)).not.toContain('Installer Company Z');
  });

  it('shows a client none of these internal items', async () => {
    const client = aClientActor(w.clientId);
    w.t.grant(client, projectFeed.permission);
    const page = await w.t.kernel.read(projectFeed, client, { siteId: w.siteId });
    expect(page.items).toEqual([]);
  });
});
