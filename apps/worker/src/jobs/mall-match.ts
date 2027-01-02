// Which mall on the device platform is which store in OCS (Vlad, 24 Dec): by name. The platform spells the same store
// differently (the brand and the kind of store before the place, full-width spaces, a country code in brackets), so names
// are compared without case, spacing and brackets, and without the words most mall names share. Only a mall no store uses
// yet, and that the platform does not call closed, is matched. Once a day: one store, one free mall, the same name and no foreign brand -> linked by the system, alerts
// off (a person switches them on). A likely pair -> a P2 action for the store's PM to check and link on the store page.
// Logs carry counts, never names.
import { DomainError, systemActor, type Kernel } from '@ocs/core/kernel';
import { mallMatch } from '@ocs/core/devices';
import { setDeviceAlerts } from '@ocs/core/org';
import { raiseAlert, resolveAlert } from '@ocs/core/work';
import { storeStatusOf, type DevicePlatform } from '../adapters/device-platform/index.ts';

/** Words for the kind of store, not the place. */
const KINDS = ['boutique', 'btq', 'store', 'shop', 'island', 'flagship', 'corner'];
/** A word in this share of the mall names (and in five at least) is the brand or the format, not the store. */
const SHARED = 0.1;

function tokens(name: string): string[] {
  return name
    .normalize('NFKC')
    .toLowerCase()
    .replace(/\(.*?\)/g, ' ')
    .replace(/[・･]/g, '')
    .split(/[^\p{L}\p{N}]+/u)
    .filter((w) => w !== '');
}

/** The words that say nothing about which store: the kinds, and those most mall names share. */
export function genericWords(mallNames: readonly string[]): ReadonlySet<string> {
  const seen = new Map<string, number>();
  for (const n of mallNames) for (const w of new Set(tokens(n))) seen.set(w, (seen.get(w) ?? 0) + 1);
  const shared = [...seen].filter(([, k]) => k >= 5 && k >= mallNames.length * SHARED).map(([w]) => w);
  return new Set([...KINDS, ...shared]);
}

export interface StoreToMatch {
  readonly siteId: string;
  readonly projectId: string;
  readonly clientId: string;
  readonly name: string;
}
export interface MallToMatch {
  readonly plazaUnid: string;
  readonly plazaName: string;
  readonly plazaStatus?: number | string | null | undefined;
}
export interface MallMatches {
  /** One store, one mall, the same name: linked by the system. */
  readonly exact: { store: StoreToMatch; mall: MallToMatch }[];
  /** Every word of one name is in the other, and only one mall fits: a person checks. */
  readonly likely: { store: StoreToMatch; mall: MallToMatch }[];
}

export function matchMalls(
  stores: readonly StoreToMatch[],
  malls: readonly MallToMatch[],
  linked: readonly { readonly clientId: string; readonly platformRef: string }[],
): MallMatches {
  const generic = genericWords(malls.map((m) => m.plazaName));
  const words = (name: string) => tokens(name).filter((w) => !generic.has(w));
  const key = (name: string) => words(name).join('');
  const usedBy = new Map(linked.map((l) => [l.platformRef, l.clientId]));
  const free = malls.filter((m) => !usedBy.has(m.plazaUnid) && storeStatusOf(m) !== 'closed');
  // The key leaves the brand out, and the platform holds malls of every client: another client's mall in the same street has
  // the same key. The system links only when the brand is in the store's name or on the client's malls linked already.
  const shared = (name: string) => tokens(name).filter((w) => generic.has(w) && !KINDS.includes(w));
  const sameBrand = (store: StoreToMatch, mall: MallToMatch) => {
    const own = malls.filter((m) => usedBy.get(m.plazaUnid) === store.clientId).map((m) => m.plazaName);
    const known = new Set([store.name, ...own].flatMap(shared));
    const its = shared(mall.plazaName);
    return its.every((w) => known.has(w)) && shared(store.name).every((w) => its.includes(w));
  };
  const exact: MallMatches['exact'] = [];
  const likely: MallMatches['likely'] = [];
  for (const store of stores) {
    const mine = words(store.name);
    const k = mine.join('');
    if (k === '') continue;
    const same = free.filter((m) => key(m.plazaName) === k);
    // The same name twice on either side is no proof: a person checks.
    const twin = stores.filter((s) => key(s.name) === k).length > 1;
    const [one] = same;
    if (same.length === 1 && one && !twin && sameBrand(store, one)) {
      exact.push({ store, mall: one });
      continue;
    }
    const inside = (a: string[], b: string[]) => a.length > 0 && a.every((w) => b.includes(w));
    const near = free.filter((m) => {
      const theirs = words(m.plazaName);
      return inside(mine, theirs) || inside(theirs, mine);
    });
    const candidates = same.length > 0 ? same : near;
    const [only] = candidates;
    if (candidates.length === 1 && only && mine.some((w) => w.length >= 4))
      likely.push({ store, mall: only });
  }
  return { exact, likely };
}
export const mallRef = (siteId: string) => `MALL:${siteId}`;

export async function runMallMatchJob(kernel: Pick<Kernel, 'execute' | 'read'>, platform: DevicePlatform) {
  const actor = systemActor('mall-match');
  const { unlinked, linked } = await kernel.read(mallMatch, actor, {});
  const malls = await platform.malls();
  const { exact, likely } = matchMalls(unlinked, malls, linked);
  let linkedNow = 0;
  for (const { store, mall } of exact) {
    try {
      const input = { siteId: store.siteId, platformRef: mall.plazaUnid, alertsEnabled: false };
      await kernel.execute(setDeviceAlerts, actor, input, 'system');
      linkedNow += 1;
    } catch (e) {
      if (!(e instanceof DomainError)) throw e; // a person linked it meanwhile: next run sees it
    }
  }
  const alerts = likely.map(({ store, mall }) => ({
    siteId: store.siteId,
    ref: mallRef(store.siteId),
    level: 'P2' as const,
    title:
      `${store.projectId}: may be "${mall.plazaName}" on the device platform — check and link it on the store page`.slice(
        0,
        300,
      ),
  }));
  const raised =
    alerts.length > 0 ? (await kernel.execute(raiseAlert, actor, { alerts }, 'system')).created.length : 0;
  // Linked, or no candidate any more: its action goes.
  const open = new Set(likely.map((l) => l.store.siteId));
  const refs = [...linked.map((l) => l.siteId), ...unlinked.map((s) => s.siteId)]
    .filter((id) => !open.has(id))
    .map(mallRef);
  const withdrawn =
    refs.length > 0
      ? (await kernel.execute(resolveAlert, actor, { refs, reason: 'Store linked to its mall' }, 'system'))
          .withdrawn.length
      : 0;
  return {
    malls: malls.length,
    unlinked: unlinked.length,
    linked: linkedNow,
    likely: likely.length,
    raised,
    withdrawn,
  };
}
