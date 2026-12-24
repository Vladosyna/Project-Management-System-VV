// R36 (domain/rules.md §36, P0; D-37, D-34 C3, D-79) — "Readiness missing at D−2: go/no-go no". SOP-DEL-04 §3 steps 6–7.
// The code reads only this config.
export const goNoGoRule = {
  cite: 'R36 (domain/rules.md), D-79',
  sopVersion: '1.0',
  pastCite: 'D-90',
  step: 'go_no_go',
  /** The readiness checklist items that hold the go/no-go back while they are open. */
  itemDueOffset: 'd_minus_2',
  /** D-79: who may record it all the same, with a reason; a person, never an AI agent. */
  overrideRoles: ['director', 'pm'],
} as const;
