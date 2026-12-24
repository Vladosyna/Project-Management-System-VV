// D-95: which files of a letter are kept, and that reading a letter again changes nothing. Invented files only.
import { mkdtemp, readdir, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { localObjectStore } from '../../adapters/object-store/index.ts';
import { letterFileKeeper } from '../letter-files.ts';

const pdf = new TextEncoder().encode('%PDF-1.7 a plan');
const letter = (files: Record<string, Uint8Array>) => ({
  messageId: '<one@x>',
  attachmentNames: Object.keys(files),
  files: Object.values(files).map((data, position) => ({ position, data })),
});
const root = () => mkdtemp(join(tmpdir(), 'ocs-letter-files-'));
const clean = { isClean: () => Promise.resolve(true) };

it('keeps what has an accepted type and is clean; a program with a false name is left', async () => {
  const store = localObjectStore(await root());
  const asked: number[] = [];
  const scanner = {
    isClean: (data: Uint8Array) => {
      asked.push(data.byteLength);
      return Promise.resolve(asked.length === 1);
    },
  };
  const bad = new TextEncoder().encode('%PDF-1.7 bad');
  const files = { 'plan.pdf': pdf, 'bad.pdf': bad, 'photo.jpg': pdf, 'run.exe': pdf };
  const r = await letterFileKeeper(store, scanner)(letter(files));
  expect(r).toMatchObject({ files: [{ position: 0, mimeType: 'application/pdf', sizeBytes: 15 }], left: 3 });
  expect(asked).toHaveLength(2);
  expect(await store.get(r.files[0]?.objectKey ?? '')).toEqual(pdf);
});

it('a letter read again finds its file; a half written one is mended', async () => {
  const dir = await root();
  const keep = letterFileKeeper(localObjectStore(dir), clean);
  const first = await keep(letter({ 'plan.pdf': pdf }));
  expect(await keep(letter({ 'plan.pdf': pdf }))).toEqual(first);
  const key = first.files[0]?.objectKey ?? '';
  await writeFile(join(dir, key), '%PDF');
  expect(await keep(letter({ 'plan.pdf': pdf }))).toEqual(first);
  expect(await localObjectStore(dir).get(key)).toEqual(pdf);
  expect(await readdir(join(dir, 'mail'))).toHaveLength(1);
});

it('no answer from the scanner or the disk: the letter goes on without the file', async () => {
  const silent = { isClean: () => Promise.reject(new Error('away')) };
  const full = { ...localObjectStore(await root()), put: () => Promise.reject(new Error('full')) };
  const one = letter({ 'plan.pdf': pdf });
  expect(await letterFileKeeper(localObjectStore(await root()), silent)(one)).toEqual({ files: [], left: 1 });
  expect(await letterFileKeeper(full, clean)(one)).toEqual({ files: [], left: 1 });
});
