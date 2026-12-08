// D-61: a personal agent token lives at most 90 days (the migration checks the same bound).
export const agentTokenPolicy = {
  maxDays: 90,
  defaultDays: 90,
} as const;
