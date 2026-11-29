// R2 (domain/rules.md §2, P1) — "Not received 3 days after ETA: in transit and today > ETA + 3, no arrival
// confirmation" (D-34 N3). R28 (§28, P1) — "Shipment held in customs: carrier status shows customs hold".
// The evaluator reads only this config. A new version of the rule updates this file.
export const notReceivedRule = {
  cite: 'R2 (domain/rules.md §2)',
  sopVersion: '1.0',
  /** Calendar days after the ETA; the alert is due when today is strictly later than ETA + days. */
  daysAfterEta: 3,
  /** Only a shipment still in transit counts; delivered (by the carrier or a person) clears it. */
  status: 'in_transit',
  level: 'P1',
} as const;

export const customsHoldRule = {
  cite: 'R28 (domain/rules.md §28)',
  sopVersion: '1.0',
  status: 'customs_hold',
  level: 'P1',
} as const;
