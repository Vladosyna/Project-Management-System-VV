// case-rules "Triage" (E6 AC6): what a case must say before it goes to R&D. Read by the command that adds the work item
// and by the case view, so that the reporter sees what is missing before trying.
import type { CaseRow } from '../repository.ts';

export function missingFacts(c: CaseRow, devices: number) {
  const missing: ('store' | 'device SN' | 'firmware or algorithm version' | 'time window' | 'evidence')[] =
    [];
  if (c.siteId === null) missing.push('store');
  if (devices === 0) missing.push('device SN');
  if (c.firmwareVersion === null && c.algorithmVersion === null)
    missing.push('firmware or algorithm version');
  if (c.windowFrom === null || c.windowTo === null) missing.push('time window');
  if (c.evidence === null) missing.push('evidence');
  return missing;
}
