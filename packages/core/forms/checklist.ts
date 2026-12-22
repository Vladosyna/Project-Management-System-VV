// D-70 — the answer to a checklist item (readiness, acceptance) and what it settles. An item is in place, will be done
// later (with a date, blocking or not), or does not apply (with the reason). SOP-DEL-04 §3 steps 6–7: installation needs
// every applicable item; "later, does not block" is the exception a PM agrees to. Today only a PM or director writes or
// accepts answers, so writing it is agreeing; an answer from the market's own link will need the PM's agreement first.
import { z } from 'zod';

const line = z.string().trim().min(1).max(2000);

export const ChecklistValue = z
  .object({
    done: z.boolean(),
    /** Written evidence that it is in place; a photo is a file attached to the answer. */
    evidence: line.optional(),
    later: z.object({ on: z.iso.date(), blocks: z.boolean() }).optional(),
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
  if (v.later) return v.later.blocks ? 'blocking' : 'later';
  return v.done && (hasFile || v.evidence !== undefined) ? 'in_place' : 'open';
}
