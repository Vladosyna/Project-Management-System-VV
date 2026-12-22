// Form reminders job — hourly; what the market still owes on a store's form becomes an action for the PM, and goes once it
// is settled (D-37, market-input-in-ocs.md §6). Nothing is sent to the market: the PM chases it (CLAUDE.md §3 rule 4).
// R34 (P2): not started 3 working days after the market got its link. R35 (P1): required answers missing from D−20.
// R38 (P1): something promised for a day that has passed. R39 (P1): a returned form not corrected in 2 working days.
import { systemActor, type Kernel } from '@ocs/core/kernel';
import { formReminders } from '@ocs/core/lifecycle';
import { raiseAlert, resolveAlert } from '@ocs/core/work';
import { named } from './named.ts';

export const notStartedRef = (requestId: string) => `R34:${requestId}`;
export const incompleteRef = (requestId: string) => `R35:${requestId}`;
export const promiseRef = (requestId: string, day: string) => `R38:${requestId}:${day}`;
export const notCorrectedRef = (requestId: string, revision: number) =>
  `R39:${requestId}:${String(revision)}`;

export async function runFormRemindersJob(kernel: Pick<Kernel, 'execute' | 'read'>) {
  const actor = systemActor('form-reminders');
  const alerts: { siteId: string; ref: string; title: string; level: 'P1' | 'P2' }[] = [];
  const settled: string[] = [];
  for (const f of await kernel.read(formReminders, actor, {})) {
    const check = (ref: string, due: boolean, level: 'P1' | 'P2', text: string) => {
      if (due) alerts.push({ siteId: f.siteId, ref, level, title: `${f.projectId}: ${text}` });
      else settled.push(ref);
    };
    check(
      notStartedRef(f.requestId),
      f.r34,
      'P2',
      "the market has not started the store's form, 3 working days after it got the link — remind it (R34)",
    );
    check(
      incompleteRef(f.requestId),
      f.r35.length > 0,
      'P1',
      `installation ${String(f.plannedInstallationDate)} is 20 working days away or less and the store's form still misses ${named(f.r35)} — get the answers from the market (R35)`,
    );
    for (const day of f.promisedDays)
      check(
        promiseRef(f.requestId, day),
        f.r38?.day === day,
        'P1',
        `promised by the market for ${day} or earlier and not there: ${named(f.r38?.items ?? [])} — ask for it or agree a new day (R38)`,
      );
    for (let r = 1; r <= f.revision; r += 1)
      check(
        notCorrectedRef(f.requestId, r),
        f.r39 && r === f.revision,
        'P1',
        "the store's form was returned 2 working days ago or more and is not submitted again — chase the market (R39)",
      );
  }
  const raised =
    alerts.length > 0 ? (await kernel.execute(raiseAlert, actor, { alerts }, 'system')).created.length : 0;
  let withdrawn = 0;
  for (let n = 0; n < settled.length; n += 1000) {
    const batch = { refs: settled.slice(n, n + 1000), reason: 'The market did it, or it is no longer due' };
    withdrawn += (await kernel.execute(resolveAlert, actor, batch, 'system')).withdrawn.length;
  }
  return { raised, withdrawn };
}
