// tickets.platform.syncTickets and recordSyncFailure — E6 AC7, D-65.
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { aStaffActor, countRows, createTestDatabase, runAsOwner, type TestDatabase } from '@ocs/testing';
import {
  Forbidden,
  grantOf,
  openTestKernel,
  systemActor,
  ValidationFailed,
  type TestKernel,
} from '../../kernel/index.ts';
import { recordSyncFailure, syncTickets } from '../index.ts';

const sync = systemActor('platform-tickets');
let testDb: TestDatabase;
let t: TestKernel;
const ticket = (externalId: string, more: Record<string, unknown> = {}) => ({
  externalId,
  title: 'Counts lower than expected',
  description: null,
  category: 'system_data',
  priority: 'P1',
  status: 'ASSIGNED',
  platformName: 'Platform A',
  accountName: 'Client A',
  storeRef: 'store-1',
  storeName: 'Store 1',
  storeCode: null,
  deviceSn: null,
  handlerName: null,
  reopenCount: 0,
  deadline: '2026-12-01T10:00:00Z',
  ticketCreatedAt: '2026-11-28T10:00:00Z',
  ticketResolvedAt: null,
  ticketClosedAt: null,
  ...more,
});
const run = (...tickets: unknown[]) =>
  t.kernel.execute(syncTickets, sync, { center: 'eu', tickets }, 'system');
const rows = (where: string) => countRows(testDb.url, `platform_ticket WHERE ${where}`);
const state = (where: string) => countRows(testDb.url, `platform_ticket_sync WHERE ${where}`);

beforeAll(async () => {
  testDb = await createTestDatabase(inject('postgresUrl'));
  t = await openTestKernel(testDb.url);
  t.grant(sync, syncTickets.permission, recordSyncFailure.permission);
});

afterAll(async () => {
  await t.close();
  await testDb.drop();
});

describe('tickets.platform.syncTickets', () => {
  it('is held by the system role only', async () => {
    for (const c of [syncTickets, recordSyncFailure])
      expect(grantOf(c.permission)?.roles).toEqual(['system']);
    await expect(
      t.kernel.execute(syncTickets, aStaffActor(), { center: 'eu', tickets: [] }, 'test'),
    ).rejects.toBeInstanceOf(Forbidden);
  });

  it('refuses contact details and a ticket listed twice', async () => {
    await expect(run(ticket('1', { contactPhone: '000' }))).rejects.toBeInstanceOf(ValidationFailed);
    await expect(run(ticket('1'), ticket('1'))).rejects.toBeInstanceOf(ValidationFailed);
    expect(await rows('true')).toBe(0);
  });

  it('adds new tickets; the same read again changes nothing', async () => {
    expect(await run(ticket('1'), ticket('2'))).toEqual({ added: ['1', '2'], changed: [] });
    const audits = await countRows(testDb.url, `audit_event WHERE command = 'tickets.platform.syncTickets'`);
    expect(await run(ticket('1'), ticket('2'))).toEqual({ added: [], changed: [] });
    expect(await rows('client_id IS NULL')).toBe(2);
    // Nothing new: no audit record, but the time of the last good read still moves.
    expect(await countRows(testDb.url, `audit_event WHERE command = 'tickets.platform.syncTickets'`)).toBe(
      audits,
    );
  });

  it('updates what changed, accepts an unknown status, keeps our client link and a ticket no longer listed', async () => {
    const clientA = randomUUID();
    await runAsOwner(
      testDb.url,
      `INSERT INTO client (id, short_code, name) VALUES ($1, 'CLIENTA', 'Client A')`,
      [clientA],
    );
    await runAsOwner(testDb.url, `UPDATE platform_ticket SET client_id = $1 WHERE external_id = '1'`, [
      clientA,
    ]);
    expect(await run(ticket('1', { status: 'NEW_WORD' }))).toEqual({ added: [], changed: ['1'] });
    expect(await rows(`external_id = '1' AND status = 'NEW_WORD' AND client_id = '${clientA}'`)).toBe(1);
    expect(await rows(`external_id = '2' AND archived_at IS NULL`)).toBe(1);
  });

  it('a failure keeps the last good time and the tickets; the next good read clears it', async () => {
    const failure = { center: 'eu', error: 'list: HTTP 502' };
    await t.kernel.execute(recordSyncFailure, sync, failure, 'system');
    expect(await state(`last_ok_at IS NOT NULL AND failed_at IS NOT NULL AND error = 'list: HTTP 502'`)).toBe(
      1,
    );
    expect(await rows('true')).toBe(2);
    await run(ticket('1'));
    expect(await state('failed_at IS NULL AND error IS NULL')).toBe(1);
  });
});
