// UX audit (22 Dec), step 1: the questions a PM asks of the store list, each as a view with its count. An installed or
// accepted store no longer waits for a date or a PO.
import type { GateMark } from '@ocs/ui';
import type { CommercialPortfolioRow, ProgrammeTrackerRow, SiteLifecycle } from './api.ts';

/** The first is the one Projects opens with: work only, the finished stores have their own (audit of 25 Dec). */
export const PROJECT_VIEWS = [
  'toInstall',
  'soon',
  'atRisk',
  'passed',
  'noDate',
  'noPm',
  'noStep',
  'noPo',
  'installed',
  'calibration',
  'cameras',
  'paused',
  'all',
] as const;
/** What a store lacks: one filter instead of four tabs, so the views stay on one line (visual audit, 26 Dec). */
export const MISSING_VIEWS: readonly ProjectView[] = ['noDate', 'noPm', 'noStep', 'noPo'];
export type ProjectView = (typeof PROJECT_VIEWS)[number];

export interface ViewFacts {
  readonly today: string;
  /** Undefined while the project managers are not loaded: no "No PM" view. */
  readonly pmOf: ReadonlyMap<string, string | null> | undefined;
  /** Undefined while the actions are not loaded: no "No next step" view. */
  readonly hasStep: ((projectId: string) => boolean) | undefined;
  /** Undefined when the role may not see commercial data: no "No client PO" view. */
  readonly hasPo: ((siteId: string) => boolean) | undefined;
  /** Undefined when the role may not see calibrations: no "Waiting for calibration" view. */
  readonly toCalibrate: ((siteId: string) => boolean) | undefined;
  /** Undefined when the role may not see them: no "Cameras to check" view (D-98). */
  readonly camerasToCheck: ((siteId: string) => boolean) | undefined;
}
const SOON_DAYS = 14;
export const isDone = (r: ProgrammeTrackerRow) => r.stage === 'installed' || r.stage === 'accepted';

/** The planned date is gone and the store is not installed (visual audit, 23 Dec, item 5). */
export const datePassed = (r: ProgrammeTrackerRow, today: string) =>
  r.status === 'open' &&
  !isDone(r) &&
  r.plannedInstallationDate !== null &&
  r.plannedInstallationDate < today;

/** The stores in work, each counted once: the four figures add up to all of them (item 4). */
export function storeCounts(rows: readonly ProgrammeTrackerRow[], today: string) {
  const open = rows.filter((r) => r.status === 'open');
  const installed = open.filter(isDone).length;
  const passed = open.filter((r) => datePassed(r, today)).length;
  const undated = open.filter((r) => !isDone(r) && r.plannedInstallationDate === null).length;
  return { all: open.length, installed, passed, undated, dated: open.length - installed - passed - undated };
}

export function inView(r: ProgrammeTrackerRow, view: ProjectView, f: ViewFacts): boolean {
  const date = r.plannedInstallationDate;
  // D-69 (3): a store on hold or closed is in its own view and in no other count.
  if (r.status !== 'open' || view === 'paused') return r.status !== 'open' && view === 'paused';
  if (view === 'all') return true;
  if (view === 'installed') return isDone(r);
  if (view === 'noPm') return f.pmOf !== undefined && !f.pmOf.get(r.siteId);
  if (view === 'calibration') return f.toCalibrate?.(r.siteId) ?? false;
  if (view === 'cameras') return f.camerasToCheck?.(r.siteId) ?? false;
  if (isDone(r)) return false;
  if (view === 'toInstall') return true;
  if (view === 'noStep') return f.hasStep !== undefined && !f.hasStep(r.projectId);
  if (view === 'soon') {
    const until = new Date(Date.parse(f.today) + SOON_DAYS * 86_400_000).toISOString().slice(0, 10);
    return date !== null && date >= f.today && date <= until;
  }
  if (view === 'atRisk') return r.readinessAtRisk;
  if (view === 'passed') return datePassed(r, f.today);
  if (view === 'noDate') return date === null;
  return f.hasPo !== undefined && !f.hasPo(r.siteId);
}

/** The views this person can use, with how many of the rows each holds; an empty one only while it is open. */
export function viewCounts(rows: readonly ProgrammeTrackerRow[], f: ViewFacts, current?: ProjectView) {
  return PROJECT_VIEWS.filter(
    (v) =>
      (v !== 'noPm' || f.pmOf !== undefined) &&
      (v !== 'noPo' || f.hasPo !== undefined) &&
      (v !== 'calibration' || f.toCalibrate !== undefined) &&
      (v !== 'cameras' || f.camerasToCheck !== undefined) &&
      (v !== 'noStep' || f.hasStep !== undefined),
  )
    .map((view) => ({ view, count: rows.filter((r) => inView(r, view, f)).length }))
    .filter((v) => v.count > 0 || ['toInstall', 'all', current].includes(v.view));
}

/** The gates of a store as slashes: the current one turns amber when readiness is at risk (R9). */
export function gateMarks(gates: ProgrammeTrackerRow['gates'], atRisk: boolean): GateMark[] {
  return gates.map((g) => ({
    key: g.name,
    name: g.name,
    state: g.status === 'passed' ? 'done' : g.status === 'current' ? (atRisk ? 'risk' : 'current') : 'todo',
  }));
}

/** The gates of one store with the date each was passed, for its header and overview. */
export function storeGates(
  life: Pick<SiteLifecycle, 'gates' | 'readinessAtRisk'>,
  day: (date: string) => string,
): GateMark[] {
  const marks = gateMarks(life.gates, life.readinessAtRisk);
  return life.gates.map((g, i) => ({
    ...(marks[i] ?? { name: g.name, state: 'todo' }),
    key: g.key,
    ...(g.doneOn ? { note: day(g.doneOn) } : {}),
  }));
}

/** Quoted against the plan (visual audit, step 4): open stores with a quotation or a PO and no installation date; true = ordered. */
export const quotedWithoutDate = (
  rows: readonly ProgrammeTrackerRow[],
  money: readonly Pick<CommercialPortfolioRow, 'siteId' | 'quoteCount' | 'poCount'>[],
): ReadonlyMap<string, boolean> => {
  const undated = new Set(
    rows
      .filter((r) => r.status === 'open' && !isDone(r) && r.plannedInstallationDate === null)
      .map((r) => r.siteId),
  );
  return new Map(
    money
      .filter((m) => undated.has(m.siteId) && (m.quoteCount > 0 || m.poCount > 0))
      .map((m) => [m.siteId, m.poCount > 0]),
  );
};
