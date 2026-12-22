// R31 (domain/rules.md §31, P0; D-34 C3) — "Readiness evidence missing": readiness = the New Store Readiness checklist,
// each item with photo or written evidence, sent by the market 2 working days before installation (the project
// country's calendar, as for R9/R32). The items are the Market Input checklist fields due at D−2
// (docs/ocs/market-input-in-ocs.md §3, Part C). The evaluator reads only this config.
export const readinessEvidenceRule = {
  cite: 'R31 (domain/rules.md §31, D-34 C3)',
  sopVersion: '1.0',
  /** Working days before the planned installation from which every D−2 item must carry evidence. */
  days: 2,
  /** form_field.type and due_offset of a readiness checklist item. */
  itemType: 'checklist_item',
  itemDueOffset: 'd_minus_2',
  /**
   * Assumption (to confirm with Vlad): written evidence is a non-empty `evidence` text in the item's current answer;
   * photo evidence is an active file attached to that answer (stored_file.owner_type = 'form_answer'),
   * or one the market sent for the item (owner_type = 'form_request', MI-5) that a person confirmed (D-46 (2)).
   */
  writtenEvidenceKey: 'evidence',
  /** Once installed, readiness no longer applies (as for R9). */
  alertEndsAt: 'installed',
  /** domain/rules.md level; sets the due date of the alert action (D-38). */
  level: 'P0',
} as const;
