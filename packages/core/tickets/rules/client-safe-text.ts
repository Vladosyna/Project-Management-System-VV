// D-65 (3), contract platform-tickets-api.md §5 — what a comment on a platform ticket may not contain, because the
// client reads it: installer names (CLAUDE.md rule 5), prices, e-mail addresses. A help for the person who presses Send,
// not a replacement for reading the preview.
export type Unsafe = 'installer' | 'price' | 'email';

const CURRENCIES = new Set(['€', '£', '$', '¥', 'eur', 'gbp', 'usd', 'pln', 'cny', 'rmb', 'chf']);
/** Words, numbers and currency signs in order, so "€120", "120.00 EUR" and "120EUR" read the same. */
const parts = (text: string): string[] => text.toLowerCase().match(/\p{L}+|\p{N}+|[€£$¥]/gu) ?? [];
const isNumber = (part: string | undefined) => part !== undefined && part >= '0' && part < ':';
/** Whole words only: a short installer name inside another word is not that installer. */
const asWords = (text: string) => ` ${parts(text).join(' ')} `;

export function unsafeText(text: string, installerNames: readonly string[]): Unsafe[] {
  const words = parts(text);
  const found: Unsafe[] = [];
  if (installerNames.some((n) => parts(n).length > 0 && asWords(text).includes(asWords(n))))
    found.push('installer');
  if (words.some((w, i) => CURRENCIES.has(w) && (isNumber(words[i - 1]) || isNumber(words[i + 1]))))
    found.push('price');
  if (text.split(/\s+/).some((w) => w.indexOf('@') > 0 && w.lastIndexOf('.') > w.indexOf('@') + 1))
    found.push('email');
  return found;
}
