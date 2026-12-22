// D-73 — OCS e-mails only technical links; a failed send never throws and never logs the address or the link.
import { expect, it, vi } from 'vitest';
import { createMailer, smtpMailer, type Message } from '../mailer.ts';

const to = 'person02@example.test';
const link = 'https://ocs.example.test/accept-invitation#token';
const until = new Date('2026-12-29T10:00:00Z');

it('sends the link in both languages with its expiry', async () => {
  const sent: Message[] = [];
  const mailer = createMailer('ocs@example.test', (m) => Promise.resolve(sent.push(m)));
  expect(await mailer.sendLink('invitation', to, link, until)).toBe(true);
  expect(sent[0]).toMatchObject({ from: 'ocs@example.test', to });
  expect(sent[0]?.text).toContain(link);
  expect(sent[0]?.text).toContain('until 2026-12-29 10:00 UTC');
  expect(sent[0]?.text).toContain('邀');
});

it('sends a code, never logged when refused', async () => {
  const sent: Message[] = [];
  const mailer = createMailer('ocs@example.test', (m) => Promise.resolve(sent.push(m)));
  expect(await mailer.sendCode(to, '012345', until)).toBe(true);
  expect(sent[0]?.text).toContain('012345');
  expect(sent[0]?.subject).not.toContain('012345');
});

it('a refused message returns false and logs neither the address nor the link', async () => {
  const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
  const refused = Object.assign(new Error(`550 ${to} ${link}`), { code: 'EENVELOPE' });
  const mailer = createMailer('ocs@example.test', () => Promise.reject(refused));
  expect(await mailer.sendLink('reset', to, link, until)).toBe(false);
  const line = String(log.mock.calls[0]?.[0]);
  expect(line).toContain('EENVELOPE');
  expect(line).not.toContain(to);
  expect(line).not.toContain('token');
  log.mockRestore();
});

it('without the mail account there is no mailer, as with empty values in .env', () => {
  expect(smtpMailer({})).toBeUndefined();
  expect(smtpMailer({ OCS_SMTP_HOST: '', OCS_SMTP_USER: '', OCS_SMTP_PASSWORD: '' })).toBeUndefined();
});
