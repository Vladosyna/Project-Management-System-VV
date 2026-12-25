// CLAUDE.md §3 rule 5 — examples: an installer's name in a text for the client (invented names).
import { expect, it } from 'vitest';
import { partnerNamed } from '../partner-name.ts';

const names = ['Installer Company 01 S.L.', 'Montáž Nord Sp. z o.o.', 'ABC Ltd'];

it.each([
  ['Installer Company 01 will come on Monday', names[0]],
  ['ask INSTALLER  COMPANY 01, please', names[0]],
  ['The team (Montaz Nord) is on site.', names[1]],
  ['montáž-nord: two people', names[1]],
])('%s', (text, name) => {
  expect(partnerNamed(names, [text])).toBe(name);
});

it.each([
  'The installer will come on Monday',
  'Installer Company 011 is another one',
  'Our company 01 list',
  'ABC is too short to tell from an ordinary word',
  '',
])('not a name: %s', (text) => {
  expect(partnerNamed(names, [text])).toBeUndefined();
});
