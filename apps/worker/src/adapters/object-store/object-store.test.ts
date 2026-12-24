import { mkdtemp, mkdir, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { localObjectStore } from './index.ts';

describe('localObjectStore', () => {
  it('reads a stored object and refuses keys outside the store', async () => {
    const root = await mkdtemp(join(tmpdir(), 'ocs-files-'));
    await mkdir(join(root, 'a1'), { recursive: true });
    await writeFile(join(root, 'a1/f1'), 'hello');
    const read = (key: string) => localObjectStore(root).get(key);
    expect(new TextDecoder().decode(await read('a1/f1'))).toBe('hello');
    await expect(read('../etc/passwd')).rejects.toThrow('invalid object key');
    await expect(read('a1/../../x')).rejects.toThrow('invalid object key');
  });
});
