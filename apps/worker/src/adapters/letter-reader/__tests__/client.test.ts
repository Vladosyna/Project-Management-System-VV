// The model's client: what is sent and where, what comes back, retries, and that no text or key ends up in an error.
import { STATUS_TARGETS } from '@ocs/core/cases';
import { expect, it } from 'vitest';
import { createLetterReader, type Usage } from '../client.ts';
import { finding } from '../port.ts';

const config = { baseUrl: 'https://ai.example.com/v1/', model: 'model-a', apiKey: 'test-key' };
const question = {
  letter: { subject: 'Store', body: 'The secret text', sentAt: '2026-12-23T10:00:00Z' },
  stores: [{ projectId: 'CLIENTA-ES-MAD-001', name: 'Store', city: 'Madrid' }],
  ...{ openCases: [], openTasks: [], emptyFields: [] },
};
const answer = (content: string, finish_reason = 'stop') => ({
  choices: [{ finish_reason, message: { content } }],
  usage: { prompt_tokens: 900, completion_tokens: 30 },
});
interface Sent {
  model: string;
  response_format: unknown;
  messages: { role: string; content: string }[];
}
function scripted(responses: { status: number; body?: unknown; throws?: boolean }[]) {
  const calls: { url: string; headers: { authorization?: string }; sent: Sent }[] = [];
  const used: Usage[] = [];
  const reader = createLetterReader(config, {
    sleep: () => Promise.resolve(),
    onUsage: (u) => used.push(u),
    fetch: (url, init) => {
      calls.push({ url, headers: init.headers, sent: JSON.parse(init.body) as Sent });
      const next = responses.shift();
      if (!next || next.throws) return Promise.reject(new Error('ECONNRESET The secret text'));
      return Promise.resolve({ status: next.status, json: () => Promise.resolve(next.body) });
    },
  });
  return { reader, calls, used };
}

it('asks one question with the rules first, the key in a header, and gives the answer back', async () => {
  const { reader, calls, used } = scripted([{ status: 200, body: answer('{"findings":[]}') }]);
  expect(await reader.read(question)).toEqual({ findings: [] });
  const [call] = calls;
  expect(call?.url).toBe('https://ai.example.com/v1/chat/completions');
  expect(call?.headers.authorization).toBe('Bearer test-key');
  expect(call?.sent).toMatchObject({ model: 'model-a', response_format: { type: 'json_object' } });
  expect(call?.sent.messages.map((m) => m.role)).toEqual(['system', 'user']);
  expect(JSON.parse(call?.sent.messages[1]?.content ?? '')).toEqual(question);
  expect(used).toEqual([{ model: 'model-a', tokensIn: 900, tokensOut: 30 }]);
});

it('sends the files of a letter up to a common length', async () => {
  const { reader, calls } = scripted([{ status: 200, body: answer('{"findings":[]}') }]);
  const files = ['a', 'b', 'c'].map((name) => ({ name, text: name.repeat(20_000) }));
  await reader.read({ ...question, letter: { ...question.letter, files } });
  const sent = JSON.parse(calls[0]?.sent.messages[1]?.content ?? '') as {
    letter: { files: { name: string; text: string }[] };
  };
  expect(sent.letter.files.map((f) => [f.name, f.text.length])).toEqual([
    ['a', 20_000],
    ['b', 10_000],
  ]);
});

it('names every kind and every case status OCS accepts, so rules and check cannot drift apart', async () => {
  const { reader, calls } = scripted([{ status: 200, body: answer('{"findings":[]}') }]);
  await reader.read(question);
  const rules = calls[0]?.sent.messages[0]?.content ?? '';
  for (const kind of finding.options.map((o) => o.shape.kind.value))
    expect(rules).toContain(`"kind":"${kind}"`);
  for (const status of STATUS_TARGETS) expect(rules).toContain(`"${status}"`);
  expect(rules).not.toContain('STATUSES');
});

it('tries again when the provider is busy, not when it refuses', async () => {
  const busy = scripted([{ status: 429 }, { status: 0, throws: true }, { status: 200, body: answer('{}') }]);
  expect(await busy.reader.read(question)).toEqual({});
  const refused = scripted([{ status: 401 }]);
  await expect(refused.reader.read(question)).rejects.toThrow('HTTP 401');
  expect(refused.calls).toHaveLength(1);
});

it('refuses half an answer and another format, and never puts the text into the error', async () => {
  const errors = await Promise.all(
    [
      [{ status: 200, body: answer('{"findings":[', 'length') }],
      [{ status: 200, body: answer('The secret text') }],
      [{ status: 200, body: { error: 'The secret text' } }],
      [{ status: 0, throws: true }],
    ].map((r) =>
      scripted(r)
        .reader.read(question)
        .then(String, (e: unknown) => (e as Error).message),
    ),
  );
  expect(errors).toEqual([
    'the AI answer is not complete (length)',
    'the AI answer is no JSON',
    'the AI provider answered in another format',
    'the AI provider did not answer',
  ]);
});

it('does not send a letter over an open connection', () => {
  expect(() => createLetterReader({ ...config, baseUrl: 'http://ai.example.com' })).toThrow('https://');
});
