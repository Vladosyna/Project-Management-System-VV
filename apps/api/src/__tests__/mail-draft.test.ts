import { describe, expect, it } from 'vitest';
import { draftEml } from '../mail-draft.ts';

describe('mail draft — E7 AC4', () => {
  it('is an unsent message without a recipient; text never becomes a header', () => {
    const subject = '[CS-0001] Zähler in München zu niedrig, 客流偏低\r\nBcc: someone@example.com';
    const [head = '', body = ''] = draftEml({ subject, text: 'Hello,\nBcc: x\n'.repeat(12) }).split(
      '\r\n\r\n',
    );
    const lines = head.split('\r\n');
    expect(lines[0]).toBe('X-Unsent: 1');
    expect(head).not.toMatch(/^(To|Cc|Bcc|From):/im);
    expect(lines.every((l) => l.length <= 100)).toBe(true);
    const words = [...head.matchAll(/=\?UTF-8\?B\?([^?]+)\?=/g)];
    expect(words.every((w) => w[0].length <= 75)).toBe(true);
    expect(words.map((w) => Buffer.from(w[1] ?? '', 'base64').toString()).join('')).toBe(
      '[CS-0001] Zähler in München zu niedrig, 客流偏低 Bcc: someone@example.com',
    );
    expect(body.split('\r\n').every((l) => l.length <= 76)).toBe(true);
    expect(Buffer.from(body, 'base64').toString()).toBe('Hello,\r\nBcc: x\r\n'.repeat(12));
  });

  it('copies the case mailbox; an address of another shape is left out', () => {
    const head = (mailbox: string) => draftEml({ subject: 's', text: 't' }, mailbox).split('\r\n\r\n')[0];
    expect(head('cases@example.test')).toContain('\r\nCc: cases@example.test\r\n');
    expect(head('cases@example.test')).not.toMatch(/^(To|Bcc|From|In-Reply-To|References):/im);
    expect(head('a@b.test\r\nTo: x@example.test')).not.toMatch(/^(To|Cc):/im);
  });
});
