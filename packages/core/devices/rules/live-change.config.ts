// R22 (domain/rules.md, P0, block); Change-management SOP (company 07) Part 1.
export const liveChangeRule = {
  cite: 'R22; Change-management SOP Part 1',
  /** "Before", step 1. */
  notice:
    'tell the client first: record the notice, its approval, or the contract that leaves it to Vionvision',
  /** "During", step 6: never by assumption. */
  confirm: 'record the change as made before its outcome',
} as const;
