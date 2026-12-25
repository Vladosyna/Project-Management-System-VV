// The reports open with a client chosen: the last one this person looked at in this browser, or the only one there is
// (visual audit of 25 Dec, step 3). Only its id is kept.
import { useState } from 'react';

const KEY = 'ocs.report.client';
const saved = () => {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null; // storage switched off
  }
};

/** What to open with: the choice of this visit ('' = none on purpose), then the last one, then the only one. */
export function firstClient(
  clients: readonly { readonly id: string }[],
  chosen: string | null,
  last: string | null,
): string {
  if (chosen !== null) return chosen;
  if (clients.some((c) => c.id === last)) return last ?? '';
  return clients.length === 1 ? (clients[0]?.id ?? '') : '';
}

export function useReportClient(clients: readonly { readonly id: string }[]) {
  const [chosen, setChosen] = useState<string | null>(null);
  const [last] = useState(saved);
  const choose = (id: string) => {
    setChosen(id);
    try {
      if (id) localStorage.setItem(KEY, id);
    } catch {
      // Not remembered: the person chooses again next time.
    }
  };
  return [firstClient(clients, chosen, last), choose] as const;
}
