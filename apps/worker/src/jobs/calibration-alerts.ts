// Calibration — domain/rules.md R3 (P1, not calibrated 7 days after the installation), R10 (P0, asked for without a DPIA),
// R11 (P1, access about to end), R50 (P2, installed with an approved DPIA: may be calibrated),
// and the notices of D-98 to directors and engineers (R51, R52). Internal actions for the store's PM; withdrawn when the reason is gone.
import { calibrationGaps } from '@ocs/core/lifecycle';
import { systemActor, type Kernel } from '@ocs/core/kernel';
import { raiseAlert, resolveAlert } from '@ocs/core/work';
import { calibrationNotices } from './calibration-notices.ts';

/** The alert commands take at most 1000 entries per call. */
const BATCH = 1000;

export async function runCalibrationAlertsJob(kernel: Pick<Kernel, 'execute' | 'read'>) {
  const actor = systemActor('calibration-alerts');
  const { stores, directors } = await kernel.read(calibrationGaps, actor, {});
  const notices = calibrationNotices(stores, directors);
  const own = stores.flatMap((s) => {
    const of = (ref: string, level: 'P0' | 'P1' | 'P2', rule: string, text: string) => [
      { siteId: s.siteId, ref, level, title: `${s.projectId}: ${text} (${rule})` },
    ];
    const running = s.runningId ?? '';
    const until = s.accessUntil?.slice(0, 16).replace('T', ' ') ?? '';
    return [
      ...(s.r3 ? of(`R3:${s.siteId}`, 'P1', 'R3', 'installed 7 days ago or more and not calibrated') : []),
      ...(s.r50
        ? of(`R50:${s.siteId}`, 'P2', 'R50', 'installed with an approved DPIA, not calibrated yet')
        : []),
      ...(s.r10
        ? of(`R10:${running}`, 'P0', 'R10', 'calibration asked for, but the DPIA is not approved in writing')
        : []),
      ...(s.r11
        ? of(`R11:${running}`, 'P1', 'R11', `calibration access ends ${until} UTC, not done yet`)
        : []),
    ];
  });
  const alerts = [...own, ...notices.raise];
  const cleared = stores.flatMap((s) => [
    ...(s.r3 ? [] : [`R3:${s.siteId}`]),
    ...(s.r50 ? [] : [`R50:${s.siteId}`]),
    ...(s.runningId && !s.r10 ? [`R10:${s.runningId}`] : []),
    ...(s.runningId && !s.r11 ? [`R11:${s.runningId}`] : []),
    ...s.endedIds.flatMap((id) => [`R10:${id}`, `R11:${id}`]),
  ]);
  const refs = [...cleared, ...notices.over];
  const reason = 'Calibrated, approved or withdrawn since';
  let raised = 0;
  let withdrawn = 0;
  for (let n = 0; n < alerts.length; n += BATCH)
    raised += (await kernel.execute(raiseAlert, actor, { alerts: alerts.slice(n, n + BATCH) }, 'system'))
      .created.length;
  for (let n = 0; n < refs.length; n += BATCH)
    withdrawn += (
      await kernel.execute(resolveAlert, actor, { refs: refs.slice(n, n + BATCH), reason }, 'system')
    ).withdrawn.length;
  return { raised, withdrawn };
}
