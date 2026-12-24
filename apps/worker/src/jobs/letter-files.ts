// D-95: the files of a letter are kept before the letter is recorded. Each must be of a type OCS accepts by its name and its
// first bytes, and pass the virus scan (03 §7); of any other the letter keeps the name. The key holds the letter and the
// content, so a letter read again finds its files in place. Nothing here is logged but numbers.
import { createHash } from 'node:crypto';
import { filePolicy, kindOfFile } from '@ocs/core/files';
import type { MailboxLetter } from '../adapters/case-mailbox/index.ts';
import type { FileScanner } from '../adapters/file-scanner/index.ts';
import type { ObjectStore } from '../adapters/object-store/index.ts';

const sha256 = (data: Uint8Array | string) => createHash('sha256').update(data).digest('hex');

/** Written once; one that a stopped run left half written is written again. */
async function putOnce(store: ObjectStore, key: string, data: Uint8Array): Promise<void> {
  try {
    await store.put(key, data);
  } catch (error) {
    if ((error as { code?: unknown }).code !== 'EEXIST') throw error;
    if (sha256(await store.get(key)) === sha256(data)) return;
    await store.discard(key);
    await store.put(key, data);
  }
}

export type FileKeeper = ReturnType<typeof letterFileKeeper>;
export function letterFileKeeper(store: ObjectStore, scanner: FileScanner) {
  return async (letter: Pick<MailboxLetter, 'messageId' | 'attachmentNames' | 'files'>) => {
    const files = [];
    let left = 0;
    for (const { position, data } of letter.files) {
      const mimeType = kindOfFile(letter.attachmentNames[position] ?? '', data);
      // A scanner or a disk that does not answer never holds up the letter: its files come when it is read again.
      const clean =
        mimeType !== undefined &&
        data.byteLength <= filePolicy.maxBytes &&
        (await scanner.isClean(data).catch(() => false));
      const objectKey = `mail/${sha256(letter.messageId)}/${String(position)}-${sha256(data)}`;
      if (
        clean &&
        (await putOnce(store, objectKey, data).then(
          () => true,
          () => false,
        ))
      )
        files.push({ position, objectKey, sha256: sha256(data), sizeBytes: data.byteLength, mimeType });
      else left += 1;
    }
    return { files, left };
  };
}
