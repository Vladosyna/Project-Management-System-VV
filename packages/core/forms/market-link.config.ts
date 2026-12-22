// D-37 decision 1, 03-engineering-rules §7: a market link lives to the end of the rollout plus 30 days. The person gives
// the last day; it may not be further away than this.
export const marketLinkPolicy = { maxDays: 365 } as const;
