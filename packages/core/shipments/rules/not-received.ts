// R2 (domain/rules.md §2) — evaluator. Reads only ./not-received.config.ts. Dates are YYYY-MM-DD (UTC days).
import { notReceivedRule } from './not-received.config.ts';

const addDays = (day: string, n: number) =>
  new Date(Date.parse(`${day}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

/** True when the shipment is in transit, has an ETA, and today is later than ETA + 3 days. */
export function notReceived(s: { status: string; eta: string | null }, today: string): boolean {
  if (s.status !== notReceivedRule.status || !s.eta) return false;
  return today > addDays(s.eta, notReceivedRule.daysAfterEta);
}
