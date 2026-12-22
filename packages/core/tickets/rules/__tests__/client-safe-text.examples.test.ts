// D-65 (3) — invented names and figures only.
import { expect, it } from 'vitest';
import { unsafeText } from '../client-safe-text.ts';

it.each([
  ['The device is online again. Please check the counts.', []],
  ['Sensor 3 of 12 was replaced, SN 0000123456.', []],
  ['Example Installers will come on Monday.', ['installer']],
  ['example installers, again', ['installer']],
  ['The visit costs €120', ['price']],
  ['The visit costs 120.00 EUR', ['price']],
  ['The visit costs 120EUR', ['price']],
  ['Example-Installers will come', ['installer']],
  ['Meet @ 10. Thanks', []],
  ['Write to person@example.com', ['email']],
  ['We are in Europe 24 hours a day.', []],
])('%s', (text, found) => {
  expect(unsafeText(text, ['Example Installers', 'Euro', ' '])).toEqual(found);
});
