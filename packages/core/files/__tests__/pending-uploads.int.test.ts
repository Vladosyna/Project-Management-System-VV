// files.pendingUploads.read / files.upload.record — D-46 (2): the worker sees each requested upload with its
// SOP-DEL-02 path; an uploaded file keeps its DingTalk link; failures are counted and the upload stops after 5.
// Anonymised data only.
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { aStaffActor, countRows, createTestDatabase, type TestDatabase } from '@ocs/testing';
import { Conflict, Forbidden, openTestKernel, systemActor, type TestKernel } from '../../kernel/index.ts';
import { createClient, createSite } from '../../org/index.ts';
import { recordUpload } from '../commands/record-upload.ts';
import { requestUpload } from '../commands/request-upload.ts';
import { storeFile } from '../commands/store-file.ts';
import { pendingUploads } from '../queries/pending-uploads.ts';

const pm = aStaffActor({ roles: ['pm'] });
const worker = systemActor('dingtalk-upload');
let testDb: TestDatabase;
let t: TestKernel;
let siteId: string;

const requested = async (name: string) => {
  const { id } = await t.kernel.execute(
    storeFile,
    pm,
    {
      siteId,
      ownerType: 'commercial_record',
      sopFolder: '01',
      objectKey: `eu/${randomUUID()}`,
      sha256: 'c'.repeat(64),
      sizeBytes: 10,
      mimeType: 'application/pdf',
      originalName: name,
    },
    'test',
  );
  const { uploadId } = await t.kernel.execute(requestUpload, pm, { fileId: id }, 'test');
  return { fileId: id, uploadId };
};

beforeAll(async () => {
  testDb = await createTestDatabase(inject('postgresUrl'));
  t = await openTestKernel(testDb.url);
  t.grant(pm, createClient.permission, createSite.permission, storeFile.permission, requestUpload.permission);
  t.grant(worker, pendingUploads.permission, recordUpload.permission);
  const a = await t.kernel.execute(createClient, pm, { shortCode: 'CLIENTA', name: 'Client A' }, 'test');
  ({ id: siteId } = await t.kernel.execute(
    createSite,
    pm,
    {
      clientId: a.id,
      countryCode: 'PT',
      cityCode: 'LIS',
      cityName: 'Lisbon',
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

describe('files upload worker side (D-46)', () => {
  it('lists a requested upload with its SOP-DEL-02 path; uploaded keeps the DingTalk link', async () => {
    const { fileId, uploadId } = await requested('PO-1.pdf');
    const [row] = await t.kernel.read(pendingUploads, worker, {});
    expect(row).toMatchObject({
      uploadId,
      folders: [
        '0交付中心项目文档',
        '3-海外连锁项目资料归档',
        'Client A',
        'Portugal',
        expect.stringMatching(/ Store 001$/),
      ],
      fileName: '01_PO-1.pdf',
    });
    await t.kernel.execute(
      recordUpload,
      worker,
      {
        uploadId,
        outcome: 'uploaded',
        dentryId: 'd-1',
        url: 'https://example.invalid/d-1',
        dentryVersion: '1',
      },
      'system',
    );
    expect(
      await countRows(testDb.url, "stored_file WHERE id = $1 AND dingtalk_dentry_id = 'd-1'", [fileId]),
    ).toBe(1);
    expect(await t.kernel.read(pendingUploads, worker, {})).toEqual([]);
    await expect(
      t.kernel.execute(recordUpload, worker, { uploadId, outcome: 'failed', error: 'late' }, 'system'),
    ).rejects.toBeInstanceOf(Conflict);
  });

  it('counts failures and stops after 5, so the PM can be alerted', async () => {
    const { uploadId } = await requested('PO-2.pdf');
    const fail = () =>
      t.kernel.execute(recordUpload, worker, { uploadId, outcome: 'failed', error: 'timeout' }, 'system');
    for (let n = 1; n < 5; n++) expect((await fail()).gaveUp).toBe(false);
    expect(await fail()).toMatchObject({ status: 'failed', gaveUp: true });
  });

  it('is for the worker only', async () => {
    await expect(t.kernel.read(pendingUploads, pm, {})).rejects.toBeInstanceOf(Forbidden);
  });
});
