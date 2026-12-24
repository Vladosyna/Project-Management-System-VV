// files.copies.read / files.copy.record — D-97: only the copy of a file that is in DingTalk and was not needed for a time is
// offered, and it leaves the server only with the hash that was read back. Anonymised data only.
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { aStaffActor, createTestDatabase, type TestDatabase } from '@ocs/testing';
import {
  Conflict,
  Forbidden,
  openTestKernel,
  RuleViolation,
  systemActor,
  type TestKernel,
  ValidationFailed,
} from '../../kernel/index.ts';
import { createClient, createSite } from '../../org/index.ts';
import { recordCopy } from '../commands/record-copy.ts';
import { recordUpload } from '../commands/record-upload.ts';
import { requestUpload } from '../commands/request-upload.ts';
import { storeFile } from '../commands/store-file.ts';
import { copies } from '../queries/copies.ts';

const pm = aStaffActor({ roles: ['pm'] });
const ocs = systemActor('file-copies');
const sha = 'c'.repeat(64);
let testDb: TestDatabase;
let t: TestKernel;
let siteId: string;
let now = new Date('2026-03-02T09:00:00Z');

async function stored(name: string, inDingtalk = true) {
  const { id: fileId } = await t.kernel.execute(
    storeFile,
    pm,
    {
      ...{ siteId, ownerType: 'other', sopFolder: '02', objectKey: `eu/${randomUUID()}`, sha256: sha },
      ...{ sizeBytes: 10, mimeType: 'application/pdf', originalName: name },
    },
    'test',
  );
  if (!inDingtalk) return fileId;
  const { uploadId } = await t.kernel.execute(requestUpload, pm, { fileId }, 'test');
  const at = { dentryId: `d-${name}`, dentryVersion: '1', url: 'https://example.invalid/d' };
  await t.kernel.execute(recordUpload, ocs, { uploadId, outcome: 'uploaded', ...at }, 'system');
  return fileId;
}
const record = (input: unknown) => t.kernel.execute(recordCopy, ocs, input, 'system');
const quiet = async (quietDays = 30) => (await t.kernel.read(copies, ocs, { quietDays })).map((c) => c.name);
const later = (days: number) => {
  now = new Date(now.getTime() + days * 24 * 60 * 60 * 1000);
};

beforeAll(async () => {
  testDb = await createTestDatabase(inject('postgresUrl'));
  t = await openTestKernel(testDb.url, { clock: () => now });
  t.grant(pm, createClient.permission, createSite.permission, storeFile.permission, requestUpload.permission);
  t.grant(ocs, copies.permission, recordCopy.permission, recordUpload.permission);
  const a = await t.kernel.execute(createClient, pm, { shortCode: 'CLIENTA', name: 'Client A' }, 'test');
  const place = { countryCode: 'PT', cityCode: 'LIS', cityName: 'Lisbon', standard: 'S' as const };
  const site = { clientId: a.id, name: 'Store 001', ...place };
  ({ id: siteId } = await t.kernel.execute(createSite, pm, site, 'test'));
});
afterAll(async () => {
  await t.close();
  await testDb.drop();
});

describe('cached copies of files in DingTalk (D-97)', () => {
  it('offers a copy only when it is in DingTalk and was not needed for the time', async () => {
    const plan = await stored('plan.pdf');
    await stored('only-here.pdf', false);
    expect(await quiet()).toEqual([]);
    later(31);
    expect(await quiet()).toEqual(['plan.pdf']);
    await record({ fileId: plan, event: 'used' });
    expect(await quiet()).toEqual([]);
    later(31);
    // A file someone changed there keeps its copy and is asked about again only after the time.
    await record({ fileId: plan, event: 'checked', state: 'changed' });
    expect(await quiet()).toEqual([]);
    later(31);
    expect(await quiet()).toEqual(['plan.pdf']);
  });

  it('a copy leaves only with the hash on the card, once, and comes back', async () => {
    const fileId = await stored('photo.pdf');
    await expect(record({ fileId, event: 'removed' })).rejects.toBeInstanceOf(ValidationFailed);
    await expect(record({ fileId, event: 'removed', readBackSha256: 'd'.repeat(64) })).rejects.toBeInstanceOf(
      RuleViolation,
    );
    expect(await record({ fileId, event: 'removed', readBackSha256: sha })).toMatchObject({ removed: true });
    await expect(record({ fileId, event: 'removed', readBackSha256: sha })).rejects.toBeInstanceOf(Conflict);
    later(31);
    expect(await quiet()).not.toContain('photo.pdf');
    // Changed in DingTalk meanwhile: the copy is still away.
    await record({ fileId, event: 'checked', state: 'changed' });
    expect(await t.kernel.read(copies, ocs, { fileId })).toMatchObject([{ removed: true }]);
    expect(await record({ fileId, event: 'restored', readBackSha256: sha })).toMatchObject({
      removed: false,
    });
  });

  it('a file that is only in OCS has no cached copy; people cannot record one', async () => {
    const fileId = await stored('letter.pdf', false);
    expect(await t.kernel.read(copies, ocs, { fileId })).toEqual([]);
    await expect(record({ fileId, event: 'removed', readBackSha256: sha })).rejects.toBeInstanceOf(
      RuleViolation,
    );
    await expect(t.kernel.execute(recordCopy, pm, { fileId, event: 'used' }, 'test')).rejects.toBeInstanceOf(
      Forbidden,
    );
  });
});
