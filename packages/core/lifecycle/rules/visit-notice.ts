// R57 (SOP-DEL-03 §3) — evaluator. Reads only ./visit-notice.config.ts. Decides; never throws.
import { visitNoticeRule as rule } from './visit-notice.config.ts';

export interface VisitNoticeInput {
  /** 0 on the day, negative once it has passed (R4); null without a planned date. */
  readonly workingDaysToInstallation: number | null;
  readonly reached: readonly string[];
}

export function visitNoticeDue({ workingDaysToInstallation: left, reached }: VisitNoticeInput): boolean {
  return left !== null && left >= 0 && left <= rule.days && !reached.includes(rule.endsAt);
}
