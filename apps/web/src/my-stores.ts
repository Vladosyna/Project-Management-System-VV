// D-89: a store has one main PM and may have PMs beside. Both count as "my stores", and so do the stores of an engineer (D-98); a person may look at one kind only.
import type { SiteSummary } from './api.ts';

export const MY_STORES = ['mine', 'main', 'beside'] as const;
export type MyStores = (typeof MY_STORES)[number];
type Store = Pick<SiteSummary, 'pmId' | 'extraPmIds' | 'engineerId'>;

const isBeside = (s: Store, userId: string) => (s.extraPmIds ?? []).includes(userId);
export const isMyStore = (s: Store, userId: string) =>
  s.pmId === userId || s.engineerId === userId || isBeside(s, userId);

/** Whether a store belongs to the chosen kind; '' shows every store. */
export function inMyStores(s: Store | undefined, which: string, userId: string): boolean {
  if (which === '') return true;
  if (!s) return false;
  return which === 'main'
    ? s.pmId === userId
    : which === 'beside'
      ? isBeside(s, userId)
      : isMyStore(s, userId);
}
