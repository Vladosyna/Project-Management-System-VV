// SOP-DEL-04 §1 — "No completed Site Information Card, no installation date. Delivery does not schedule installers
// or promise dates against a site it knows only from a proposal." Also E3 AC1/AC4: the base steps in order, and
// the acceptance evidence by standard. The evaluators read only this config.
export const installationPlanRule = {
  cite: 'SOP-DEL-04 §1',
  sopVersion: '1.0',
  /** The step that must be reached before an installation date may be set. */
  requiredStep: 'card_complete',
  /** E3 AC1: the base steps, in order. A step needs the one before it (gates are free-standing). */
  baseSteps: [
    // SOP-DEL-04 (card requested from the market; R7 counts from it) — Vlad 29 Nov, R7 option (a).
    'card_requested',
    'card_received',
    'card_complete',
    'readiness_confirmed',
    'go_no_go',
    'installed',
    'accepted',
  ] as const,
  /** Base steps no later step needs (Vlad 29 Nov, R7 option (a)): projects may start at card_received. */
  optionalSteps: ['card_requested'] as const,
  /** D-74: the site card's steps, optional too where the client's market has the handover off (D-71). */
  optionalWithoutHandover: ['card_requested', 'card_received', 'card_complete'] as const,
  /**
   * D-70: steps the client confirms. They need the reference and its kind: SOP-DEL-04 §3 step 6 "confirmed by the client
   * in writing", step 8 acceptance (SOP-DEL-02 slot 08: a signed scan or an acceptance e-mail).
   */
  confirmedByClient: ['readiness_confirmed', 'accepted'] as const,
  /** D-70: where the proof is — an e-mail, a file, or another record (a DingTalk message, a call note, a case). */
  evidenceKinds: ['email', 'file', 'record'] as const,
  /** E3 AC4: the acceptance document — S: Installation Acceptance Form, L: Acceptance Certificate. */
  acceptanceEvidence: { S: 'Installation Acceptance Form', L: 'Acceptance Certificate' } as const,
  /**
   * Gate key → the base step that says the same. A template may show the client's written confirmation of SOP-DEL-04 §3
   * step 6 as a gate; it is recorded once, so a store cannot be installed with its readiness still open (Vlad, 23 Dec).
   */
  gatePassedByStep: { site_readiness: 'readiness_confirmed' } as Readonly<Record<string, string>>,
} as const;
