// Cached copies — D-97: a file that is in its DingTalk folder and was not opened in OCS for OCS_FILE_COPY_DAYS is read back
// from there; only when it is the same byte for byte does the copy leave the server. Changed, damaged or gone: the copy
// stays and that is recorded; for damaged and gone the PM gets an action. When DingTalk cannot be asked (no right to
// read, network) nothing is removed. Off without OCS_FILE_COPY_DAYS. Never logs names, addresses or contents.
import { copies, recordCopy } from '@ocs/core/files';
import { systemActor, type Kernel } from '@ocs/core/kernel';
import { raiseAlert } from '@ocs/core/work';
import { readBack, type DingtalkDrive } from '../adapters/dingtalk-drive/index.ts';
import type { ObjectStore } from '../adapters/object-store/index.ts';

/** After so many errors in a row the run stops: DingTalk does not answer, the next run tries again. */
const ERRORS_IN_A_ROW = 3;

export const copyAlertRef = (fileId: string, state: string) => `D97-copy:${fileId}:${state}`;

export async function runFileCopiesJob(
  kernel: Pick<Kernel, 'execute' | 'read'>,
  drive: DingtalkDrive,
  store: Pick<ObjectStore, 'discard'>,
  quietDays: number,
) {
  const actor = systemActor('file-copies');
  const run = { due: 0, removed: 0, kept: 0, errors: 0 };
  let inARow = 0;
  const due = await kernel.read(copies, actor, { quietDays });
  run.due = due.length;
  for (const c of due) {
    if (inARow >= ERRORS_IN_A_ROW) break;
    try {
      const back = await readBack(drive, c.dentryId, { ...c, version: c.dentryVersion });
      inARow = 0;
      if (back.state === 'same') {
        // Recorded first: a copy that then stays behind only takes space, one gone without a record would look lost.
        const input = { fileId: c.fileId, event: 'removed', readBackSha256: back.sha256 } as const;
        await kernel.execute(recordCopy, actor, input, 'system');
        await store.discard(c.objectKey);
        run.removed++;
        continue;
      }
      run.kept++;
      const checked = { fileId: c.fileId, event: 'checked', state: back.state } as const;
      await kernel.execute(recordCopy, actor, checked, 'system');
      if (back.state === 'changed' || !c.siteId) continue;
      const what =
        back.state === 'gone' ? 'is no longer in its DingTalk folder' : 'came back damaged from DingTalk';
      const alert = {
        ...{ siteId: c.siteId, ref: copyAlertRef(c.fileId, back.state), level: 'P2' as const },
        title: `${c.name.slice(0, 150)}: ${what}; OCS keeps its copy — check the folder (D-97)`,
      };
      await kernel.execute(raiseAlert, actor, { alerts: [alert] }, 'system');
    } catch {
      run.errors++;
      inARow++;
    }
  }
  return run;
}
