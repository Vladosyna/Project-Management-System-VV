// Worker-side read of the EU file store (D-46 (2)): the same directory and key rules as the API's local object store
// (apps/api/src/object-store.ts). Keys come from OCS records, never from a request; anything else is refused.
import { readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';

const KEY = /^[a-z0-9][a-z0-9/-]{0,199}$/;

export function localObjectReader(root: string): (key: string) => Promise<Uint8Array> {
  const base = resolve(root);
  return async (key) => {
    if (!KEY.test(key) || key.includes('..')) throw new Error('invalid object key');
    return new Uint8Array(await readFile(join(base, key)));
  };
}
