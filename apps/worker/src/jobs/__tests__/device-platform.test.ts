// Device platform job: what it asks core to do, given the fake platform. Core commands have their own
// integration tests; here a recording kernel stands in for them.
import { describe, expect, it } from 'vitest';
import { fakeDevicePlatform, PlatformError, sampleWorld } from '../../adapters/device-platform/index.ts';
import { closedRef, r15Ref, r58Ref, runDevicePlatformJob, setupGaps } from '../device-platform.ts';

interface Call {
  name: string;
  input: Record<string, unknown>;
}

function recordingKernel(answers: {
  sites: {
    siteId: string;
    projectId: string;
    platformRef: string;
    alertsEnabled: boolean;
    status?: string;
    engineerId?: string | null;
  }[];
  sync?: Partial<{ offlineEnded: unknown[]; notRegistered: string[]; notOnPlatform: string[] }>;
  due?: unknown[];
  failZonesFor?: string;
  gap?: object;
}) {
  const calls: Call[] = [];
  const reply = (name: string, input: Record<string, unknown>): unknown => {
    calls.push({ name, input });
    if (name === 'devices.platformSites.read') return answers.sites;
    if (name === 'lifecycle.calibrationGaps.read')
      return {
        stores: answers.sites.map((s) => ({
          ...{ siteId: s.siteId, calibrated: false, runningId: null, r3: false, r50: false },
          ...answers.gap,
        })),
      };
    if (name === 'devices.offline.due') return answers.due ?? [];
    if (name === 'devices.platform.syncZones' && input.siteId === answers.failZonesFor)
      throw new Error('boom');
    if (name === 'devices.platform.syncDevices') {
      return { offlineEnded: [], notRegistered: [], notOnPlatform: [], ...answers.sync };
    }
    if (name === 'work.alert.resolve') return { withdrawn: [{ ref: 'x', actionId: 'y' }] };
    if (name === 'work.alert.raise') return { created: [{}], existing: 0, skipped: [] };
    return {};
  };
  const kernel = {
    execute: (cmd: { name: string }, _actor: unknown, input: unknown) =>
      Promise.resolve(reply(cmd.name, input as Record<string, unknown>)),
    read: (query: { name: string }, _actor: unknown, input: unknown) =>
      Promise.resolve(reply(query.name, input as Record<string, unknown>)),
  };
  return { kernel: kernel as unknown as Parameters<typeof runDevicePlatformJob>[0], calls };
}

const site = {
  siteId: 'site-a',
  projectId: 'CLIENTA-ES-MAD-001',
  platformRef: 'mall-a',
  alertsEnabled: true,
};
const of = (calls: Call[], name: string) => calls.filter((c) => c.name === name).map((c) => c.input);

describe('device platform job', () => {
  it("syncs a linked mall's zones (stores, mall and store gates) and devices, as the platform names them", async () => {
    const k = recordingKernel({ sites: [site] });
    await runDevicePlatformJob(k.kernel, fakeDevicePlatform(sampleWorld()));
    expect(of(k.calls, 'devices.platform.syncZones')).toEqual([
      {
        siteId: 'site-a',
        zones: [
          { ref: 'store-a1', kind: 'area', name: 'Store A1' },
          { ref: 'gate-1', kind: 'gate', name: 'Gate 1', entrance: true },
          { ref: 'gate-2', kind: 'gate', name: 'Gate 2', entrance: false },
        ],
      },
    ]);
    const [devices] = of(k.calls, 'devices.platform.syncDevices');
    expect(devices?.devices).toEqual([
      {
        sn: 'SN-0001',
        model: 'G6',
        status: 'online',
        channels: [{ no: 1, gateRef: 'gate-1' }],
        mac: '00-10-ff-00-00-01',
        ip: '192.168.2.10',
      },
      {
        sn: 'SN-0002',
        model: 'G6',
        status: 'online',
        channels: [{ no: 1, gateRef: 'gate-2' }],
        mac: '00-10-ff-00-00-01',
        ip: '192.168.2.10',
      },
    ]);
  });

  it('withdraws the R15 action of a device back online, and raises R15 for devices offline > 24 h', async () => {
    const k = recordingKernel({
      sites: [site],
      sync: { offlineEnded: [{ deviceId: 'd1', sn: 'SN-0001', offlineSince: '2026-11-12T08:00:00.000Z' }] },
      due: [
        {
          deviceId: 'd2',
          sn: 'SN-0002',
          siteId: 'site-a',
          projectId: 'CLIENTA-ES-MAD-001',
          pmId: 'pm',
          offlineSince: new Date('2026-11-11T07:30:00Z'),
        },
      ],
    });
    const run = await runDevicePlatformJob(k.kernel, fakeDevicePlatform(sampleWorld()));
    expect(of(k.calls, 'work.alert.resolve')[0]).toEqual({
      refs: [r15Ref('d1', '2026-11-12T08:00:00.000Z')],
      reason: 'Device back online',
    });
    expect(of(k.calls, 'work.alert.raise').at(-1)).toEqual({
      alerts: [
        {
          siteId: 'site-a',
          ref: 'R15:d2:2026-11-11T07:30:00.000Z',
          title: 'Device SN-0002 on CLIENTA-ES-MAD-001 offline since 2026-11-11 07:30 UTC — find the cause',
          level: 'P1',
        },
      ],
    });
    expect(run.offlineRaised).toBe(1);
  });

  it("D-98: the store's engineer gets the actions about its devices, the PM only where there is none", async () => {
    const due = { sn: 'SN-0002', projectId: 'CLIENTA-ES-MAD-001', pmId: 'pm', offlineSince: new Date(0) };
    const k = recordingKernel({
      sites: [{ ...site, engineerId: 'eng', status: 'open' }],
      sync: { notRegistered: ['SN-0002'] },
      due: [
        { ...due, deviceId: 'd2', siteId: 'site-a', engineerId: 'eng' },
        { ...due, deviceId: 'd3', siteId: 'site-b', engineerId: null },
      ],
    });
    const bare = { ...sampleWorld(), gates: {} };
    await runDevicePlatformJob(k.kernel, fakeDevicePlatform(bare));
    const owners = of(k.calls, 'work.alert.raise')
      .flatMap((c) => c.alerts as { ref: string; ownerId?: string }[])
      .map((a) => [a.ref.split(':').slice(0, 2).join(':'), a.ownerId]);
    expect(owners).toEqual([
      ['SETUP:site-a', 'eng'],
      ['RECON:site-a', 'eng'],
      ['R15:d2', 'eng'],
      ['R15:d3', undefined],
    ]);
  });

  it('reconciliation: one action per centre that names both lists, replacing older versions', async () => {
    const k = recordingKernel({
      sites: [site],
      sync: { notRegistered: ['SN-0002'], notOnPlatform: ['SN-0009'] },
    });
    await runDevicePlatformJob(k.kernel, fakeDevicePlatform(sampleWorld()));
    const [raised] = of(k.calls, 'work.alert.raise');
    const alert = (raised?.alerts as { ref: string; title: string }[])[0];
    expect(alert?.ref).toMatch(/^RECON:site-a:[0-9a-f]{16}$/);
    expect(alert?.title).toContain('(SN-0002)');
    expect(alert?.title).toContain('(SN-0009)');
    expect(of(k.calls, 'work.alert.resolve')).toEqual([
      {
        refs: [],
        reason: 'Device lists changed',
        superseded: { prefix: 'RECON:site-a:', keep: alert?.ref },
      },
    ]);
  });

  it('reconciled lists withdraw the action; alerts off raises nothing; one failing centre does not stop the run', async () => {
    const off = { ...site, siteId: 'site-b', alertsEnabled: false };
    const broken = { ...site, siteId: 'site-c' };
    const k = recordingKernel({ sites: [site, off, broken], failZonesFor: 'site-c' });
    const run = await runDevicePlatformJob(k.kernel, fakeDevicePlatform(sampleWorld()));
    expect(of(k.calls, 'work.alert.resolve')).toEqual([
      { refs: [], reason: 'Device lists reconciled', superseded: { prefix: 'RECON:site-a:', keep: null } },
    ]);
    expect(of(k.calls, 'work.alert.raise')).toEqual([]);
    expect(of(k.calls, 'devices.platform.syncDevices').map((c) => c.siteId)).toEqual(['site-a', 'site-b']);
    expect(run.failed).toEqual([{ siteId: 'site-c', error: 'Error' }]);
  });

  it('a platform error is logged by its step and status, without the mall ID', async () => {
    const k = recordingKernel({ sites: [site] });
    const platform = {
      ...fakeDevicePlatform(sampleWorld()),
      areas: () =>
        Promise.reject(
          new PlatformError('/api/v2/base/areaInfo?plazaUnid=mall-a: unexpected response shape'),
        ),
    };
    const run = await runDevicePlatformJob(k.kernel, platform);
    expect(run.failed).toEqual([
      { siteId: 'site-a', error: '/api/v2/base/areaInfo: unexpected response shape' },
    ]);
  });

  it('an open store not set up on the platform gets one action; set up, it is withdrawn; closed, not checked', async () => {
    const open = { ...site, status: 'open', alertsEnabled: false };
    const world = sampleWorld();
    const bare = {
      ...world,
      gates: {},
      devices: { 'mall-a': [{ serialnum: 'SN-0007', status: 0, channelList: null }] },
    };
    const k = recordingKernel({ sites: [open, { ...open, siteId: 'site-x', status: 'closed' }] });
    const run = await runDevicePlatformJob(k.kernel, fakeDevicePlatform(bare));
    const raised = of(k.calls, 'work.alert.raise')[0]?.alerts as {
      ref: string;
      title: string;
      level: string;
    }[];
    expect(raised).toHaveLength(1);
    expect(raised[0]?.ref).toMatch(/^SETUP:site-a:[0-9a-f]{16}$/);
    expect(raised[0]?.title).toBe(
      'CLIENTA-ES-MAD-001: not set up on the device platform — no entrance; no camera on an entrance or a zone. Set it up on the platform, or ask the platform team',
    );
    expect(raised[0]?.level).toBe('P2');
    expect(run.setupRaised).toBe(1);
    expect(of(k.calls, 'work.alert.resolve')).toEqual([
      {
        refs: [],
        reason: 'Set-up on the platform changed',
        superseded: { prefix: 'SETUP:site-a:', keep: raised[0]?.ref },
      },
      { refs: [closedRef('site-x')], reason: 'OCS and the device platform agree on the store' },
    ]);

    const fixed = recordingKernel({ sites: [open] });
    await runDevicePlatformJob(fixed.kernel, fakeDevicePlatform(world));
    expect(of(fixed.calls, 'work.alert.raise')).toEqual([]);
    expect(of(fixed.calls, 'work.alert.resolve')).toEqual([
      {
        refs: [],
        reason: 'Set up on the device platform',
        superseded: { prefix: 'SETUP:site-a:', keep: null },
      },
    ]);
  });

  describe('the status of the store on the platform (plazaStatus, 2 Jan 2027)', () => {
    const open = { ...site, status: 'open', alertsEnabled: false };
    const withStatus = (plazaStatus: number | string | null) => {
      const world = sampleWorld();
      return { ...world, gates: {}, malls: world.malls.map((m) => ({ ...m, plazaStatus })) };
    };
    const refs = (calls: Call[]) =>
      of(calls, 'work.alert.raise').flatMap((c) =>
        (c.alerts as { ref: string; ownerId?: string }[]).map((a) => [
          a.ref.replace(/:[0-9a-f]{16}$/, ''),
          a.ownerId,
        ]),
      );

    it('closed there and open here: one action for the PM, no set-up action; the store is not changed', async () => {
      const k = recordingKernel({ sites: [{ ...open, engineerId: 'eng' }] });
      const run = await runDevicePlatformJob(k.kernel, fakeDevicePlatform(withStatus(2)));
      expect(refs(k.calls)).toEqual([[closedRef('site-a'), undefined]]);
      expect(of(k.calls, 'devices.platform.syncDevices')[0]).toMatchObject({ storeStatus: 'closed' });
      expect(run.closedRaised).toBe(1);
      expect(k.calls.some((c) => c.name === 'org.site.setStatus')).toBe(false);
    });

    it('R58: pending opening with cameras has to be calibrated, by its engineer; without cameras nothing is asked', async () => {
      const raisedFor = async (world: ReturnType<typeof withStatus>, gap = {}) => {
        const k = recordingKernel({ sites: [{ ...open, engineerId: 'eng' }], gap });
        await runDevicePlatformJob(k.kernel, fakeDevicePlatform(world));
        return refs(k.calls);
      };
      const pending = { ...withStatus('3'), gates: sampleWorld().gates };
      expect(await raisedFor(pending)).toEqual([[r58Ref('site-a'), 'eng']]);
      expect(await raisedFor({ ...withStatus(3), devices: {} })).toEqual([]);
      for (const gap of [{ calibrated: true }, { runningId: 'c1' }, { r50: true }])
        expect(await raisedFor(pending, gap)).toEqual([]);
      // Its set-up is needed for the calibration.
      expect((await raisedFor(withStatus(3))).map(([ref]) => ref)).toEqual([
        'SETUP:site-a',
        r58Ref('site-a'),
      ]);
    });

    it('open: checked as before, and the actions about its status go', async () => {
      const live = recordingKernel({ sites: [open] });
      await runDevicePlatformJob(live.kernel, fakeDevicePlatform(withStatus(1)));
      expect(refs(live.calls)).toEqual([['SETUP:site-a', undefined]]);
      expect(of(live.calls, 'work.alert.resolve').flatMap((c) => c.refs)).toEqual([
        closedRef('site-a'),
        r58Ref('site-a'),
      ]);
    });

    it('closed in OCS too: the action goes; no list, no status or an unknown code: nothing is raised or withdrawn', async () => {
      const both = recordingKernel({ sites: [{ ...open, status: 'closed' }] });
      await runDevicePlatformJob(both.kernel, fakeDevicePlatform(withStatus(2)));
      expect(of(both.calls, 'work.alert.resolve').flatMap((c) => c.refs)).toEqual([
        closedRef('site-a'),
        r58Ref('site-a'),
      ]);
      const down = { malls: () => Promise.reject(new PlatformError('/api/v2/base/plazaInfo: unreachable')) };
      for (const platform of [
        { ...fakeDevicePlatform(withStatus(2)), ...down },
        fakeDevicePlatform(withStatus(null)),
        fakeDevicePlatform(withStatus(9)),
      ]) {
        const k = recordingKernel({ sites: [open] });
        await runDevicePlatformJob(k.kernel, platform);
        expect(refs(k.calls)).toEqual([['SETUP:site-a', undefined]]);
        expect(of(k.calls, 'work.alert.resolve').flatMap((c) => c.refs)).toEqual([]);
      }
    });
  });
});

describe('setupGaps (Vlad, 25 Dec)', () => {
  const entrance = { plazaUnid: 'm', gateUnid: 'g1', gateName: 'Entrance', isMallGate: 1, gateStatus: 1 };
  const cam = (serialnum: string, site: { gateUnid: string; isMallGate: number } | null, status = 1) => ({
    serialnum,
    status,
    channelList: site ? [{ channelNo: '101', site }] : null,
  });

  it('passes a store with an entrance and every camera on the entrance or a zone', () => {
    const zone = { gateUnid: 'z1', isMallGate: 0 };
    expect(setupGaps([entrance], [cam('A', { gateUnid: 'g1', isMallGate: 1 }), cam('B', zone)])).toEqual([]);
  });

  it('names a store without an entrance, and the cameras on neither', () => {
    const zone = { gateUnid: 'z1', isMallGate: 0 };
    expect(setupGaps([], [cam('A', zone), cam('B', null, 0)])).toEqual([
      'no entrance',
      'cameras on neither an entrance nor a zone: B',
    ]);
  });

  it('does not count a disabled camera', () => {
    expect(setupGaps([entrance], [cam('A', { gateUnid: 'g1', isMallGate: 1 }), cam('C', null, 3)])).toEqual(
      [],
    );
  });
});
