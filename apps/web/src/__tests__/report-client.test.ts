import { expect, it } from 'vitest';
import { firstClient } from '../report-client.ts';

it('a report opens with the last client, or the only one; a choice always wins', () => {
  const [a, b] = [{ id: 'a' }, { id: 'b' }];
  expect(firstClient([a, b], null, 'b')).toBe('b');
  expect(firstClient([a, b], null, null)).toBe('');
  expect(firstClient([a], null, null)).toBe('a');
  // A client this person no longer sees is not opened.
  expect(firstClient([a, b], null, 'gone')).toBe('');
  expect(firstClient([a, b], 'a', 'b')).toBe('a');
  expect(firstClient([a], '', 'a')).toBe('');
});
