// DingTalk upload job (D-46 (2)): what it asks core to do, with the fake Drive (the core queries and commands have
// their own integration tests). A pending upload lands at its SOP-DEL-02 path and is recorded as uploaded with its
// link; a failure is recorded, and when core says the upload gave up the PM gets an action.
import { describe, expect, it } from 'vitest';
import { fakeDingtalkDrive } from '../../adapters/dingtalk-drive/index.ts';
import { runDingtalkUploadJob, uploadAlertRef } from '../dingtalk-upload.ts';

const pending = [
  {
    uploadId: 'u1',
    fileId: 'f1',
    siteId: 's1',
    attempts: 0,
    objectKey: 'eu/k1',
    mimeType: 'application/pdf',
    folders: ['Space', 'Client A', 'Portugal', 'CLIENTA-PT-LIS-001 Store 001'],
    fileName: '01_PO-1.pdf',
  },
];

function recordingKernel(gaveUp = false) {
  const calls: { name: string; input: unknown }[] = [];
  const kernel = {
    read: () => Promise.resolve(pending),
    execute: (cmd: { name: string }, _actor: unknown, input: unknown) => {
      calls.push({ name: cmd.name, input });
      return Promise.resolve({ gaveUp, created: [], existing: 0, skipped: [] });
    },
  };
  return { kernel: kernel as unknown as Parameters<typeof runDingtalkUploadJob>[0], calls };
}
const read = () => Promise.resolve(new TextEncoder().encode('PO'));

describe('DingTalk upload job (D-46)', () => {
  it('places the file at its SOP-DEL-02 path and records it uploaded with the link', async () => {
    const k = recordingKernel();
    const { drive, nodes, pathOf } = fakeDingtalkDrive();
    expect(await runDingtalkUploadJob(k.kernel, drive, read)).toEqual({ pending: 1, uploaded: 1, failed: 0 });
    const file = [...nodes.values()].find((n) => n.type === 'file');
    expect(pathOf(file?.id ?? '')).toEqual([...(pending[0]?.folders ?? []), '01_PO-1.pdf']);
    expect(k.calls.map((c) => c.name)).toEqual(['files.upload.record']);
    expect(k.calls[0]?.input).toMatchObject({ uploadId: 'u1', outcome: 'uploaded', dentryId: file?.id });
    expect((k.calls[0]?.input as { url: string }).url).toMatch(/^https:\/\//);
  });

  it('records a failure; when core gives up, the PM gets an action', async () => {
    const k = recordingKernel(true);
    const { drive } = fakeDingtalkDrive({ failUploads: 1 });
    expect(await runDingtalkUploadJob(k.kernel, drive, read)).toMatchObject({ uploaded: 0, failed: 1 });
    expect(k.calls.map((c) => c.name)).toEqual(['files.upload.record', 'work.alert.raise']);
    expect(k.calls[0]?.input).toMatchObject({ outcome: 'failed', error: 'Error: upload failed' });
    expect(k.calls[1]?.input).toMatchObject({
      alerts: [{ siteId: 's1', ref: uploadAlertRef('u1'), level: 'P1' }],
    });
  });
});
