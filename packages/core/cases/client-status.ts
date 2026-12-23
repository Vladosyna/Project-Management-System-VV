// case-rules "Visibility": the five simple states a client sees, in its own view and in an e-mail draft.
import type { CaseRow } from './repository.ts';

export function clientStatus(c: CaseRow) {
  if (c.status === 'resolved' || c.status === 'closed') return 'resolved' as const;
  if (c.status === 'fix_ready' || c.status === 'verifying') return 'fix_in_progress' as const;
  if (c.status === 'waiting' && c.waitingOn === 'client') return 'waiting_on_you' as const;
  if (c.status === 'new' || c.status === 'triaged') return 'received' as const;
  return 'investigating' as const;
}
