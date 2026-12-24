// E7: a letter as it lies in the mailbox. Invented letters only.
import { expect, it } from 'vitest';
import { readLetter } from '../letter.ts';

const arrived = new Date('2026-12-22T09:01:00Z');
const read = (...lines: string[]) => readLetter(Buffer.from(lines.join('\r\n')), arrived, ['own.example']);

it('reads the text, the thread and the names of the files, never their content', async () => {
  const letter = await read(
    'From: "Person One" <Person@Client-A.example>',
    'To: cases@own.example',
    'Subject: =?UTF-8?B?W0NTLTAwMTJdIOaXoOaVsOaNrg==?=',
    'Message-ID: <b@client-a.example>',
    'References: <root@x> <a@own.example>',
    'In-Reply-To: <a@own.example>',
    'Date: Tue, 22 Dec 2026 10:00:00 +0100',
    'Content-Type: multipart/mixed; boundary=X',
    '',
    '--X',
    'Content-Type: text/plain; charset=utf-8',
    '',
    'No data since Monday',
    '--X',
    'Content-Type: image/jpeg; name="photo.jpg"',
    'Content-Disposition: attachment; filename="photo.jpg"',
    'Content-Transfer-Encoding: base64',
    '',
    'AAAA',
    '--X--',
  );
  expect(letter).toEqual({
    messageId: '<b@client-a.example>',
    references: ['<root@x>', '<a@own.example>'],
    direction: 'in',
    fromAddress: 'person@client-a.example',
    fromName: 'Person One',
    subject: '[CS-0012] 无数据',
    body: 'No data since Monday',
    attachmentNames: ['photo.jpg'],
    files: [],
    sentAt: '2026-12-22T09:00:00.000Z',
  });
});

it('HTML becomes text; our own people write out; a wrong clock and a missing id are mended', async () => {
  const lines = [
    'From: pm@own.example',
    'Date: Tue, 22 Dec 2037 10:00:00 +0000',
    'Content-Type: text/html',
    '',
    '<p>We <b>replaced</b> it</p><script>alert(1)</script>',
  ];
  const letter = await read(...lines);
  expect(letter).toMatchObject({ direction: 'out', subject: '', fromName: null, body: 'We replaced it' });
  expect(letter.sentAt).toBe(arrived.toISOString());
  expect(letter.messageId).toMatch(/^<[0-9a-f]{64}@no-message-id>$/);
  expect((await read(...lines)).messageId).toBe(letter.messageId);
});

it('a domain that only looks like ours is not ours', async () => {
  for (const from of ['a@own.example.evil.example', 'a@notown.example', '"pm@own.example" <a@evil.example>'])
    expect((await read(`From: ${from}`, '', 'x')).direction).toBe('in');
});

it('gives the files when asked, by their place among the names (D-95)', async () => {
  const lines = [
    'From: person@client-a.example',
    'Content-Type: multipart/mixed; boundary=X',
    '',
    ...['a.png', '', 'b.png'].flatMap((name) => [
      '--X',
      'Content-Type: image/png',
      `Content-Disposition: attachment${name ? `; filename="${name}"` : ''}`,
      'Content-Transfer-Encoding: base64',
      '',
      name === 'a.png' ? '' : 'AAAA',
    ]),
    '--X--',
  ];
  const letter = await readLetter(Buffer.from(lines.join('\r\n')), arrived, [], true);
  expect(letter.attachmentNames).toEqual(['a.png', 'b.png']);
  // The first came empty: only its name.
  expect(letter.files).toEqual([{ position: 1, data: Buffer.from([0, 0, 0]) }]);
});
