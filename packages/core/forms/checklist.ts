// D-70 — the answer to a checklist item (readiness, acceptance) and what it settles. An item is in place, will be done
// later (with a date, blocking or not), or does not apply (with the reason). SOP-DEL-04 §3 steps 6–7: installation needs
// every applicable item; "later, does not block" is the exception a PM agrees to. What a PM or director
// writes or accepts is agreed; the same answer from the market's link carries `agreed: false` and blocks until they do.
import { z } from 'zod';

const line = z.string().trim().min(1).max(2000);

export const ChecklistValue = z
  .object({
    done: z.boolean(),
    /** Written evidence that it is in place; a photo is a file attached to the answer. */
    evidence: line.optional(),
    later: z.object({ on: z.iso.date(), blocks: z.boolean(), agreed: z.boolean().optional() }).optional(),
    /** Why the item does not apply here. */
    notApplicable: line.optional(),
  })
  .refine((v) => [v.done, v.later !== undefined, v.notApplicable !== undefined].filter(Boolean).length <= 1, {
    message: 'an item is in place, later or not applicable: one of them',
  });

export type ChecklistState = 'in_place' | 'later' | 'blocking' | 'not_applicable' | 'open';

/** What an item's current answer means; `open` also covers no answer and "in place" without evidence. */
export function checklistState(value: unknown, hasFile: boolean): ChecklistState {
  const parsed = ChecklistValue.safeParse(value);
  if (!parsed.success) return 'open';
  const v = parsed.data;
  if (v.notApplicable !== undefined) return 'not_applicable';
  if (v.later) return v.later.blocks || v.later.agreed === false ? 'blocking' : 'later';
  return v.done && (hasFile || v.evidence !== undefined) ? 'in_place' : 'open';
}

/** The market's answer: "later, does not block" waits for the PM (D-70 (2)), whatever the browser sent. */
export function awaitingAgreement(value: unknown): unknown {
  const v = ChecklistValue.parse(value);
  if (!v.later) return v;
  const { on, blocks } = v.later;
  return { ...v, later: blocks ? { on, blocks } : { on, blocks, agreed: false } };
}
