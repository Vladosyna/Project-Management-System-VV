// The model behind the central agent (D-93): any provider that speaks the chat completions format, chosen by address, model
// and key from the secret store. One question, one answer: no tools, no memory. The key goes in a header and neither the text
// nor the answer is logged or put into an error; a person's letter stays in OCS.
import { STATUS_TARGETS } from '@ocs/core/cases';
import { z } from 'zod';
import { INSTRUCTIONS } from './instructions.ts';
import type { LetterReader } from './port.ts';

/** `away`: no answer was given at all, so the text itself is not what is wrong. */
export class ReaderError extends Error {
  readonly away: boolean;
  constructor(message: string, away = false) {
    super(message);
    this.away = away;
  }
}

const Answer = z.object({
  choices: z
    .array(z.object({ finish_reason: z.string().nullish(), message: z.object({ content: z.string() }) }))
    .min(1),
  usage: z.object({ prompt_tokens: z.number(), completion_tokens: z.number() }).optional(),
});
export type Fetch = (
  url: string,
  init: { method: string; headers: Record<string, string>; body: string; signal: AbortSignal },
) => Promise<{ status: number; json(): Promise<unknown> }>;
export interface Usage {
  readonly model: string;
  readonly tokensIn: number;
  readonly tokensOut: number;
}

/** A long thread of quoted letters is cut: the new text comes first. */
const BODY_MAX = 20_000;
/** For the files of a letter together. */
const FILES_MAX = 30_000;
const TIMEOUT_MS = 90_000;

export function createLetterReader(
  config: { baseUrl: string; model: string; apiKey: string },
  options: {
    fetch?: Fetch;
    attempts?: number;
    sleep?: (ms: number) => Promise<void>;
    onUsage?: (usage: Usage) => void;
  } = {},
): LetterReader {
  if (!config.baseUrl.startsWith('https://'))
    throw new ReaderError('the AI address must start with https://');
  const doFetch: Fetch = options.fetch ?? globalThis.fetch;
  const attempts = options.attempts ?? 3;
  const sleep = options.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const url = `${config.baseUrl.replace(/\/+$/, '')}/chat/completions`;
  const system = INSTRUCTIONS.replace('STATUSES', STATUS_TARGETS.map((s) => `"${s}"`).join('|'));
  return {
    async read({ letter, ...known }) {
      // The lists first: they are the same for every letter of a run, which providers bill at less.
      let left = FILES_MAX;
      const files = (letter.files ?? []).flatMap((f) => {
        const text = f.text.slice(0, left);
        left -= text.length;
        return text ? [{ name: f.name, text }] : [];
      });
      const text = { ...letter, body: letter.body.slice(0, BODY_MAX), ...(files.length > 0 && { files }) };
      const question = { ...known, letter: text };
      const body = JSON.stringify({
        model: config.model,
        messages: [
          { role: 'system', content: system },
          { role: 'user', content: JSON.stringify(question) },
        ],
        response_format: { type: 'json_object' },
      });
      const headers = { authorization: `Bearer ${config.apiKey}`, 'content-type': 'application/json' };
      for (let attempt = 1; ; attempt++) {
        let res;
        try {
          res = await doFetch(url, {
            method: 'POST',
            headers,
            body,
            signal: AbortSignal.timeout(TIMEOUT_MS),
          });
        } catch {
          if (attempt >= attempts) throw new ReaderError('the AI provider did not answer', true);
          await sleep(1000 * 2 ** attempt);
          continue;
        }
        if ((res.status === 429 || res.status >= 500) && attempt < attempts) {
          await sleep(1000 * 2 ** attempt);
          continue;
        }
        if (res.status !== 200)
          throw new ReaderError(`the AI provider answered HTTP ${String(res.status)}`, true);
        const answer = Answer.safeParse(await res.json());
        const choice = answer.data?.choices[0];
        if (!choice) throw new ReaderError('the AI provider answered in another format');
        const usage = answer.data?.usage;
        if (usage)
          options.onUsage?.({
            model: config.model,
            tokensIn: usage.prompt_tokens,
            tokensOut: usage.completion_tokens,
          });
        if (choice.finish_reason && choice.finish_reason !== 'stop')
          throw new ReaderError(`the AI answer is not complete (${choice.finish_reason.slice(0, 40)})`);
        try {
          return JSON.parse(choice.message.content) as unknown;
        } catch {
          throw new ReaderError('the AI answer is no JSON');
        }
      }
    },
  };
}
