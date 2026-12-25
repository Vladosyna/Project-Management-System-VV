// The production build reads the options of import.meta.glob from the source text and ignores a spread in them; the dev
// server does not. The pictures of the guide were broken on the pilot that way while every browser test passed.
import { globSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { expect, it } from 'vitest';

const SRC = path.resolve(import.meta.dirname, '..');

it('every import.meta.glob has its options written out, without a spread', () => {
  const calls = globSync('**/*.{ts,tsx}', { cwd: SRC })
    .filter((f) => !f.includes('__tests__'))
    .flatMap((f) => readFileSync(path.join(SRC, f), 'utf8').match(/import\.meta\.glob[^;]*;/g) ?? []);
  expect(calls.length).toBeGreaterThan(0);
  expect(calls.filter((c) => c.includes('...'))).toEqual([]);
});
