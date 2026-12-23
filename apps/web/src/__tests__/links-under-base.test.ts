// OCS runs under a path (/ocs on the pilot). A plain <a href="/…"> leaves it and opens another site's page; `fetch` is
// patched (base-path.ts), links are not. Inside OCS use <Link> or pageHref(), for a download withBase().
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';

const root = join(import.meta.dirname, '..');
const sources = readdirSync(root, { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.tsx'));

it('no link starts at the root of the server', () => {
  expect(sources.length).toBeGreaterThan(50);
  const bare = sources.filter((f) =>
    // withBase() leaves a page as it is, so a page in it is as lost as a plain one.
    /<a\b[^>]*?\bhref=(?:\{\s*)?["'`]\/|withBase\(\s*["'`]\/(?!api\b|mcp\b|\.well-known)/.test(
      readFileSync(join(root, f), 'utf8'),
    ),
  );
  expect(bare).toEqual([]);
});
