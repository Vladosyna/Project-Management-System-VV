// Files changed in DingTalk — D-97: once a day OCS asks for every project file it put there whether it has another version;
// a changed one is read and becomes the next version in OCS, waiting for a person's confirmation. One that is gone gives the
// PM an action; OCS keeps what it has. When DingTalk does not let OCS read, nothing changes. Never logs names or contents.
import { createHash, randomUUID } from 'node:crypto';
import { copies, filePolicy, kindOfFile, takeVersion } from '@ocs/core/files';
import { systemActor, type Kernel } from '@ocs/core/kernel';
import { raiseAlert } from '@ocs/core/work';
import type { DingtalkDrive } from '../adapters/dingtalk-drive/index.ts';
import type { ObjectStore } from '../adapters/object-store/index.ts';
import { copyAlertRef } from './file-copies.ts';

const PAGE = 200;
const ERRORS_IN_A_ROW = 3;

export async function runDriveVersionsJob(
  kernel: Pick<Kernel, 'execute' | 'read'>,
  drive: DingtalkDrive,
  store: Pick<ObjectStore, 'put' | 'discard'>,
) {
  const actor = systemActor('drive-versions');
  const run = { asked: 0, taken: 0, gone: 0, refused: 0, errors: 0 };
  const tellPm = (
    c: { fileId: string; siteId: string | null; name: string },
    state: string,
    what: string,
  ) => {
    if (!c.siteId) return Promise.resolve();
    const title = `${c.name.slice(0, 150)}: ${what} — check the DingTalk folder (D-97)`;
    const alert = { siteId: c.siteId, ref: copyAlertRef(c.fileId, state), level: 'P2' as const, title };
    return kernel.execute(raiseAlert, actor, { alerts: [alert] }, 'system');
  };
  let inARow = 0;
  let after: string | undefined;
  for (;;) {
    const page = await kernel.read(copies, actor, {
      ...{ everyFile: true, limit: PAGE },
      ...(after ? { afterId: after } : {}),
    });
    for (const c of page) {
      if (inARow >= ERRORS_IN_A_ROW) return run;
      run.asked++;
      try {
        const now = await drive.state(c.dentryId);
        inARow = 0;
        if (!now) {
          run.gone++;
          await tellPm(c, 'gone', 'is no longer in its DingTalk folder; OCS keeps its card');
          continue;
        }
        if (now.version === c.dentryVersion) continue;
        const refuse = () => {
          run.refused++;
          return tellPm(
            c,
            `refused-${now.version}`,
            'was changed in DingTalk into a file OCS does not accept',
          );
        };
        if (now.size < 1 || now.size > filePolicy.maxBytes) {
          await refuse();
          continue;
        }
        const data = await drive.download(c.dentryId, now.version, now.size);
        // What it is, is read from the bytes. An old Office file has no check of its own, so it keeps its type.
        const mimeType = kindOfFile(c.name, data) ?? (/\.(doc|xls)$/i.exec(c.name) ? c.mimeType : undefined);
        if (!mimeType || data.byteLength === 0) {
          await refuse();
          continue;
        }
        const objectKey = `sites/${c.siteId ?? 'none'}/${randomUUID()}`;
        await store.put(objectKey, data);
        const input = {
          ...{ fileId: c.fileId, dentryVersion: now.version, objectKey, mimeType },
          ...{ sha256: createHash('sha256').update(data).digest('hex'), sizeBytes: data.byteLength },
        };
        try {
          const { taken } = await kernel.execute(takeVersion, actor, input, 'system');
          if (taken) run.taken++;
          else await store.discard(objectKey);
        } catch (e) {
          await store.discard(objectKey);
          throw e;
        }
      } catch {
        run.errors++;
        inARow++;
      }
    }
    if (page.length < PAGE) return run;
    after = page.at(-1)?.fileId;
  }
}
