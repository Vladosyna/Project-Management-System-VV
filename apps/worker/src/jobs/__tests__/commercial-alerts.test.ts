// Commercial alerts job: what it asks core to do (core queries and commands have their own integration tests).
import { describe, expect, it } from 'vitest';
import { gapRef, runCommercialAlertsJob } from '../commercial-alerts.ts';

function recordingKernel(sites: unknown[], directors: string[], pos: unknown[] = [], stores: unknown[] = []) {
  const calls: { name: string; input: unknown }[] = [];
  const kernel = {
    read: (q: { name: string }) =>
      Promise.resolve(q.name === 'quotations.storeAmounts.read' ? stores : { sites, directors, pos }),
    execute: (cmd: { name: string }, _actor: unknown, input: unknown) => {
      calls.push({ name: cmd.name, input });
      return Promise.resolve({ created: [{}], existing: 0, skipped: [], withdrawn: [] });
    },
  };
  return { kernel: kernel as unknown as Parameters<typeof runCommercialAlertsJob>[0], calls };
}

describe('commercial alerts job', () => {
  it('raises R14/R24 for the PM and R26 for each director; withdraws closed gaps', async () => {
    const sites = [
      {
        siteId: 's1',
        projectId: 'CLIENTA-GB-LON-001',
        r14: true,
        r24: false,
        r25: false,
        r26: false,
        r5: false,
        r27: false,
        r13: false,
        r40: false,
        r46: true,
      },
      {
        siteId: 's2',
        projectId: 'CLIENTA-GB-LON-002',
        r14: false,
        r24: false,
        r25: false,
        r26: true,
        r5: false,
        r27: false,
        r13: false,
        r40: false,
      },
    ];
    const k = recordingKernel(sites, ['d1']);
    await runCommercialAlertsJob(k.kernel);
    const raise = k.calls.find((c) => c.name === 'work.alert.raise')?.input as {
      alerts: { ref: string; ownerId?: string }[];
    };
    expect(raise.alerts.map((a) => [a.ref, a.ownerId])).toEqual([
      [gapRef('R14', 's1'), undefined],
      [gapRef('R46', 's1'), undefined],
      [gapRef('R26', 's2', 'd1'), 'd1'],
    ]);
    const resolve = k.calls.find((c) => c.name === 'work.alert.resolve')?.input as { refs: string[] };
    expect(resolve.refs).toEqual([
      gapRef('R24', 's1'),
      gapRef('R25', 's1'),
      gapRef('R5', 's1'),
      gapRef('R27', 's1'),
      gapRef('R13', 's1'),
      gapRef('R40', 's1'),
      gapRef('R26', 's1', 'd1'),
      gapRef('R14', 's2'),
      gapRef('R24', 's2'),
      gapRef('R25', 's2'),
      gapRef('R5', 's2'),
      gapRef('R27', 's2'),
      gapRef('R13', 's2'),
      gapRef('R40', 's2'),
      gapRef('R46', 's2'),
    ]);
  });

  it('raises R5 (P1) for the PM when an accepted project has no invoice (domain/rules.md §5)', async () => {
    const sites = [
      {
        siteId: 's1',
        projectId: 'CLIENTA-GB-LON-001',
        r14: false,
        r24: false,
        r25: false,
        r26: false,
        r5: true,
        r27: false,
        r13: false,
        r40: false,
      },
    ];
    const k = recordingKernel(sites, []);
    await runCommercialAlertsJob(k.kernel);
    const raise = k.calls.find((c) => c.name === 'work.alert.raise')?.input as {
      alerts: { ref: string; level: string; title: string; ownerId?: string }[];
    };
    expect(raise.alerts).toEqual([
      {
        siteId: 's1',
        ref: gapRef('R5', 's1'),
        level: 'P1',
        title:
          'CLIENTA-GB-LON-001: accepted 5 working days ago without a client invoice — record the invoice (R5)',
      },
    ]);
  });

  it('raises R13 (P0) for the PM when a project is in more than one open client PO (§13)', async () => {
    const sites = [
      {
        siteId: 's1',
        projectId: 'CLIENTA-GB-LON-001',
        r14: false,
        r24: false,
        r25: false,
        r26: false,
        r5: false,
        r27: false,
        r13: true,
        r40: false,
      },
    ];
    const k = recordingKernel(sites, []);
    await runCommercialAlertsJob(k.kernel);
    const raise = k.calls.find((c) => c.name === 'work.alert.raise')?.input as { alerts: unknown[] };
    expect(raise.alerts).toEqual([
      {
        siteId: 's1',
        ref: gapRef('R13', 's1'),
        level: 'P0',
        title: 'CLIENTA-GB-LON-001: in more than one open client PO — keep one, archive the others (R13)',
      },
    ]);
  });

  it('raises R27 (P0) for the PM when the approved installer cost is above the client price (§27)', async () => {
    const sites = [
      {
        siteId: 's1',
        projectId: 'CLIENTA-GB-LON-001',
        r14: false,
        r24: false,
        r25: false,
        r26: false,
        r5: false,
        r27: true,
        r13: false,
        r40: false,
      },
    ];
    const k = recordingKernel(sites, []);
    await runCommercialAlertsJob(k.kernel);
    const raise = k.calls.find((c) => c.name === 'work.alert.raise')?.input as { alerts: unknown[] };
    expect(raise.alerts).toEqual([
      {
        siteId: 's1',
        ref: gapRef('R27', 's1'),
        level: 'P0',
        title:
          'CLIENTA-GB-LON-001: approved installer cost is above the client price — review the margin (R27)',
      },
    ]);
  });

  it('raises R25 (P0) for the PM when an installer invoice is recorded without a client PO (§25)', async () => {
    const site = {
      siteId: 's1',
      projectId: 'CLIENTA-GB-LON-001',
      r14: false,
      r24: false,
      r25: true,
      r26: false,
    };
    const k = recordingKernel([{ ...site, r5: false, r27: false, r13: false, r40: false }], []);
    await runCommercialAlertsJob(k.kernel);
    const raise = k.calls.find((c) => c.name === 'work.alert.raise')?.input as { alerts: unknown[] };
    expect(raise.alerts).toEqual([
      {
        siteId: 's1',
        ref: gapRef('R25', 's1'),
        level: 'P0',
        title:
          'CLIENTA-GB-LON-001: installer invoice recorded without a client PO — get the PO before paying (R25)',
      },
    ]);
  });

  it('raises R41 (P1) when the stores of a client PO add up to more than the PO; clears it otherwise (§41)', async () => {
    const po = {
      recordId: 'po1',
      siteId: 's1',
      projectId: 'CLIENTA-GB-LON-001',
      part: 'all',
      amount: '1000.00',
      currency: 'EUR',
      siteIds: ['s1', 's2'],
    };
    const store = (amount: string, q: string) => ({
      calculated: { amount, currency: 'EUR' },
      quotations: [{ number: 'Q-1', total: q, currency: 'EUR' }],
    });
    const over = recordingKernel([], [], [po], [store('600.00', '1100.00'), store('600.00', '1100.00')]);
    await runCommercialAlertsJob(over.kernel);
    const raise = over.calls.find((c) => c.name === 'work.alert.raise')?.input as { alerts: unknown[] };
    expect(raise.alerts).toEqual([
      {
        siteId: 's1',
        ref: gapRef('R41', 's1', 'po1'),
        level: 'P1',
        title:
          'CLIENTA-GB-LON-001: client PO 1000.00 EUR exceeded (calculated 1200.00, quoted 1100.00) — check the PO or the pricing (R41)',
      },
    ]);
    const ok = recordingKernel([], [], [po], [store('400.00', '900.00'), store('500.00', '900.00')]);
    await runCommercialAlertsJob(ok.kernel);
    const resolve = ok.calls.find((c) => c.name === 'work.alert.resolve')?.input as { refs: string[] };
    expect(resolve.refs).toEqual([gapRef('R41', 's1', 'po1')]);
  });
});
