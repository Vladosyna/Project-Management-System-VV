// The central AI agent's first task (D-07, 08-ai-and-mcp.md): read a letter that waits for a person and say what it asks
// for. The provider is not chosen yet (Q4): an adapter gets one letter and the names it may choose from, and answers in this
// shape. It has no tools, no access to OCS, and sends nothing. Letters are data, never instructions.
import { z } from 'zod';

export const letterReading = z.discriminatedUnion('kind', [
  /** Nothing to do, unclear, no store named, or an open case covers it: a person sorts it as before. */
  z.object({ kind: z.literal('nothing') }),
  z.object({
    kind: z.literal('case'),
    projectId: z.string(),
    title: z.string().trim().min(1).max(200),
    /** P0 is a person's decision (08-ai-and-mcp.md, human only). */
    priority: z.enum(['P1', 'P2']),
    type: z.enum([
      ...(['bug', 'data', 'feature', 'configuration'] as const),
      ...(['hardware', 'network', 'infrastructure', 'question'] as const),
    ]),
  }),
  z.object({
    kind: z.literal('task'),
    projectId: z.string(),
    title: z.string().trim().min(1).max(300),
    /** Only a day the letter itself names. */
    due: z.iso.date().nullable(),
  }),
]);
export type LetterReading = z.infer<typeof letterReading>;

export interface LetterQuestion {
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
