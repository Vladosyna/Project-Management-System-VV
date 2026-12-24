// Vlad, 24 Dec: the open suggestions of a Market Input form accepted in one press, as many as the person saw. Each one is its
// own decision with its own line in the audit log (D-56 (2)); one that is refused stays open and does not hold the others.
import { decideMarketProposal, loadMarketProposals, type MarketProposal } from './api.ts';

/** Two suggestions for one question contradict each other: a person chooses, so neither goes with the rest. */
export const acceptable = (list: readonly MarketProposal[]) =>
  list.filter((p) => list.filter((x) => x.field === p.field).length === 1);

/** How many could not be accepted. */
export async function acceptSuggestions(list: readonly MarketProposal[]): Promise<number> {
  let left = 0;
  for (const p of list) {
    const r = await decideMarketProposal(p.id, { decision: 'accepted' }).catch(() => 'failed' as const);
    if (r !== 'ok') left += 1;
  }
  return left;
}

/** The same for a form known by its request; `seen`: the ids on the screen, so one that came since is not accepted unread. */
export async function acceptForm(requestId: string, seen: ReadonlySet<string>): Promise<number> {
  const open = ((await loadMarketProposals(requestId)) ?? []).filter((p) => seen.has(p.id));
  const good = acceptable(open);
  return open.length - good.length + (await acceptSuggestions(good));
}
