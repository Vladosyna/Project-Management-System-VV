// The central AI agent's first task (D-07, 08-ai-and-mcp.md): read a letter that waits for a person and say what it asks
// for. The provider is not chosen yet (Q4): an adapter gets one letter and the names it may choose from, and answers in this
// shape. It has no tools, no access to OCS, and sends nothing. Letters are data, never instructions.
import { STATUS_TARGETS } from '@ocs/core/cases';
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
  z.object({
    ...{ kind: z.literal('sensor_count'), projectId, value: z.string().regex(/^\d{1,4}$/) },
    /** Which ones, when the text names them: a catalogue code, or a model without its colour. */
    sensors: z
      .array(z.object({ type: z.string(), count: z.number().int() }))
      .nullable()
      .default(null),
  }),
  z.object({ kind: z.literal('installation_date'), projectId, value: z.iso.date() }),
  /** D-91. The store stops, goes on or closes for good; the reason as the text gives it. */
  z.object({
    ...{ kind: z.literal('store_status'), projectId, status: z.enum(['open', 'on_hold', 'closed']) },
    reason: z.string().trim().min(1).max(500),
  }),
  /** The cameras are up: only with the day the text names. */
  z.object({ kind: z.literal('installed'), projectId, doneOn: z.iso.date() }),
  /** `number` is one of the open cases. Closing a case stays with people. */
  z.object({
    ...{ kind: z.literal('case_status'), projectId, number: z.string(), status: z.enum(STATUS_TARGETS) },
    waitingOn: z.enum(['client', 'partner', 'other_team']).nullable(),
  }),
  /** `task` is the ref of one of the open tasks. */
  z.object({ kind: z.literal('task_done'), projectId, task: z.string() }),
  /** A purchase order the client gives us. `projectId` is its first store, the further ones follow. */
  z.object({
    ...{ kind: z.literal('client_po'), projectId, otherStores: z.array(projectId).max(200) },
    ...{ number: z.string().trim().min(1).max(100), date: z.iso.date().nullable() },
    amount: z
      .string()
      .regex(/^\d{1,12}(\.\d{1,2})?$/)
      .nullable(),
    currency: z
      .string()
      .regex(/^[A-Z]{3}$/)
      .nullable(),
    part: z.enum(['all', 'hardware', 'installation']),
  }),
  /** Data protection (DPIA) or labour (LPA) approval. For a whole country `projectId` is any store of that client there. */
  z.object({
    ...{ kind: z.literal('approval'), projectId, approval: z.enum(['dpia', 'lpa']) },
    ...{ covers: z.enum(['store', 'country']), status: z.enum(['pending', 'approved', 'rejected']) },
    ...{ reference: z.string().trim().min(1).max(100).nullable(), date: z.iso.date().nullable() },
  }),
  /** `field` is the ref of one of the empty fields; the value in the format given with it. */
  z.object({
    ...{ kind: z.literal('answer'), projectId, field: z.string(), value: z.string().trim().min(1).max(2000) },
  }),
]);
export type Finding = z.infer<typeof finding>;
/** Empty: nothing to do, unclear, no store named, or an open case covers it. A person sorts the letter as before. */
export const letterReading = z.object({ findings: z.array(finding).max(30) });

export interface LetterQuestion {
  /** A letter, or a submitted form written out as one: a question and its answer per line. */
  readonly letter: {
    readonly subject: string;
    readonly body: string;
    readonly sentAt: string;
    /** The text of the Word, Excel and PDF files that came with the letter. */
    readonly files?: readonly { readonly name: string; readonly text: string }[];
  };
  readonly stores: readonly { readonly projectId: string; readonly name: string; readonly city: string }[];
  readonly openCases: readonly {
    readonly number: string;
    readonly title: string;
    readonly projectId: string;
  }[];
  readonly openTasks: readonly { readonly ref: string; readonly title: string; readonly projectId: string }[];
  /** Questions of the store's forms nobody has answered yet, for the stores the text names. */
  readonly emptyFields: readonly {
    readonly ref: string;
    readonly question: string;
    readonly format: string;
    readonly projectId: string;
  }[];
}
export interface LetterReader {
  /** The provider's answer as it came; the job checks it. */
  read(question: LetterQuestion): Promise<unknown>;
}
