// Readiness alerts job — hourly; raises internal actions for the project's PM and withdraws them once the gap is gone.
// Idempotent through the alert ref.
// R9 (P0), SOP-DEL-04 steps 6–7: installation within the readiness window and readiness not confirmed; withdrawn once
// readiness is confirmed, the date moves out of the window or the project is installed.
// R32 (P1, D-47): readiness not confirmed 20 working days before the planned installation; withdrawn once readiness is
// confirmed, the date is removed or moves beyond D−20, or the project is installed. Not a block on booking.
// R31 (P0, D-34 C3): a D−2 readiness checklist item without photo or written evidence 2 working days before the
// planned installation; withdrawn once every item has evidence, the date moves out or the project is installed.
// R8 (P1, D-44 (4)): the planned installation is 20 working days away or closer and the date is not agreed with the
// market; withdrawn once it is agreed, the date moves beyond D−20 or the project is installed.
// R7 (P1, SOP-DEL-04; Vlad 29 Nov): Site Information Card not complete 10 calendar days after card_requested; withdrawn
// once card_complete is recorded. Projects without card_requested never trigger.
// R4 (P2): the planned installation day has passed and the installation is not recorded; withdrawn once it is, or the date
// moves.
// R53 (P1, SOP-DEL-04 §3 step 6; Vlad 26 Dec): the readiness check with the client, 14 and again 7 calendar days before the
// planned installation, with what the checklist still leaves open. Its ref holds the date and the check: the second
// replaces the first, a moved date brings them back, and all go once readiness is confirmed or the store is installed.
// R54 (P1, SOP-DEL-04 §3 step 4; Vlad 27 Dec): the card came back and its completeness check is not recorded 2 working days
// later, with what the form still misses; withdrawn once the card is complete or the store is installed.
// R55 (P0, step 7): the working day before the installation, ready but without a go/no-go; withdrawn once it is recorded.
// R56 (P1, SOP-DEL-03 §5.1; Vlad 1 Jan): installed, and on the next working day the installation visit has no record;
// withdrawn once it is recorded. Only stores installed since the rule exists.
// R57 (P1, SOP-DEL-03 §3): from 3 working days before the installation, tell security and the facility manager who comes,
// where and when. OCS cannot see whether they know: the PM closes the action. A moved date asks again.
import { systemActor, type Kernel } from '@ocs/core/kernel';
import { readinessGaps } from '@ocs/core/lifecycle';
import { raiseAlert, resolveAlert } from '@ocs/core/work';
import { named } from './named.ts';

export const readinessRef = (siteId: string) => `R9:${siteId}`;
export const readinessD20Ref = (siteId: string) => `R32:${siteId}`;
export const readinessEvidenceRef = (siteId: string) => `R31:${siteId}`;
export const lateInstallationRef = (siteId: string) => `R4:${siteId}`;
export const readinessCheckRef = (siteId: string, date: string, days: number) =>
  `R53:${siteId}:${date}:${String(days)}`;
export const cardCheckRef = (siteId: string, received: string) => `R54:${siteId}:${received}`;
export const goNoGoDueRef = (siteId: string, date: string) => `R55:${siteId}:${date}`;
export const visitRecordRef = (siteId: string, installed: string) => `R56:${siteId}:${installed}`;
export const visitNoticeRef = (siteId: string, date: string) => `R57:${siteId}:${date}`;
export const cardRequestRef = (siteId: string) => `R7:${siteId}`;
export const agreedDateRef = (siteId: string) => `R8:${siteId}`;

export async function runReadinessAlertsJob(kernel: Pick<Kernel, 'execute' | 'read'>) {
  const actor = systemActor('readiness-alerts');
  const sites = await kernel.read(readinessGaps, actor, {});
  if (sites.length === 0) return { raised: 0, withdrawn: 0 };
  const raise: { siteId: string; ref: string; title: string; level: 'P0' | 'P1' | 'P2' }[] = [];
  const clear: string[] = [];
  const clearD20: string[] = [];
  const clearEvidence: string[] = [];
  const clearCard: string[] = [];
  const clearAgreed: string[] = [];
  const clearLate: string[] = [];
  /** What is due now, per rule whose ref holds a date: anything else of that rule goes. */
  const due: Record<'R53' | 'R54' | 'R55' | 'R56' | 'R57', string[]> = {
    R53: [],
    R54: [],
    R55: [],
    R56: [],
    R57: [],
  };
  for (const s of sites) {
    if (s.r9)
      raise.push({
        siteId: s.siteId,
        ref: readinessRef(s.siteId),
        // domain/rules.md R9 is P0; the due date follows from the level (shared alert command).
        level: 'P0',
        title: `${s.projectId}: installation ${String(s.plannedInstallationDate)}, readiness not confirmed — confirm it or move the date (R9)`,
      });
    else clear.push(readinessRef(s.siteId));
    if (s.r32)
      raise.push({
        siteId: s.siteId,
        ref: readinessD20Ref(s.siteId),
        level: 'P1',
        title: `${s.projectId}: installation ${String(s.plannedInstallationDate)} is 20 working days away or less and readiness is not confirmed — get the market to confirm it (R32)`,
      });
    else clearD20.push(readinessD20Ref(s.siteId));
    const missing = s.r31;
    if (missing.length > 0)
      raise.push({
        siteId: s.siteId,
        ref: readinessEvidenceRef(s.siteId),
        level: 'P0',
        title: `${s.projectId}: installation ${String(s.plannedInstallationDate)}, readiness items without photo or written evidence: ${missing.join(', ')} — get the evidence from the market (R31)`,
      });
    else clearEvidence.push(readinessEvidenceRef(s.siteId));
    if (s.r53) {
      const { days, open } = s.r53;
      const date = String(s.plannedInstallationDate);
      const ref = readinessCheckRef(s.siteId, date, days);
      const left =
        open === null
          ? 'no readiness checklist is open for the store'
          : open.length > 0
            ? `still open: ${named(open)}`
            : 'every item is settled, get the written confirmation';
      due.R53.push(ref);
      raise.push({
        siteId: s.siteId,
        ref,
        level: 'P1',
        title: `${s.projectId}: installation ${date}, check readiness with the client (${String(days)} days before) — ${left} (R53)`,
      });
    }
    if (s.r54) {
      const { received, missing } = s.r54;
      const ref = cardCheckRef(s.siteId, received);
      const left =
        missing === null
          ? 'no form with the site data is open in OCS'
          : missing.length > 0
            ? `still missing: ${named(missing)}`
            : 'every required question is answered';
      due.R54.push(ref);
      raise.push({
        siteId: s.siteId,
        ref,
        level: 'P1',
        title: `${s.projectId}: the site card came back ${received}, check that it is complete and send the gaps to Sales in one list — ${left} (R54)`,
      });
    }
    if (s.r55) {
      const ref = goNoGoDueRef(s.siteId, String(s.plannedInstallationDate));
      due.R55.push(ref);
      raise.push({
        siteId: s.siteId,
        ref,
        level: 'P0',
        title: `${s.projectId}: installation ${String(s.plannedInstallationDate)}, readiness is confirmed and no go/no-go is recorded — decide and record it (R55)`,
      });
    }
    if (s.r57) {
      const ref = visitNoticeRef(s.siteId, String(s.plannedInstallationDate));
      due.R57.push(ref);
      raise.push({
        siteId: s.siteId,
        ref,
        level: 'P1',
        title: `${s.projectId}: installation ${String(s.plannedInstallationDate)} — tell security and the facility manager who comes, where and when (R57)`,
      });
    }
    if (s.r56) {
      const ref = visitRecordRef(s.siteId, s.r56);
      due.R56.push(ref);
      raise.push({
        siteId: s.siteId,
        ref,
        level: 'P1',
        title: `${s.projectId}: installed on ${s.r56} and the installation visit has no record — record the visit under Discussion (R56)`,
      });
    }
    if (s.r7)
      raise.push({
        siteId: s.siteId,
        ref: cardRequestRef(s.siteId),
        level: 'P1',
        title: `${s.projectId}: Site Information Card not complete 10 days after the request — chase the market (R7)`,
      });
    else clearCard.push(cardRequestRef(s.siteId));
    if (s.r8)
      raise.push({
        siteId: s.siteId,
        ref: agreedDateRef(s.siteId),
        level: 'P1',
        title: `${s.projectId}: installation ${String(s.plannedInstallationDate)} is 20 working days away or less and the date is not agreed with the market — agree it and record it on the Lifecycle tab (R8)`,
      });
    else clearAgreed.push(agreedDateRef(s.siteId));
    if (s.r4)
      raise.push({
        siteId: s.siteId,
        ref: lateInstallationRef(s.siteId),
        level: 'P2',
        title: `${s.projectId}: installation was planned for ${String(s.plannedInstallationDate)} and is not recorded — record it, or set the new date (R4)`,
      });
    else clearLate.push(lateInstallationRef(s.siteId));
  }
  const raised =
    raise.length > 0 ? await kernel.execute(raiseAlert, actor, { alerts: raise }, 'system') : null;
  const resolve = async (refs: string[], reason: string) =>
    refs.length > 0
      ? (await kernel.execute(resolveAlert, actor, { refs, reason }, 'system')).withdrawn.length
      : 0;
  const withdrawn =
    (await resolve(clear, 'Readiness confirmed or not due')) +
    (await resolve(clearD20, 'Readiness confirmed, date removed or not yet D−20')) +
    (await resolve(clearEvidence, 'Readiness evidence complete, date removed or not yet D−2')) +
    (await resolve(clearCard, 'Site Information Card complete or not yet due')) +
    (await resolve(clearAgreed, 'Installation date agreed, date removed or not yet D−20')) +
    (await resolve(clearLate, 'Installation recorded, or its date has moved'));
  const over = async (rule: keyof typeof due, reason: string) =>
    (
      await kernel.execute(
        resolveAlert,
        actor,
        { refs: [], superseded: { prefix: `${rule}:`, keep: due[rule] }, reason },
        'system',
      )
    ).withdrawn.length;
  const replaced =
    (await over('R53', 'Readiness confirmed, date moved, or the next check is due')) +
    (await over('R54', 'Site card checked, or its date corrected')) +
    (await over('R55', 'Go/no-go recorded, date moved, or readiness is missing again')) +
    (await over('R56', 'Installation visit recorded, or the installed step corrected')) +
    (await over('R57', 'Installed, date moved, or the day has passed'));
  return { raised: raised?.created.length ?? 0, withdrawn: withdrawn + replaced };
}
