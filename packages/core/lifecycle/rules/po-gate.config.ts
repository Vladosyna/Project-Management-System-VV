// R48 (domain/rules.md §48, P0; D-84) — SOP-DEL-01 §8 C2 "client PO": the PO gate says what the records say.
// The code reads only this config.
export const poGateRule = {
  cite: 'R48 (domain/rules.md), D-84',
  /** The gate keys that mean the client's PO (keys are free text in gate templates). */
  gateKeys: ['po', 'client_po'],
  /** D-84: who may close the gate without a confirmed PO, with a reason; a person, never an AI agent. */
  overrideRoles: ['director'],
  /** How the note of such a step begins; a hand-typed step without it does not pass the gate. */
  notePrefix: 'Closed without a confirmed PO. Reason: ',
} as const;
