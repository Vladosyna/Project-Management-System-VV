// SOP-DEL-04 CIP-L §5: what the client gets at handover, from what OCS already holds: the equipment list (serial number, MAC
// address, place), the last accuracy test per sensor and the dates. Only what the client may read is picked here, field by
// field: no IP address, switch, note, case or partner. What is missing comes apart, for staff, and is never printed.
import type { InstallationWorkbench } from '@ocs/contracts';
import type { SiteAccuracy, SiteDevice, SiteLifecycle } from './api.ts';

export interface EquipmentRow {
  readonly sn: string;
  readonly model: string;
  readonly mac: string | null;
  readonly pointNo: number | null;
  readonly place: string | null;
}
export interface TestRow {
  /** The counting point, or the sensor when the test named no point. */
  readonly name: string;
  readonly sn: string | null;
  readonly metric: SiteAccuracy['tests'][number]['metric'];
  readonly on: string;
  readonly system: number;
  readonly manual: number;
  readonly percent: number;
  readonly min: number | null;
  readonly verdict: 'passed' | 'failed' | null;
}
export type Missing =
  'noDevices' | 'noMac' | 'noPlace' | 'noTest' | 'belowThreshold' | 'noThreshold' | 'notInstalled';

/** Never handed over: broken, lost, or not there yet. */
const NOT_ON_SITE = new Set(['planned', 'shipped', 'received', 'faulty', 'lost']);

export function handoverDocument(
  devices: readonly SiteDevice[],
  work: InstallationWorkbench | undefined,
  accuracy: SiteAccuracy | undefined,
  life: Pick<SiteLifecycle, 'steps'>,
) {
  const points = new Map((work?.points ?? []).flatMap((p) => (p.device ? [[p.device.sn, p] as const] : [])));
  const zones = new Map((work?.zones ?? []).map((z) => [z.id, z.name]));
  // A device the platform reports is on the wall, even when nobody moved its status on.
  const here = devices.filter(
    (d) =>
      d.status !== 'faulty' &&
      d.status !== 'lost' &&
      (!NOT_ON_SITE.has(d.status) || d.platformStatus !== null || points.has(d.sn)),
  );
  const equipment: EquipmentRow[] = here
    .map((d) => {
      const point = points.get(d.sn);
      const place = [point?.zoneId ? zones.get(point.zoneId) : undefined, point?.location]
        .filter(Boolean)
        .join(', ');
      const gates = [...new Set(d.channels.flatMap((c) => (c.gate ? [c.gate] : [])))].join(', ');
      return {
        sn: d.sn,
        model: d.model,
        mac: d.mac,
        pointNo: point?.pointNo ?? null,
        place: place || gates || null,
      };
    })
    .sort((a, b) => (a.pointNo ?? Infinity) - (b.pointNo ?? Infinity) || a.sn.localeCompare(b.sn));

  const known = new Set(equipment.map((e) => e.sn));
  const nameOf = (x: { sn: string | null; place: string | null }) => x.place ?? x.sn ?? '';
  const last = new Map<string, TestRow>();
  for (const x of [...(accuracy?.tests ?? [])].sort((a, b) => a.windowTo.localeCompare(b.windowTo)))
    if (x.sn === null || known.has(x.sn))
      last.set(`${nameOf(x).toLowerCase()} ${x.metric}`, {
        name: nameOf(x),
        sn: x.sn,
        metric: x.metric,
        on: x.windowTo.slice(0, 10),
        system: x.systemCount,
        manual: x.manualCount,
        percent: x.percent,
        min: accuracy?.thresholds.find((y) => y.metric === x.metric)?.minPercent ?? null,
        verdict: x.verdict,
      });
  const tests = [...last.values()].sort(
    (a, b) => a.name.localeCompare(b.name) || a.metric.localeCompare(b.metric),
  );
  const tested = new Set(tests.flatMap((x) => [x.sn, x.name.toLowerCase()]));
  const dayOf = (step: string) => life.steps.find((s) => s.step === step)?.doneOn ?? null;
  const sns = (rows: readonly { sn: string }[]) => [...new Set(rows.map((r) => r.sn))];
  const gaps: readonly (readonly [Missing, readonly string[] | boolean])[] = [
    ['notInstalled', dayOf('installed') === null],
    ['noDevices', equipment.length === 0],
    ['noMac', sns(equipment.filter((e) => e.mac === null))],
    ['noPlace', sns(equipment.filter((e) => e.place === null))],
    ['noTest', sns(equipment.filter((e) => !tested.has(e.sn) && !tested.has(e.place?.toLowerCase() ?? '')))],
    ['belowThreshold', sns(tests.flatMap((x) => (x.verdict === 'failed' ? [{ sn: x.name }] : [])))],
    ['noThreshold', tests.some((x) => x.min === null)],
  ];
  return {
    equipment,
    models: [...new Set(equipment.map((e) => e.model))]
      .sort()
      .map((model) => ({ model, count: equipment.filter((e) => e.model === model).length })),
    tests,
    installedOn: dayOf('installed'),
    calibratedOn: dayOf('calibrated'),
    acceptedOn: dayOf('accepted'),
    missing: gaps.flatMap(([key, found]) =>
      found === true
        ? [{ key, sns: [] as readonly string[] }]
        : found && found.length > 0
          ? [{ key, sns: found }]
          : [],
    ),
  };
}
