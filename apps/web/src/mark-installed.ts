// Installed on many stores at once (Vlad, 24 Dec): each store is its own record, so one refusal stops nobody else.
import type { writeLifecycle } from './api.ts';

export interface InstalledProof {
  readonly doneOn: string;
  readonly evidenceKind: string;
  readonly evidence: string;
}
export interface MarkedStore {
  readonly siteId: string;
  readonly projectId: string;
}

/** Records "installed" with the steps missed before it; returns the stores OCS did not take. */
export async function markInstalled(
  stores: readonly MarkedStore[],
  proof: InstalledProof,
  write: typeof writeLifecycle,
): Promise<{ done: number; refused: string[] }> {
  const refused: string[] = [];
  for (const s of stores) {
    const r = await write('POST', s.siteId, 'steps', {
      ...proof,
      step: 'installed',
      withEarlier: true,
    }).catch(() => 'failed');
    if (r !== 'ok') refused.push(s.projectId);
  }
  return { done: stores.length - refused.length, refused };
}
