// MI-6: a workbook the market returned: compared first (nothing is stored), then saved store by store.
export interface WorkbookChange {
  readonly field: string;
  readonly label: string;
  readonly was: unknown;
  readonly value: unknown;
  readonly from: string;
  readonly to: string;
  /** The answer changed in OCS after the file was made. */
  readonly newer: boolean;
}
export interface WorkbookStore {
  readonly requestId: string;
  readonly projectId: string;
  readonly store: string;
  readonly form: string;
  readonly changes: readonly WorkbookChange[];
}
export interface WorkbookComparison {
  readonly stores: readonly WorkbookStore[];
  readonly problems: readonly {
    readonly sheet: string;
    readonly projectId: string | null;
    readonly question: string | null;
    readonly text: string | null;
    readonly why: 'sheet_unknown' | 'store_unknown' | 'store_twice' | 'question_unknown' | 'not_readable';
  }[];
}
export type WorkbookFailure = 'not_a_workbook' | 'too_big' | 'failed';

export async function compareMarketWorkbook(
  clientId: string,
  countryCode: string,
  file: File,
): Promise<WorkbookComparison | WorkbookFailure> {
  const body = new FormData();
  body.set('file', file);
  const res = await fetch(
    `/api/clients/${encodeURIComponent(clientId)}/markets/${countryCode}/forms/compare`,
    {
      method: 'POST',
      body,
    },
  );
  if (res.ok) return (await res.json()) as WorkbookComparison;
  return res.status === 400 ? 'not_a_workbook' : res.status === 413 ? 'too_big' : 'failed';
}

export const changeKey = (s: WorkbookStore, c: WorkbookChange) => `${s.requestId}:${c.field}`;
/** Ticked at first: every change, except one on top of an answer that is newer than the file. */
export const firstChoice = (found: WorkbookComparison) =>
  new Set(found.stores.flatMap((s) => s.changes.filter((c) => !c.newer).map((c) => changeKey(s, c))));

/** Saves the ticked changes; gives the Project IDs of the stores that were refused (an answer changed meanwhile). */
export async function saveMarketWorkbook(
  found: WorkbookComparison,
  chosen: ReadonlySet<string>,
  fileName: string,
): Promise<{ saved: number; refused: string[] }> {
  let saved = 0;
  const refused: string[] = [];
  for (const s of found.stores) {
    const answers = s.changes
      .filter((c) => chosen.has(changeKey(s, c)))
      .map(({ field, value, was }) => ({ field, value, was }));
    if (answers.length === 0) continue;
    const res = await fetch(`/api/forms/requests/${encodeURIComponent(s.requestId)}/workbook`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ fileName, answers }),
    }).catch(() => undefined);
    if (res?.ok) saved += ((await res.json()) as { saved: number }).saved;
    else refused.push(s.projectId);
  }
  return { saved, refused };
}
