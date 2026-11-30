// E10 AC2 (D-20, SOP-DEL-04 §4): credentials found in an import source are dropped, never stored or printed. A cell that
// names a password, PIN, token, API key or secret followed by ":" "=" or "is" is replaced as a whole; the report lists
// only where it was (sheet, row, column), never the value.
const MARKERS = [
  'password',
  'passwort',
  'passwd',
  'pwd',
  'pass',
  'pin',
  'token',
  'api key',
  'apikey',
  'secret',
  '密码',
  '口令',
];
const SEPARATORS = [':', '=', '：', 'is '];
const isLetter = (ch: string | undefined) => ch !== undefined && /\p{L}/u.test(ch);

export const REMOVED = '[credential removed]';

/** True when the text names a credential marker, as a word, followed by a separator (e.g. "pwd: …", "Password = …"). */
export function hasCredential(text: string): boolean {
  const lower = text.toLowerCase();
  for (const m of MARKERS) {
    for (let at = lower.indexOf(m); at !== -1; at = lower.indexOf(m, at + 1)) {
      if (isLetter(lower[at - 1]) && /[a-z]/.test(m)) continue;
      const rest = lower.slice(at + m.length).trimStart();
      if (SEPARATORS.some((s) => rest.startsWith(s))) return true;
    }
  }
  return false;
}

export function scrub(text: string): { text: string; removed: boolean } {
  return hasCredential(text) ? { text: REMOVED, removed: true } : { text, removed: false };
}
