// E11 AC3 (D-34 C5): the programme tracker as a CSV download, replacing the hand-kept tracker. Internal staff only:
// lifecycle.programmeTracker.read grants no client or partner role, so an external user gets 403 (deny by default,
// RLS on every row). The E13 commercial columns are added only when the actor may also read commercial data.
// XLSX is not offered: the repo has no spreadsheet dependency yet (package.json is a protected zone).
import type { Actor } from '@ocs/contracts';
import { portfolio } from '@ocs/core/commercial';
import { Forbidden } from '@ocs/core/kernel';
import { programmeTracker, programmeTrackerCsv, type CommercialStatus } from '@ocs/core/lifecycle';
import type { Runtime } from '@ocs/core/runtime';

export async function programmeTrackerFile(
  rt: Pick<Runtime, 'kernel'>,
  actor: Actor,
  filter: Record<string, string>,
  today: string,
): Promise<{ filename: string; body: string }> {
  const rows = await rt.kernel.read(programmeTracker, actor, filter);
  let commercial: Map<string, CommercialStatus> | undefined;
  try {
    commercial = new Map((await rt.kernel.read(portfolio, actor, {})).map((p) => [p.siteId, p]));
  } catch (err) {
    if (!(err instanceof Forbidden)) throw err;
  }
  const country = filter.countryCode ? `-${filter.countryCode}` : '';
  return {
    filename: `programme-tracker${country}-${today}.csv`,
    body: programmeTrackerCsv(rows, commercial),
  };
}
