// domain/rules.md R17–R20 and domain/case-rules.md "Rules" (SOP-DEL-05 draft): the figures live here, so the SOP can tune
// them without a code change.
export const triageRule = {
  cite: 'R17 (domain/rules.md); case-rules Triage',
  /** Working hours until a new case must be triaged. A working day is 9 hours, 09:00–18:00. */
  hours: { P0: 4, P1: 9, P2: 9 },
  level: 'P0',
} as const;

export const etaRule = {
  cite: 'R18, R19 (domain/rules.md); case-rules ETA',
  /** Working days after acceptance or assignment. */
  daysToSet: 2,
  /** From this slip on (the ETA was moved and passed again) the case owner is told too. */
  tellCaseOwnerFromSlip: 2,
  level: 'P1',
} as const;

export const clientUpdateRule = {
  cite: 'R20 (domain/rules.md); case-rules Client update rhythm',
  /** Working days between updates: P0 daily, P1 twice a week, P2 weekly. */
  everyDays: { P0: 1, P1: 3, P2: 5 },
  level: 'P1',
} as const;

export const replyRule = {
  cite: 'R30 (domain/rules.md); D-34 C6',
  /** Working days a letter of the client may wait for our reply. */
  days: 2,
  level: 'P1',
} as const;

export const inboxRule = {
  cite: 'R23 (domain/rules.md); E7 AC3',
  /** Working days of the team a letter may wait to be sorted. */
  days: 1,
} as const;

/** Triage and ETAs are set by the teams in China; the client's rhythm follows the calendar of the store's country. */
export const teamClock = { calendar: 'CN', timeZone: 'Asia/Shanghai', from: 9, to: 18 } as const;
