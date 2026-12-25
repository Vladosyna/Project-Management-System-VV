// UX audit (22 Dec), step 1: the view and the filters of a list live in the address, so a link opens the same rows and
// Back returns to them. An empty value leaves the address.
import { useNavigate, useRouterState } from '@tanstack/react-router';

export function withParams(search: string, change: Readonly<Record<string, string>>): Record<string, string> {
  const params = new URLSearchParams(search);
  for (const [key, value] of Object.entries(change)) {
    if (value) params.set(key, value);
    else params.delete(key);
  }
  return Object.fromEntries(params);
}

export function useAddress() {
  const search = useRouterState({ select: (s) => s.location.searchStr });
  const path = useRouterState({ select: (s) => s.location.pathname });
  const navigate = useNavigate();
  const params = new URLSearchParams(search);
  return {
    get: (key: string) => params.get(key) ?? '',
    /** A filter replaces the history entry: Back leaves the list instead of undoing filters one by one.
     *  The page stays where it is: the router would otherwise go to its top after each filter or saved step. */
    set: (change: Readonly<Record<string, string>>) => {
      void navigate({ to: path, search: withParams(search, change), replace: true, resetScroll: false });
    },
    /** Opening a record is a step of its own: Back closes it. */
    open: (change: Readonly<Record<string, string>>) => {
      void navigate({ to: path, search: withParams(search, change) });
    },
  };
}
