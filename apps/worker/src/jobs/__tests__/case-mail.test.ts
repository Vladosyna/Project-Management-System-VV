// E7 AC1: every letter once, one bad letter does not hold up the others, nothing is lost when the database is away.
import { expect, it } from 'vitest';
import { fakeCaseMailbox, type MailboxLetter } from '../../adapters/case-mailbox/index.ts';
import { caseMailJob } from '../case-mail.ts';

const letter = (n: number): MailboxLetter => ({
  ...{ messageId: `<${String(n)}@x>`, references: [], direction: 'in', subject: `Letter ${String(n)}` },
  ...{ fromAddress: 'person@client-a.example', fromName: null, body: 'Text', attachmentNames: [], files: [] },
  sentAt: '2026-12-22T09:00:00.000Z',
});
const kernelThat = (refuses: (ids: string[]) => boolean) => {
  const taken: string[] = [];
  const execute = (_c: unknown, actor: unknown, input: { letters: MailboxLetter[] }) => {
    expect(actor).toMatchObject({ kind: 'system', via: 'case-mail' });
    const ids = input.letters.map((l) => l.messageId);
    if (refuses(ids)) return Promise.reject(new Error('refused'));
    taken.push(...ids);
    return Promise.resolve({ linked: 0, inbox: ids.length, repeated: 0, files: 0 });
  };
  return { taken, kernel: { execute } as unknown as Parameters<typeof caseMailJob>[0] };
};

it('goes on where it stopped; a bad letter is counted and left out', async () => {
  const { taken, kernel } = kernelThat((ids) => ids.includes('<2@x>'));
  const run = caseMailJob(kernel, fakeCaseMailbox([1, 2, 3, 4].map(letter), 3));
  expect(await run()).toEqual({ linked: 0, inbox: 2, repeated: 0, failed: 1, files: 0, filesLeft: 0 });
  expect(await run()).toMatchObject({ inbox: 1, failed: 0 });
  expect(await run()).toMatchObject({ inbox: 0, failed: 0 });
  expect(taken).toEqual(['<1@x>', '<3@x>', '<4@x>']);
});

it('reads the same letters again when none could be kept', async () => {
  let away = true;
  const { taken, kernel } = kernelThat(() => away);
  const run = caseMailJob(kernel, fakeCaseMailbox([1, 2].map(letter)));
  await expect(run()).rejects.toThrow('refused');
  away = false;
  expect(await run()).toMatchObject({ inbox: 2, failed: 0 });
  expect(taken).toEqual(['<1@x>', '<2@x>']);
});

it('the files of a letter are kept before it is recorded, and what was not kept is counted (D-95)', async () => {
  const { taken, kernel } = kernelThat(() => false);
  const kept = {
    position: 0,
    objectKey: 'mail/x',
    sha256: 'x',
    sizeBytes: 3,
    mimeType: 'image/png' as const,
  };
  const keep = () => {
    expect(taken).toEqual([]);
    return Promise.resolve({ files: [kept], left: 2 });
  };
  const run = caseMailJob(kernel, fakeCaseMailbox([letter(1)]), keep);
  expect(await run()).toMatchObject({ inbox: 1, filesLeft: 2 });
  expect(taken).toEqual(['<1@x>']);
});
