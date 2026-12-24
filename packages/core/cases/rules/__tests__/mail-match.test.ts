// case-rules "Mail in", D-08.
import { expect, it } from 'vitest';
import { taggedCase, threadOfLetter } from '../mail-match.ts';

it('one case tag in the subject names the case; none or two different ones do not', () => {
  expect(taggedCase('RE: [CS-0412] No data since Monday')).toBe(412);
  expect(taggedCase('Fwd: [cs-0412] RE: [CS-0412] No data')).toBe(412);
  expect(taggedCase('CS-0412 without brackets')).toBeNull();
  expect(taggedCase('[CS-0412] and [CS-0413]')).toBeNull();
});

it('a letter belongs to the thread of the letter it answers', () => {
  const known = new Map([
    ['<a>', '<a>'],
    ['<b>', '<a>'],
  ]);
  expect(threadOfLetter({ messageId: '<c>', references: ['<cut-off>', '<b>'] }, known)).toBe('<a>');
  expect(threadOfLetter({ messageId: '<c>', references: ['<x>', '<y>'] }, known)).toBe('<x>');
  expect(threadOfLetter({ messageId: '<c>', references: [] }, known)).toBe('<c>');
});
