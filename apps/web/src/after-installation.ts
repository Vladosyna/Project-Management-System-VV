// What is left at a store after its installation (visual audit of 25 Dec, step 3): five steps with the day of each. They
// need not be done in order: an invoice may go out before the calibration.
import type { CommercialRecord, SiteCalibration, SiteLifecycle } from './api.ts';

export type AfterKey = 'installed' | 'calibrated' | 'accepted' | 'invoiced' | 'paid';
export interface AfterStep {
  readonly key: AfterKey;
  readonly state: 'done' | 'now' | 'later';
  readonly doneOn: string | null;
  /** Calibration only: the DPIA is missing, or it is asked for and not done. */
  readonly waits?: 'dpia' | 'requested';
  /** The invoice, or the proof of the step. */
  readonly note?: string | undefined;
}

/** `undefined`: the role may not see that part, so its steps are left out. */
export function afterInstallation(
  life: SiteLifecycle,
  calibration: SiteCalibration | undefined,
  records: readonly CommercialRecord[] | undefined,
): AfterStep[] {
  const step = (key: string) => life.steps.find((s) => s.step === key);
  const installed = step('installed');
  const accepted = step('accepted');
  const lastCalibration = calibration?.done.reduce<SiteCalibration['done'][number] | undefined>(
    (last, c) => (!last || (c.doneOn ?? '') > (last.doneOn ?? '') ? c : last),
    undefined,
  );
  const under = Boolean(calibration?.running) || (calibration?.partsUnderWay.length ?? 0) > 0;
  const calibratedOn = under || lastCalibration?.moreToCome ? null : (lastCalibration?.doneOn ?? null);
  const invoices = records?.filter((r) => r.kind === 'client_invoice' && r.confirmed) ?? [];
  const day = (rows: readonly CommercialRecord[]) =>
    rows.map((r) => r.recordDate).reduce<string | null>((a, b) => (a && a > b ? a : b), null);
  // A payment is a record of its own with the number of its invoice.
  const paid = invoices.filter((r) => r.status === 'paid');
  const open = invoices.filter(
    (r) => r.status !== 'paid' && !paid.some((p) => p.reference !== null && p.reference === r.reference),
  );
  const rows: Omit<AfterStep, 'state'>[] = [
    { key: 'installed', doneOn: installed?.doneOn ?? null, note: installed?.evidence ?? undefined },
    ...(calibration
      ? [
          {
            key: 'calibrated' as const,
            doneOn: calibratedOn,
            ...(under
              ? { waits: 'requested' as const }
              : calibration.dpiaApproved
                ? {}
                : { waits: 'dpia' as const }),
          },
        ]
      : []),
    { key: 'accepted', doneOn: accepted?.doneOn ?? null, note: accepted?.evidence ?? undefined },
    ...(records
      ? [
          {
            key: 'invoiced' as const,
            doneOn: day(invoices),
            note: [...new Set(invoices.flatMap((r) => r.reference ?? []))].join(', ') || undefined,
          },
          { key: 'paid' as const, doneOn: open.length === 0 ? day(paid) : null },
        ]
      : []),
  ];
  // The first one a person here can work on; what waits for somebody else is not it.
  const now = rows.find((r) => r.doneOn === null && !(r.key === 'calibrated' && r.waits === 'dpia'))?.key;
  return rows.map((r) => ({ ...r, state: r.doneOn ? 'done' : r.key === now ? 'now' : 'later' }));
}
