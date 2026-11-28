// DingTalk upload job — D-46 (2): for every file a person put in its folder ("Put in folder"), read the EU copy, place
// it at its SOP-DEL-02 path in the DingTalk team space (folders matched by name, created when missing) and record the
// outcome. A failed attempt is counted; after the fifth the upload stops and the project's PM gets an action
// (ocs-integration §4). Idempotent: an uploaded file is no longer pending, and DingTalk keeps one file per name.
// Never logs tokens or file contents.
import { pendingUploads, recordUpload } from '@ocs/core/files';
import { systemActor, type Kernel } from '@ocs/core/kernel';
import { raiseAlert } from '@ocs/core/work';
import { placeFile, type DingtalkDrive } from '../adapters/dingtalk-drive/index.ts';

/** Reads the stored copy of a file (EU object storage). */
export type ReadObject = (objectKey: string) => Promise<Uint8Array>;

export const uploadAlertRef = (uploadId: string) => `D46-upload:${uploadId}`;

export async function runDingtalkUploadJob(
  kernel: Pick<Kernel, 'execute' | 'read'>,
  drive: DingtalkDrive,
  readObject: ReadObject,
) {
  const actor = systemActor('dingtalk-upload');
  const pending = await kernel.read(pendingUploads, actor, {});
  let uploaded = 0;
  let failed = 0;
  for (const u of pending) {
    try {
      if (!u.objectKey) throw new Error('no stored copy');
      const data = await readObject(u.objectKey);
      const done = await placeFile(drive, {
        folders: u.folders,
        fileName: u.fileName,
        data,
        mimeType: u.mimeType,
      });
      await kernel.execute(
        recordUpload,
        actor,
        {
          uploadId: u.uploadId,
          outcome: 'uploaded',
          folderPath: done.folderPath,
          dentryId: done.dentryId,
          dentryVersion: done.version,
          url: done.url,
        },
        'system',
      );
      uploaded++;
    } catch (e) {
      failed++;
      // A short reason only: never a token, a URL with a signature or file content.
      const error = (e instanceof Error ? e.name + ': ' + e.message : 'error').slice(0, 200);
      const r = await kernel.execute(
        recordUpload,
        actor,
        { uploadId: u.uploadId, outcome: 'failed', error },
        'system',
      );
      if (r.gaveUp)
        await kernel.execute(
          raiseAlert,
          actor,
          {
            alerts: [
              {
                siteId: u.siteId,
                ref: uploadAlertRef(u.uploadId),
                level: 'P1',
                title: `${u.fileName}: could not be put in the DingTalk folder after 5 attempts — check the folder or put it there by hand (D-46)`,
              },
            ],
          },
          'system',
        );
    }
  }
  return { pending: pending.length, uploaded, failed };
}
