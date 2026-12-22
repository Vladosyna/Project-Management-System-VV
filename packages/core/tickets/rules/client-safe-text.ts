// D-65 (3), contract platform-tickets-api.md §5 — what a comment on a platform ticket may not contain, because the
// client reads it: installer names (CLAUDE.md rule 5), prices, e-mail addresses. A help for the person who presses Send,
// not a replacement for reading the preview.
export type Unsafe = 'installer' | 'price' | 'email';

const CURRENCY = String.raw`(?:€|£|\$|¥|\b(?:EUR|GBP|USD|PLN|CNY|RMB|CHF)\b)`;
const PRICE = new RegExp(String.raw`${CURRENCY}\s?\d|\d\s?${CURRENCY}`, 'i');
const EMAIL = /[^\s@]+@[^\s@]+\.[^\s@]+/;
const escape = (v: string) => v.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export function unsafeText(text: string, installerNames: readonly string[]): Unsafe[] {
  const names = installerNames.map((n) => n.trim()).filter((n) => n !== '');
  // Whole words only: a short installer name inside another word is not that installer.
  const named = names.some((n) =>
    new RegExp(String.raw`(?<![\p{L}\p{N}])${escape(n)}(?![\p{L}\p{N}])`, 'iu').test(text),
  );
  const found: Unsafe[] = [];
  if (named) found.push('installer');
  if (PRICE.test(text)) found.push('price');
  if (EMAIL.test(text)) found.push('email');
  return found;
}
