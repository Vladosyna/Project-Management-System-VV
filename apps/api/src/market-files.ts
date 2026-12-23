// MI-5: receiving a photo or file from the market over HTTP (03-engineering-rules §7). Its type is read from the file
// itself, a virus scan comes first, then the bytes go to the deployment's object storage under a key OCS makes, and the
// record through forms.marketFile.add. A refused file leaves nothing in the store.
import { createHash, randomUUID } from 'node:crypto';
import type { Actor } from '@ocs/contracts';
import { kindOfFile } from '@ocs/core/files';
import { addMarketFile, marketFilePolicy } from '@ocs/core/forms';
import { sendVisitFile, visitFilePolicy } from '@ocs/core/installers';
import type { Kernel } from '@ocs/core/kernel';
import type { FileScanner } from './file-scanner.ts';
import type { ObjectStore } from './object-store.ts';

/** Both are needed: without them the market's page offers no files. */
export interface MarketFileStore {
  readonly store: ObjectStore;
  readonly scanner: FileScanner;
}

interface KeptFile {
  readonly objectKey: string;
  readonly sha256: string;
  readonly sizeBytes: number;
  readonly mimeType: string;
  readonly originalName: string;
}

async function receive<T>(
  { store, scanner }: MarketFileStore,
  file: File,
  to: { folder: 'market' | 'visit'; maxBytes: number; record: (kept: KeptFile) => Promise<T> },
) {
  if (file.size > to.maxBytes) return { status: 413 as const, body: { error: 'too_big' } };
  const data = new Uint8Array(await file.arrayBuffer());
  const mimeType = kindOfFile(file.name, data);
  if (!mimeType) return { status: 415 as const, body: { error: 'type' } };
  if (!(await scanner.isClean(data))) return { status: 422 as const, body: { error: 'virus' } };
  const objectKey = `${to.folder}/${randomUUID()}`;
  await store.put(objectKey, data);
  try {
    const kept = {
      objectKey,
      sha256: createHash('sha256').update(data).digest('hex'),
      sizeBytes: data.byteLength,
      mimeType,
      originalName: file.name.slice(-255),
    };
    return { status: 201 as const, body: await to.record(kept) };
  } catch (e) {
    await store.discard(objectKey);
    throw e;
  }
}

const invalid = { status: 400 as const, body: { error: 'invalid' } };

export async function receiveMarketFile(
  kernel: Kernel,
  files: MarketFileStore,
  actor: Actor,
  requestId: string,
  form: FormData,
) {
  const [file, field] = [form.get('file'), form.get('field')];
  if (!(file instanceof File) || typeof field !== 'string') return invalid;
  return receive(files, file, {
    folder: 'market',
    maxBytes: marketFilePolicy.maxBytes,
    record: (kept) => kernel.execute(addMarketFile, actor, { ...kept, requestId, field }, 'web'),
  });
}

/** PC AC4: a photo or paper an installer sends for its own job, received the same way. */
export async function receiveVisitFile(
  kernel: Kernel,
  files: MarketFileStore,
  actor: Actor,
  jobId: string,
  form: FormData,
) {
  const file = form.get('file');
  if (!(file instanceof File)) return invalid;
  return receive(files, file, {
    folder: 'visit',
    maxBytes: visitFilePolicy.maxBytes,
    record: (kept) => kernel.execute(sendVisitFile, actor, { ...kept, jobId }, 'web'),
  });
}
