// D-97: the bytes of a project file for someone who may see it (the caller has checked that). While the copy is on the
// server it is read there and the opening is recorded, once a day at most; once it was removed, the version OCS put into
// DingTalk is fetched back, compared with the card and kept again.
import { createHash } from 'node:crypto';
import { copies, recordCopy } from '@ocs/core/files';
import { systemActor } from '@ocs/core/kernel';
import type { Runtime } from '@ocs/core/runtime';
import type { DingtalkDrive, ObjectStore } from '../../worker/src/index.ts';

const DAY = 24 * 60 * 60 * 1000;

/** The copy is off the server and DingTalk did not give the file now. */
export class FileNotFetched extends Error {}

export async function cachedFile(
  rt: Pick<Runtime, 'kernel'>,
  store: ObjectStore,
  drive: DingtalkDrive | undefined,
  file: { fileId: string; objectKey: string },
): Promise<Uint8Array<ArrayBuffer>> {
  const actor = systemActor('file-copies');
  const { fileId, objectKey } = file;
  const [copy] = await rt.kernel.read(copies, actor, { fileId });
  if (!copy?.removed) {
    const data = await store.get(objectKey);
    if (copy && (!copy.usedAt || Date.now() - Date.parse(copy.usedAt) > DAY))
      await rt.kernel.execute(recordCopy, actor, { fileId, event: 'used' }, 'system');
    return data;
  }
  if (!drive) throw new FileNotFetched('DingTalk is not set up');
  const data = await drive.download(copy.dentryId, copy.dentryVersion, copy.sizeBytes).catch(() => {
    throw new FileNotFetched('DingTalk did not give the file');
  });
  const readBackSha256 = createHash('sha256').update(data).digest('hex');
  if (readBackSha256 !== copy.sha256) throw new FileNotFetched('DingTalk gave another file');
  // Two people may open it at once, or an earlier removal left the bytes: under this key they are always the same.
  await store.put(objectKey, data).catch((e: unknown) => {
    if ((e as { code?: string }).code !== 'EEXIST') throw e;
  });
  await rt.kernel.execute(recordCopy, actor, { fileId, event: 'restored', readBackSha256 }, 'system');
  return data;
}
