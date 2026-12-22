// MI-5: receiving a photo or file from the market over HTTP (03-engineering-rules §7). Its type is read from the file
// itself, a virus scan comes first, then the bytes go to the deployment's object storage under a key OCS makes, and the
// record through forms.marketFile.add. A refused file leaves nothing in the store.
import { createHash, randomUUID } from 'node:crypto';
import type { Actor } from '@ocs/contracts';
import { kindOfFile } from '@ocs/core/files';
import { addMarketFile, marketFilePolicy } from '@ocs/core/forms';
import type { Kernel } from '@ocs/core/kernel';
import type { FileScanner } from './file-scanner.ts';
import type { ObjectStore } from './object-store.ts';

/** Both are needed: without them the market's page offers no files. */
export interface MarketFileStore {
  readonly store: ObjectStore;
  readonly scanner: FileScanner;
}

export async function receiveMarketFile(
  kernel: Kernel,
  { store, scanner }: MarketFileStore,
  actor: Actor,
  requestId: string,
  form: FormData,
) {
  const [file, field] = [form.get('file'), form.get('field')];
  if (!(file instanceof File) || typeof field !== 'string')
    return { status: 400 as const, body: { error: 'invalid' } };
  if (file.size > marketFilePolicy.maxBytes) return { status: 413 as const, body: { error: 'too_big' } };
  const data = new Uint8Array(await file.arrayBuffer());
  const mimeType = kindOfFile(file.name, data);
  if (!mimeType) return { status: 415 as const, body: { error: 'type' } };
  if (!(await scanner.isClean(data))) return { status: 422 as const, body: { error: 'virus' } };
  const objectKey = `market/${randomUUID()}`;
  await store.put(objectKey, data);
  try {
    const input = {
      requestId,
      field,
      objectKey,
      sha256: createHash('sha256').update(data).digest('hex'),
      sizeBytes: data.byteLength,
      mimeType,
      originalName: file.name.slice(-255),
    };
    return { status: 201 as const, body: await kernel.execute(addMarketFile, actor, input, 'web') };
  } catch (e) {
    await store.discard(objectKey);
    throw e;
  }
}
