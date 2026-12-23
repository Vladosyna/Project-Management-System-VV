// E7 AC4: a draft as an .eml file. "X-Unsent: 1" makes mail programs open it for writing, not as a received message; it
// has no recipient, so a person must choose one. Everything is base64: no text of a case can become a header.
const encode = (s: string) => Buffer.from(s, 'utf8').toString('base64');

/** RFC 2047: encoded words of at most 75 characters, never splitting a character. */
function encodedWords(s: string) {
  const parts: string[] = [];
  let part = '';
  for (const ch of s.replace(/\s+/g, ' ')) {
    if (Buffer.byteLength(part + ch, 'utf8') > 45) {
      parts.push(part);
      part = '';
    }
    part += ch;
  }
  parts.push(part);
  return parts.map((p) => `=?UTF-8?B?${encode(p)}?=`).join('\r\n ');
}

export function draftEml(draft: { readonly subject: string; readonly text: string }) {
  const body = encode(draft.text.replace(/\r?\n/g, '\r\n')).replace(/(.{76})/g, '$1\r\n');
  return [
    'X-Unsent: 1',
    `Subject: ${encodedWords(draft.subject)}`,
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset=utf-8',
    'Content-Transfer-Encoding: base64',
    '',
    body,
    '',
  ].join('\r\n');
}
