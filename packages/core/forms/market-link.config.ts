// D-37 decision 1, 03-engineering-rules §7. Internal security policy, not an SOP clause.
export const marketLinkPolicy = {
  /** A market link lives to the end of the rollout plus 30 days: the person gives the last day, at most this far. */
  maxDays: 365,
  /** The one-time code (D-73): short-lived, few guesses, few codes per person and per link in an hour. */
  codeMinutes: 10,
  codeAttempts: 5,
  codesPerPersonHour: 5,
  codesPerLinkHour: 60,
  /** After the code, the person works this long before a new one. */
  sessionHours: 12,
} as const;
