// The view "Waiting for calibration" of Projects (Vlad, 25 Dec): its groups, what may be recorded for the ticked stores, and
// the hours of access left. The client opens access for a store and its role for some hours (48 by default).
import type { CalibrationQueueRow, writeCalibration } from './api.ts';
import type { MarkedStore } from './mark-installed.ts';

/** In the order the calibration team needs them: what can be done now comes first. */
const STATES = [
  'ready',
  'access_open',
  'access_planned',
  'requested',
  'to_request',
  'access_ended',
  'waiting_dpia',
] as const satisfies readonly CalibrationQueueRow['state'][];
export const stateRank = (state: CalibrationQueueRow['state']) => String(STATES.indexOf(state));
export const stateOfRank = (rank: string) => STATES[Number(rank)] ?? 'to_request';

export type CalibrationStep = 'request' | 'access' | 'complete';
/** Which step can be recorded for a store; the server checks again. */
export function canRecord(row: CalibrationQueueRow | undefined, step: CalibrationStep): boolean {
  // Once a large site goes shop by shop, it is recorded on the store itself (D-98).
  if (!row || row.partsDone > 0 || row.partsUnderWay.length > 0) return false;
  if (step === 'request') return row.requestedOn === null;
  if (step === 'complete')
    return row.state === 'ready' || row.state === 'access_open' || row.state === 'access_ended';
  return row.requestedOn !== null && row.state !== 'waiting_dpia';
}

/** Whole hours until then, rounded down: never more than there are. */
export const hoursLeft = (until: string, now: Date) =>
  Math.max(0, Math.floor((Date.parse(until) - now.getTime()) / 3_600_000));

/** The same step for many stores: each is its own record, so one refusal stops nobody else. */
export async function recordCalibration(
  stores: readonly MarkedStore[],
  step: CalibrationStep,
  input: Record<string, unknown>,
  write: typeof writeCalibration,
): Promise<{ done: number; refused: string[] }> {
  const refused: string[] = [];
  for (const s of stores) {
    const r = await write(s.siteId, step, input).catch(() => 'failed');
    if (r !== 'ok') refused.push(s.projectId);
  }
  return { done: stores.length - refused.length, refused };
}
