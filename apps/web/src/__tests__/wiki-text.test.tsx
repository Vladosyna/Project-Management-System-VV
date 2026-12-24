// D-96: the text of an article as people and agents write it: lists under their line, links by title, no foreign addresses.
import { expect, it } from 'vitest';
import { inline } from '../guide-markdown.tsx';
import { changedLines } from '../wiki-editor.tsx';
import { wikiBlocks } from '../wiki.tsx';

it('a list or a table right under its line, and bullets with a star, are read', () => {
  expect(wikiBlocks('You need:\n* a ladder\n* a level\n\nTable:\n| A |\n|---|\n| x |')).toEqual([
    { kind: 'paragraph', text: 'You need:' },
    { kind: 'list', ordered: false, items: ['a ladder', 'a level'] },
    { kind: 'paragraph', text: 'Table:' },
    { kind: 'table', head: ['A'], rows: [['x']] },
  ]);
  expect(wikiBlocks('- one\n  goes on\n- two')).toEqual([
    { kind: 'list', ordered: false, items: ['one   goes on', 'two'] },
  ]);
});

it('a picture right under a line is a picture', () => {
  expect(wikiBlocks('Look:\n![Beam](img/x)\nDone')).toEqual([
    { kind: 'paragraph', text: 'Look:' },
    { kind: 'picture', alt: 'Beam', file: 'x' },
    { kind: 'paragraph', text: 'Done' },
  ]);
});

it('[[Title]] and [[Title|words]] are links of the wiki', () => {
  const seen: unknown[] = [];
  void inline('See [[Mounting]] or [[ Cables |the **cable** page]].', (href, text) => {
    seen.push([href, text]);
    return null;
  });
  expect(seen).toEqual([
    ['wiki:Mounting', 'Mounting'],
    ['wiki:Cables', 'the **cable** page'],
  ]);
});

it('says which lines a version took out and put in', () => {
  expect(changedLines('One\nTwo\n\nThree', 'One\nTwo and a half\n\nThree\nFour')).toEqual([
    { gone: true, line: 'Two' },
    { gone: false, line: 'Two and a half' },
    { gone: false, line: 'Four' },
  ]);
  expect(changedLines('', 'First')).toEqual([{ gone: false, line: 'First' }]);
});
