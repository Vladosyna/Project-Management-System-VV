// Form recheck job — hourly, R43 (D-37 decision 5; market-input-in-ocs.md §3). A store's form changed after Vionvision
// accepted it: the PM gets an action naming what changed and what to check again, P1, or P0 from D−2; it goes once the form
// is accepted, and a newer revision replaces it. A readiness item that no longer holds from D−2 takes the go/no-go back:
// a P0 action first, then the step, so a run that stops in between is simply repeated. Nothing is sent to the market.
import { systemActor, type Kernel } from '@ocs/core/kernel';
import { formRechecks, reopenGoNoGo } from '@ocs/core/lifecycle';
import { raiseAlert, resolveAlert } from '@ocs/core/work';

export const formRecheckRef = (requestId: string, revision: number) => `R43:${requestId}:${String(revision)}`;
export const goNoGoRef = (stepId: string) => `R43-GO:${stepId}`;

const CHECK = {
  date: 'the installation date',
  readiness: 'readiness',
  visit: 'what the installer was told',
  network: 'the network and ports',
} as const;
const named = (labels: readonly string[]) =>
  labels.slice(0, 3).join(', ').slice(0, 120) +
  (labels.length > 3 ? ` and ${String(labels.length - 3)} more` : '');

export async function runFormRecheckJob(kernel: Pick<Kernel, 'execute' | 'read'>) {
  const actor = systemActor('form-recheck');
  const sites = await kernel.read(formRechecks, actor, {});
  const alerts: { siteId: string; ref: string; title: string; level: 'P0' | 'P1' }[] = [];
  const refs: string[] = [];
  for (const s of sites) {
    for (const f of s.forms) {
      const due = f.changed.length > 0;
      for (let r = 1; r <= f.revision; r += 1)
        if (!due || r < f.revision) refs.push(formRecheckRef(f.requestId, r));
      if (due)
        alerts.push({
          siteId: s.siteId,
          ref: formRecheckRef(f.requestId, f.revision),
          level: s.late ? 'P0' : 'P1',
          title: `${s.projectId}: the store's form changed (${named(f.changed.map((c) => c.labelEn))}) — check ${[...new Set(f.changed.map((c) => CHECK[c.topic]))].join(', ')}, then accept the form (R43)`,
        });
    }
    if (s.reopen)
      alerts.push({
        siteId: s.siteId,
        ref: goNoGoRef(s.reopen.stepId),
        level: 'P0',
        title: `${s.projectId}: go/no-go reopened, no longer in place: ${named(s.reopen.items)} — settle it and record the go/no-go again (R43)`,
      });
    refs.push(...s.settledSteps.map(goNoGoRef));
  }
  const raised =
    alerts.length > 0 ? (await kernel.execute(raiseAlert, actor, { alerts }, 'system')).created.length : 0;
  let reopened = 0;
  for (const { siteId, reopen } of sites)
    if (reopen) {
      await kernel.execute(reopenGoNoGo, actor, { siteId, ...reopen }, 'system');
      reopened += 1;
    }
  let withdrawn = 0;
  for (let n = 0; n < refs.length; n += 1000) {
    const reason = 'Form accepted, changed again or go/no-go recorded again';
    const batch = { refs: refs.slice(n, n + 1000), reason };
    withdrawn += (await kernel.execute(resolveAlert, actor, batch, 'system')).withdrawn.length;
  }
  return { raised, reopened, withdrawn };
}
