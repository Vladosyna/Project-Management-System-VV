// D-46 (1): receiving an attached file over HTTP. The bytes go to EU object storage under a key OCS makes; the record
// (owner, SOP-DEL-02 folder, SHA-256, size, type) goes through files.file.store, the one write path. If the command
// refuses the file, the stored object is discarded.
import { createHash, randomUUID } from 'node:crypto';
import type { Actor } from '@ocs/contracts';
import { mailFile } from '@ocs/core/cases';
import { kindOfFile, storedCopy, storeFile } from '@ocs/core/files';
import { addPicture, type wikiPicture, wikiPicturePolicy } from '@ocs/core/knowledge';
import type { Runtime } from '@ocs/core/runtime';
import type { DingtalkDrive, FileScanner, ObjectStore } from '../../worker/src/index.ts';
import { cachedFile, FileNotFetched } from './cached-file.ts';

/** The multipart fields besides the file itself; everything else is checked by the command. */
const FIELDS = ['ownerType', 'ownerId', 'sopFolder', 'arrivedVia', 'sourceRef', 'supersedesId'] as const;

export async function receiveFile(
  rt: Pick<Runtime, 'kernel'>,
  store: ObjectStore,
  actor: Actor,
  siteId: string,
  form: FormData,
  scanner?: FileScanner,
) {
  const file = form.get('file');
  if (!(file instanceof File))
    return { status: 400 as const, body: { error: 'a file is required (field "file")' } };
  const data = new Uint8Array(await file.arrayBuffer());
  // Security review (25 Dec): a file a person attaches may have come from anyone (a client's mail, a USB stick) and
  // goes on to DingTalk and to colleagues; with ClamAV set up (OCS_CLAMAV_HOST) it is scanned like the market's.
  if (scanner && !(await scanner.isClean(data))) return { status: 422 as const, body: { error: 'virus' } };
  const objectKey = `sites/${siteId.toLowerCase()}/${randomUUID()}`;
  const fields = Object.fromEntries(
    FIELDS.flatMap((k) => {
      const v = form.get(k);
      return typeof v === 'string' && v !== '' ? [[k, v]] : [];
    }),
  );
  const input = {
    ...fields,
    siteId,
    objectKey,
    sha256: createHash('sha256').update(data).digest('hex'),
    sizeBytes: data.byteLength,
    mimeType: file.type || 'application/octet-stream',
    originalName: file.name,
  };
  await store.put(objectKey, data);
  try {
    return { status: 201 as const, body: await rt.kernel.execute(storeFile, actor, input, 'web') };
  } catch (e) {
    await store.discard(objectKey);
    throw e;
  }
}

/** D-96: a picture for the wiki. What it is, is read from its first bytes, not from what the browser says. */
export async function receiveWikiPicture(
  rt: Pick<Runtime, 'kernel'>,
  store: ObjectStore,
  actor: Actor,
  form: FormData,
) {
  const file = form.get('file');
  if (!(file instanceof File)) return { status: 400 as const, body: { error: 'invalid' } };
  if (file.size > wikiPicturePolicy.maxBytes) return { status: 413 as const, body: { error: 'too_big' } };
  const data = new Uint8Array(await file.arrayBuffer());
  const mimeType = kindOfFile(file.name, data);
  if (mimeType !== 'image/jpeg' && mimeType !== 'image/png')
    return { status: 415 as const, body: { error: 'type' } };
  const objectKey = `wiki/${randomUUID()}`;
  await store.put(objectKey, data);
  try {
    const input = {
      ...{ objectKey, mimeType, sizeBytes: data.byteLength, name: file.name.slice(-255) },
      sha256: createHash('sha256').update(data).digest('hex'),
    };
    return { status: 201 as const, body: await rt.kernel.execute(addPicture, actor, input, 'web') };
  } catch (e) {
    await store.discard(objectKey);
    throw e;
  }
}

/** Shown in the browser; everything else is downloaded, so no file of someone else's runs on our address. */
const SHOWN = ['image/jpeg', 'image/png'];

/** The bytes of a stored file for a person who may see the project's files (files.storedCopy.read), or of a file that came
 * with a letter (cases.mailFile.read, D-95), or a picture of the wiki (D-96). */
export async function fileResponse(
  rt: Pick<Runtime, 'kernel'>,
  store: ObjectStore,
  actor: Actor,
  fileId: string,
  of: typeof storedCopy | typeof mailFile | typeof wikiPicture = storedCopy,
  drive?: DingtalkDrive,
): Promise<Response> {
  const file = await rt.kernel.read(of, actor, { fileId });
  const shown = SHOWN.includes(file.mimeType);
  // Only a project file can be in DingTalk; the files of letters and the wiki's pictures stay in OCS (D-97).
  let data;
  try {
    data =
      of === storedCopy
        ? await cachedFile(rt, store, drive, { ...file, fileId })
        : await store.get(file.objectKey);
  } catch (e) {
    if (e instanceof FileNotFetched) return Response.json({ error: 'dingtalk_unavailable' }, { status: 502 });
    throw e;
  }
  return new Response(data, {
    headers: {
      'content-type': shown ? file.mimeType : 'application/octet-stream',
      'content-disposition': `${shown ? 'inline' : 'attachment'}; filename*=UTF-8''${encodeURIComponent(file.name)}`,
      'x-content-type-options': 'nosniff',
      'content-security-policy': "default-src 'none'; sandbox",
      'cache-control': 'private, no-store',
    },
  });
}
