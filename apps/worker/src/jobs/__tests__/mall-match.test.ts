// Daily mall match (Vlad, 24 Dec): which mall on the device platform is which store, by name. Invented names only.
import { describe, expect, it } from 'vitest';
import { Conflict } from '@ocs/core/kernel';
import { genericWords, mallRef, matchMalls, runMallMatchJob } from '../mall-match.ts';

const store = (n: number, name: string) => ({
  siteId: `site-${String(n)}`,
  projectId: `P-${String(n)}`,
  clientId: 'client-a',
  name,
});
const mall = (n: number, plazaName: string) => ({ plazaUnid: `mall-${String(n)}`, plazaName });
// The brand is in most mall names, as on the platform; filler malls make it a shared word.
const filler = Array.from({ length: 6 }, (_, n) => mall(100 + n, `Acme Island Town ${String(n)}`));
/** One mall of the client is linked already, so its brand is known. */
const own = [{ siteId: 'site-100', clientId: 'client-a', platformRef: 'mall-100' }];

describe('matchMalls', () => {
  it('learns the brand from the mall list and keeps the place', () => {
    const g = genericWords([...filler, mall(1, 'Acme Boutique Northgate')].map((m) => m.plazaName));
    expect(['acme', 'boutique', 'northgate'].map((w) => g.has(w))).toEqual([true, true, false]);
  });

  it('the same name without brand, kind, case, spacing or brackets is one store', () => {
    const r = matchMalls(
      [store(1, 'Northgate'), store(2, 'Lake  Park (XX)')],
      [...filler, mall(1, 'Acme Boutique NORTHGATE'), mall(2, 'Acme Store Lake Park')],
      own,
    );
    expect(r.exact.map((e) => [e.store.siteId, e.mall.plazaUnid])).toEqual([
      ['site-1', 'mall-1'],
      ['site-2', 'mall-2'],
    ]);
    expect(r.likely).toEqual([]);
  });

  it('a mall already linked is never offered; a near name is for a person; two candidates are none', () => {
    const r = matchMalls(
      [store(1, 'Northgate'), store(2, 'Riverside Centre'), store(3, 'Harbour')],
      [
        ...filler,
        mall(1, 'Acme Northgate'),
        mall(2, 'Acme Riverside'),
        mall(3, 'Acme Harbour East'),
        mall(4, 'Acme Harbour West'),
      ],
      [...own, { clientId: 'client-a', platformRef: 'mall-1' }],
    );
    expect(r.exact).toEqual([]);
    expect(r.likely.map((e) => [e.store.siteId, e.mall.plazaUnid])).toEqual([['site-2', 'mall-2']]);
  });

  it("another client's mall in the same place, and a brand nobody linked yet, are for a person", () => {
    const other = Array.from({ length: 6 }, (_, n) => mall(200 + n, `Bravo Place ${String(n)}`));
    const malls = [...filler, ...other, mall(1, 'Bravo Northgate')];
    for (const [name, linked] of [
      ['Northgate', own],
      ['Acme Northgate', own],
      ['Northgate', []],
    ] as const) {
      const r = matchMalls([store(1, name)], malls, linked);
      expect(r.exact).toEqual([]);
      expect(r.likely).toHaveLength(1);
    }
    expect(matchMalls([store(1, 'Bravo Northgate')], malls, []).exact).toHaveLength(1);
  });

  it('a mall the platform calls closed is no candidate: a store that moved gets its new mall', () => {
    const old = { ...mall(1, 'Acme Northgate'), plazaStatus: 2 };
    const r = matchMalls([store(1, 'Northgate')], [...filler, old, mall(2, 'Acme Boutique Northgate')], own);
    expect(r.exact.map((e) => e.mall.plazaUnid)).toEqual(['mall-2']);
    expect(matchMalls([store(1, 'Northgate')], [...filler, old], own)).toEqual({ exact: [], likely: [] });
  });

  it('two stores with the same name are not linked by the system', () => {
    const r = matchMalls(
      [store(1, 'Northgate'), store(2, 'Northgate')],
      [...filler, mall(1, 'Acme Northgate')],
      own,
    );
    expect(r.exact).toEqual([]);
    expect(r.likely).toHaveLength(2);
  });
});

function kernel(state: { unlinked: ReturnType<typeof store>[]; linked: typeof own }) {
  const calls: { name: string; input: unknown }[] = [];
  return {
    calls,
    kernel: {
      read: () => Promise.resolve(state),
      execute: (cmd: { name: string }, _actor: unknown, input: { siteId?: string }) => {
        calls.push({ name: cmd.name, input });
        if (cmd.name === 'org.site.setDeviceAlerts' && input.siteId === 'site-9')
          return Promise.reject(new Conflict('this mall is already linked'));
        if (cmd.name === 'work.alert.raise') return Promise.resolve({ created: [{}] });
        if (cmd.name === 'work.alert.resolve') return Promise.resolve({ withdrawn: [] });
        return Promise.resolve({});
      },
    },
  };
}
const platform = (malls: ReturnType<typeof mall>[]) => ({
  malls: () => Promise.resolve(malls),
  areas: () => Promise.resolve([]),
  gates: () => Promise.resolve([]),
  devices: () => Promise.resolve([]),
});

describe('runMallMatchJob', () => {
  it('links exact names alerts off, asks the PM about a likely one, withdraws the rest', async () => {
    const k = kernel({
      unlinked: [store(1, 'Northgate'), store(2, 'Riverside Centre'), store(3, 'Nowhere')],
      linked: [{ siteId: 'site-0', clientId: 'client-a', platformRef: 'mall-0' }],
    });
    const run = await runMallMatchJob(
      k.kernel as never,
      platform([...filler, mall(0, 'Acme Old'), mall(1, 'Acme Northgate'), mall(2, 'Acme Riverside')]),
    );
    const link = { siteId: 'site-1', platformRef: 'mall-1', alertsEnabled: false };
    expect(k.calls.find((c) => c.name === 'org.site.setDeviceAlerts')?.input).toEqual(link);
    const raised = k.calls.find((c) => c.name === 'work.alert.raise')?.input as {
      alerts: { ref: string; level: string }[];
    };
    expect(raised.alerts.map((a) => [a.ref, a.level])).toEqual([[mallRef('site-2'), 'P2']]);
    const resolved = k.calls.find((c) => c.name === 'work.alert.resolve')?.input as { refs: string[] };
    expect(resolved.refs.sort()).toEqual([mallRef('site-0'), mallRef('site-1'), mallRef('site-3')]);
    expect(run).toMatchObject({ unlinked: 3, linked: 1, likely: 1, raised: 1 });
  });

  it('a store a person linked meanwhile does not stop the run', async () => {
    const k = kernel({ unlinked: [store(9, 'Northgate'), store(1, 'Lake Park')], linked: own });
    const run = await runMallMatchJob(
      k.kernel as never,
      platform([...filler, mall(9, 'Acme Northgate'), mall(1, 'Acme Lake Park')]),
    );
    expect(run.linked).toBe(1);
  });
});
