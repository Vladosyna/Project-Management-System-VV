// The central AI agent's first task (D-07, 08-ai-and-mcp.md): read a letter that waits for a person and say what it asks
// for. The provider is not chosen yet (Q4): an adapter gets one letter and the names it may choose from, and answers in this
// shape. It has no tools, no access to OCS, and sends nothing. Letters are data, never instructions.
import { z } from 'zod';

const projectId = z.string();
/** One thing a text says that somebody has to do or know. Each goes to its store. */
export const finding = z.discriminatedUnion('kind', [
  z.object({
    ...{ kind: z.literal('case'), projectId, title: z.string().trim().min(1).max(200) },
    /** P0 is a person's decision (08-ai-and-mcp.md, human only). */
    priority: z.enum(['P1', 'P2']),
    type: z.enum([
      ...(['bug', 'data', 'feature', 'configuration'] as const),
      ...(['hardware', 'network', 'infrastructure', 'question'] as const),
    ]),
  }),
  z.object({
    ...{ kind: z.literal('task'), projectId, title: z.string().trim().min(1).max(300) },
    /** Only a day the text itself names. */
    due: z.iso.date().nullable(),
  }),
  /** What the text says about a store and nobody has to act on, such as access or working hours. */
  z.object({ kind: z.literal('note'), projectId, body: z.string().trim().min(1).max(2000) }),
  z.object({ kind: z.literal('sensor_count'), projectId, value: z.string().regex(/^\d{1,4}$/) }),
  z.object({ kind: z.literal('installation_date'), projectId, value: z.iso.date() }),
]);
export type Finding = z.infer<typeof finding>;
/** Empty: nothing to do, unclear, no store named, or an open case covers it. A person sorts the letter as before. */
export const letterReading = z.object({ findings: z.array(finding).max(10) });

export interface LetterQuestion {
  /** A letter, or a submitted form written out as one: a question and its answer per line. */
  readonly letter: { readonly subject: string; readonly body: string; readonly sentAt: string };
  readonly stores: readonly { readonly projectId: string; readonly name: string; readonly city: string }[];
  readonly openCases: readonly {
    readonly number: string;
    readonly title: string;
    readonly projectId: string;
  }[];
}
export interface LetterReader {
  /** The provider's answer as it came; the job checks it. */
  read(question: LetterQuestion): Promise<unknown>;
}
