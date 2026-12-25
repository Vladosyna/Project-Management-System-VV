// files — D-46 (1)(2): a stored file is recorded with hash, size, type and SOP folder; a person's upload is confirmed
// at once, an agent's or the market link's waits for a person; a new version archives the old one; only a confirmed
// file with a stored copy can be put into the DingTalk folder, once. Anonymised data only.
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { aStaffActor, countRows, createTestDatabase, type TestDatabase } from '@ocs/testing';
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
import { linkSites, proposeRecord } from '../../commercial/index.ts';
import { confirmFile } from '../commands/confirm-file.ts';
import { requestUpload } from '../commands/request-upload.ts';
import { rejectFile } from '../commands/reject-file.ts';
import { storeFile } from '../commands/store-file.ts';
import { siteFiles } from '../queries/site-files.ts';

const pm = aStaffActor({ roles: ['pm'] });
const agent = { ...pm, via: 'mcp:test-agent' };
const rnd = aStaffActor({ roles: ['rnd'] });
let testDb: TestDatabase;
let t: TestKernel;
let siteId: string;
let clientId: string;
const file = (more: Record<string, unknown> = {}) => ({
  siteId,
  ownerType: 'commercial_record',
  sopFolder: '01',
  objectKey: `eu/${randomUUID()}`,
  sha256: 'b'.repeat(64),
  sizeBytes: 2048,
  mimeType: 'application/pdf',
  originalName: 'PO-1.pdf',
  ...more,
});

beforeAll(async () => {
  testDb = await createTestDatabase(inject('postgresUrl'));
  t = await openTestKernel(testDb.url);
  t.grant(pm, createClient.permission, createSite.permission);
  t.grant(pm, rejectFile.permission);
  t.grant(pm, storeFile.permission, confirmFile.permission, requestUpload.permission, siteFiles.permission);
  const a = await t.kernel.execute(createClient, pm, { shortCode: 'CLIENTA', name: 'Client A' }, 'test');
  clientId = a.id;
  ({ id: siteId } = await t.kernel.execute(
    createSite,
    pm,
    {
      clientId: a.id,
      countryCode: 'ES',
      cityCode: 'MAD',
      cityName: 'Madrid',
      standard: 'S',
      name: 'Store 001',
    },
    'test',
  ));
});

afterAll(async () => {
  await t.close();
  await testDb.drop();
});

describe('files (D-46)', () => {
  it("a person's file is confirmed at once and can be put in the DingTalk folder once", async () => {
    const { id, confirmed } = await t.kernel.execute(storeFile, pm, file(), 'test');
    expect(confirmed).toBe(true);
    await t.kernel.execute(requestUpload, pm, { fileId: id }, 'test');
    expect(
      await countRows(testDb.url, "dingtalk_upload WHERE file_id = $1 AND status = 'pending'", [id]),
    ).toBe(1);
    await expect(t.kernel.execute(requestUpload, pm, { fileId: id }, 'test')).rejects.toBeInstanceOf(
      Conflict,
    );
  });

  it('a file from the market link waits for a person; the agent can neither confirm nor upload', async () => {
    const { id, confirmed } = await t.kernel.execute(
      storeFile,
      pm,
      file({ arrivedVia: 'market_link' }),
      'test',
    );
    expect(confirmed).toBe(false);
    await expect(t.kernel.execute(requestUpload, pm, { fileId: id }, 'test')).rejects.toBeInstanceOf(
      RuleViolation,
    );
    await expect(t.kernel.execute(confirmFile, agent, { fileId: id }, 'test')).rejects.toBeInstanceOf(
      Forbidden,
    );
    await expect(t.kernel.execute(requestUpload, agent, { fileId: id }, 'test')).rejects.toBeInstanceOf(
      Forbidden,
    );
    await t.kernel.execute(confirmFile, pm, { fileId: id }, 'test');
    await t.kernel.execute(requestUpload, pm, { fileId: id }, 'test');
  });

  it('a new version archives the previous one', async () => {
    const first = await t.kernel.execute(storeFile, pm, file(), 'test');
    const second = await t.kernel.execute(storeFile, pm, file({ supersedesId: first.id }), 'test');
    expect(second.version).toBe(2);
    expect(
      await countRows(testDb.url, 'stored_file WHERE id = $1 AND archived_at IS NOT NULL', [first.id]),
    ).toBe(1);
  });

  it("an agent's new version leaves the confirmed one in force until a person confirms it", async () => {
    const active = (id: string) =>
      countRows(testDb.url, 'stored_file WHERE id = $1 AND archived_at IS NULL', [id]);
    const next = (supersedesId: string) =>
      t.kernel.execute(storeFile, agent, file({ supersedesId, sourceRef: 'Message 0007' }), 'test');
    const first = await t.kernel.execute(storeFile, pm, file(), 'test');
    const second = await next(first.id);
    expect(await active(first.id)).toBe(1);
    // A better version of the proposal replaces the proposal only.
    const third = await next(second.id);
    expect([await active(first.id), await active(second.id), third.version]).toEqual([1, 0, 3]);
    await t.kernel.execute(confirmFile, pm, { fileId: third.id }, 'test');
    expect([await active(first.id), await active(third.id)]).toEqual([0, 1]);
  });

  it('a person refuses a new version: the confirmed one stays; a confirmed or a market file is not refused here', async () => {
    const active = (id: string) =>
      countRows(testDb.url, 'stored_file WHERE id = $1 AND archived_at IS NULL', [id]);
    const refuse = (who: typeof pm, fileId: string) =>
      t.kernel.execute(rejectFile, who, { fileId, reason: 'Another store' }, 'test');
    const first = await t.kernel.execute(storeFile, pm, file(), 'test');
    const wrong = file({ supersedesId: first.id, sourceRef: 'Message 0008' });
    const second = await t.kernel.execute(storeFile, agent, wrong, 'test');
    await expect(refuse(agent, second.id)).rejects.toBeInstanceOf(Forbidden);
    await refuse(pm, second.id);
    expect([await active(first.id), await active(second.id)]).toEqual([1, 0]);
    await expect(refuse(pm, first.id)).rejects.toBeInstanceOf(Conflict);
    const sent = file({ ownerType: 'form_request', arrivedVia: 'market_link' });
    const market = await t.kernel.execute(storeFile, pm, sent, 'test');
    await expect(refuse(pm, market.id)).rejects.toBeInstanceOf(RuleViolation);
  });

  it('refuses a bad type, a too large file, the same stored object twice, and a role without the permission', async () => {
    await expect(
      t.kernel.execute(storeFile, pm, file({ mimeType: 'application/x-msdownload' }), 'test'),
    ).rejects.toBeInstanceOf(RuleViolation);
    await expect(
      t.kernel.execute(storeFile, pm, file({ sizeBytes: 200 * 1024 * 1024 }), 'test'),
    ).rejects.toBeInstanceOf(RuleViolation);
    const same = file();
    await t.kernel.execute(storeFile, pm, same, 'test');
    await expect(t.kernel.execute(storeFile, pm, same, 'test')).rejects.toBeInstanceOf(Conflict);
    await expect(t.kernel.execute(storeFile, pm, file({ sopFolder: '12' }), 'test')).rejects.toBeInstanceOf(
      ValidationFailed,
    );
    await expect(t.kernel.execute(storeFile, rnd, file(), 'test')).rejects.toBeInstanceOf(Forbidden);
  });

  it('the Files tab lists the files with their state, newest first', async () => {
    const rows = await t.kernel.read(siteFiles, pm, { siteId });
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.some((r) => r.upload === 'pending' && r.confirmed)).toBe(true);
    expect(rows.every((r) => r.dingtalkUrl === null)).toBe(true);
    await expect(t.kernel.read(siteFiles, rnd, { siteId })).rejects.toBeInstanceOf(Forbidden);
  });

  it('a file belongs to its commercial record, and shows on every store a batch covers', async () => {
    t.grant(pm, proposeRecord.permission, linkSites.permission);
    const second = await t.kernel.execute(
      createSite,
      pm,
      { clientId, countryCode: 'ES', cityCode: 'MAD', cityName: 'Madrid', standard: 'S', name: 'Store 002' },
      'test',
    );
    const po = await t.kernel.execute(
      proposeRecord,
      pm,
      { siteId, kind: 'client_po', reference: 'PO-1', recordDate: '2026-12-01' },
      'test',
    );
    const { id } = await t.kernel.execute(storeFile, pm, file({ ownerId: po.id }), 'test');
    expect(await t.kernel.read(siteFiles, pm, { siteId: second.id })).toEqual([]);
    await t.kernel.execute(linkSites, pm, { recordId: po.id, siteIds: [second.id] }, 'test');
    expect(await t.kernel.read(siteFiles, pm, { siteId: second.id })).toMatchObject([
      { id, ownerId: po.id, ownerType: 'commercial_record' },
    ]);
    await expect(
      t.kernel.execute(storeFile, pm, file({ ownerId: randomUUID() }), 'test'),
    ).rejects.toBeInstanceOf(NotFound);
  });

  it("D-58: an AI agent's file must name its source message", async () => {
    await expect(t.kernel.execute(storeFile, agent, file(), 'test')).rejects.toBeInstanceOf(ValidationFailed);
  });
});
