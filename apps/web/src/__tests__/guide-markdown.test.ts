// The guide in OCS: every chapter as it is written is understood, and every link and picture in it leads somewhere.
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { expect, it } from 'vitest';
import { blocksOf } from '../guide-markdown.tsx';

const DIR = path.resolve(import.meta.dirname, '../../../../docs/guide');
const read = (f: string) => readFileSync(path.join(DIR, f), 'utf8');
const files = readdirSync(DIR).filter((f) => f.endsWith('.md'));

it('reads headings, lists, tables, pictures and text', () => {
  const text =
    '# 1. A title\n\nTwo\nlines\n\n- a\n- b\n\n1. c\n\n| A | B |\n|---|---|\n| x | y |\n\n![P](img/p.jpg)';
  expect(blocksOf(text)).toEqual([
    { kind: 'heading', level: 1, text: '1. A title', id: '1-a-title' },
    { kind: 'paragraph', text: 'Two lines' },
    { kind: 'list', ordered: false, items: ['a', 'b'] },
    { kind: 'list', ordered: true, items: ['c'] },
    { kind: 'table', head: ['A', 'B'], rows: [['x', 'y']] },
    { kind: 'picture', alt: 'P', file: 'p.jpg' },
  ]);
});

it.each(files)('%s: nothing left as raw text, pictures and links exist', (file) => {
  const blocks = blocksOf(read(file));
  const pictures = readdirSync(path.join(DIR, 'img'));
  for (const b of blocks) {
    if (b.kind === 'picture') expect(pictures).toContain(b.file);
    if (b.kind === 'paragraph') expect(b.text).not.toMatch(/^(#|\||!\[|- )|\n/);
    if (b.kind === 'table') for (const r of b.rows) expect(r).toHaveLength(b.head.length);
  }
  for (const [, to = '', hash] of read(file).matchAll(/\]\(([^)#]+\.md)(?:#([^)]+))?\)/g)) {
    expect(files).toContain(to);
    if (hash) expect(blocksOf(read(to)).map((b) => (b.kind === 'heading' ? b.id : ''))).toContain(hash);
  }
});
