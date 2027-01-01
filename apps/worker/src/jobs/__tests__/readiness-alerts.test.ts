// Readiness alerts job (R9, R32, R31, R8): what it asks core to do (the query has its own integration test).
import { describe, expect, it } from 'vitest';
import {
  agreedDateRef,
  cardCheckRef,
  cardRequestRef,
  goNoGoDueRef,
  lateInstallationRef,
  readinessCheckRef,
  readinessD20Ref,
  readinessEvidenceRef,
  readinessRef,
  runReadinessAlertsJob,
  visitNoticeRef,
  visitRecordRef,
} from '../readiness-alerts.ts';

function recordingKernel(sites: unknown[]) {
  const calls: { name: string; input: unknown }[] = [];
  const kernel = {
    read: () => Promise.resolve(sites),
    execute: (cmd: { name: string }, _actor: unknown, input: unknown) => {
      calls.push({ name: cmd.name, input });
      return Promise.resolve({ created: [{}], existing: 0, skipped: [], withdrawn: [] });
    },
  };
  return { kernel: kernel as unknown as Parameters<typeof runReadinessAlertsJob>[0], calls };
}

describe('readiness alerts job (R9)', () => {
  it('raises R9 (level P0) for the PM of each project at risk; withdraws it on the others', async () => {
    const sites = [
      {
        siteId: 's1',
        projectId: 'CLIENTA-GB-LON-001',
        r9: true,
        r31: [],
        plannedInstallationDate: '2026-12-09',
      },
      { siteId: 's2', projectId: 'CLIENTA-GB-LON-002', r9: false, r31: [], plannedInstallationDate: null },
    ];
    const k = recordingKernel(sites);
    expect(await runReadinessAlertsJob(k.kernel)).toEqual({ raised: 1, withdrawn: 0 });
    const raise = k.calls.find((c) => c.name === 'work.alert.raise')?.input as {
      alerts: { siteId: string; ref: string; title: string; level: string }[];
    };
    expect(raise.alerts).toEqual([
      {
        siteId: 's1',
        ref: readinessRef('s1'),
        level: 'P0',
        title:
          'CLIENTA-GB-LON-001: installation 2026-12-09, readiness not confirmed — confirm it or move the date (R9)',
      },
    ]);
    const resolve = k.calls.find((c) => c.name === 'work.alert.resolve')?.input as { refs: string[] };
    expect(resolve.refs).toEqual([readinessRef('s2')]);
  });

  it('raises R4 (level P2) once the planned day has passed unrecorded', async () => {
    const site = { siteId: 's1', projectId: 'CLIENTA-GB-LON-001', plannedInstallationDate: '2026-12-09' };
    const k = recordingKernel([{ ...site, r31: [], r4: true }]);
    await runReadinessAlertsJob(k.kernel);
    expect(k.calls[0]?.input).toEqual({
      alerts: [
        {
          siteId: 's1',
          ref: lateInstallationRef('s1'),
          level: 'P2',
          title:
            'CLIENTA-GB-LON-001: installation was planned for 2026-12-09 and is not recorded — record it, or set the new date (R4)',
        },
      ],
    });
  });

  it('raises R32 (level P1) at D−20 without readiness (D-47); withdraws it on the others', async () => {
    const sites = [
      {
        siteId: 's1',
        projectId: 'CLIENTA-GB-LON-001',
        r9: false,
        r32: true,
        r31: [],
        plannedInstallationDate: '2027-01-05',
      },
      {
        siteId: 's2',
        projectId: 'CLIENTA-GB-LON-002',
        r9: false,
        r32: false,
        r31: [],
        plannedInstallationDate: null,
      },
    ];
    const k = recordingKernel(sites);
    await runReadinessAlertsJob(k.kernel);
    const raise = k.calls.find((c) => c.name === 'work.alert.raise')?.input as { alerts: unknown[] };
    expect(raise.alerts).toEqual([
      {
        siteId: 's1',
        ref: readinessD20Ref('s1'),
        level: 'P1',
        title:
          'CLIENTA-GB-LON-001: installation 2027-01-05 is 20 working days away or less and readiness is not confirmed — get the market to confirm it (R32)',
      },
    ]);
    const refs = k.calls
      .filter((c) => c.name === 'work.alert.resolve')
      .flatMap((c) => (c.input as { refs: string[] }).refs);
    expect(refs).toEqual([
      readinessRef('s1'),
      readinessRef('s2'),
      readinessD20Ref('s2'),
      readinessEvidenceRef('s1'),
      readinessEvidenceRef('s2'),
      cardRequestRef('s1'),
      cardRequestRef('s2'),
      agreedDateRef('s1'),
      agreedDateRef('s2'),
      lateInstallationRef('s1'),
      lateInstallationRef('s2'),
    ]);
  });

  it('raises R31 (level P0) naming the D−2 items without evidence (D-34 C3); withdraws it on the others', async () => {
    const sites = [
      {
        siteId: 's1',
        projectId: 'CLIENTA-GB-LON-001',
        r9: false,
        r32: false,
        r31: ['cables', 'ladder'],
        plannedInstallationDate: '2026-12-09',
      },
      {
        siteId: 's2',
        projectId: 'CLIENTA-GB-LON-002',
        r9: false,
        r32: false,
        r31: [],
        plannedInstallationDate: null,
      },
    ];
    const k = recordingKernel(sites);
    await runReadinessAlertsJob(k.kernel);
    const raise = k.calls.find((c) => c.name === 'work.alert.raise')?.input as { alerts: unknown[] };
    expect(raise.alerts).toEqual([
      {
        siteId: 's1',
        ref: readinessEvidenceRef('s1'),
        level: 'P0',
        title:
          'CLIENTA-GB-LON-001: installation 2026-12-09, readiness items without photo or written evidence: cables, ladder — get the evidence from the market (R31)',
      },
    ]);
    const refs = k.calls
      .filter((c) => c.name === 'work.alert.resolve')
      .flatMap((c) => (c.input as { refs: string[] }).refs);
    expect(refs).toContain(readinessEvidenceRef('s2'));
    expect(refs).not.toContain(readinessEvidenceRef('s1'));
  });

  it('raises R7 (level P1) when the card is overdue after the request; withdraws it on the others', async () => {
    const base = { r9: false, r32: false, r31: [], plannedInstallationDate: null };
    const sites = [
      { ...base, siteId: 's1', projectId: 'CLIENTA-GB-LON-001', r7: true },
      { ...base, siteId: 's2', projectId: 'CLIENTA-GB-LON-002', r7: false },
    ];
    const k = recordingKernel(sites);
    await runReadinessAlertsJob(k.kernel);
    const raise = k.calls.find((c) => c.name === 'work.alert.raise')?.input as { alerts: unknown[] };
    expect(raise.alerts).toEqual([
      {
        siteId: 's1',
        ref: cardRequestRef('s1'),
        level: 'P1',
        title:
          'CLIENTA-GB-LON-001: Site Information Card not complete 10 days after the request — chase the market (R7)',
      },
    ]);
    const refs = k.calls
      .filter((c) => c.name === 'work.alert.resolve')
      .flatMap((c) => (c.input as { refs: string[] }).refs);
    expect(refs).toContain(cardRequestRef('s2'));
    expect(refs).not.toContain(cardRequestRef('s1'));
  });

  it('R53: asks for the check with what is open, and keeps only the checks due now', async () => {
    const base = { projectId: 'CLIENTA-GB-LON-001', r31: [], plannedInstallationDate: '2027-01-05' };
    const open = ['Ladder', 'Permits', 'Cables', 'Parking'];
    const k = recordingKernel([
      { ...base, siteId: 's1', r53: { days: 14, open } },
      { ...base, siteId: 's2', r53: { days: 7, open: null } },
      { ...base, siteId: 's3', r53: { days: 7, open: [] } },
      { ...base, siteId: 's4', r53: null },
    ]);
    await runReadinessAlertsJob(k.kernel);
    const { alerts } = k.calls.find((c) => c.name === 'work.alert.raise')?.input as {
      alerts: { ref: string; title: string; level: string }[];
    };
    const due = [
      ['s1', 14],
      ['s2', 7],
      ['s3', 7],
    ] as const;
    const refs = due.map(([id, days]) => readinessCheckRef(id, '2027-01-05', days));
    expect(alerts.map((a) => [a.ref, a.level])).toEqual(refs.map((r) => [r, 'P1']));
    expect(alerts.map((a) => a.title.slice(a.title.indexOf('('))).join('\n')).toBe(
      [
        '(14 days before) — still open: Ladder, Permits, Cables and 1 more (R53)',
        '(7 days before) — no readiness checklist is open for the store (R53)',
        '(7 days before) — every item is settled, get the written confirmation (R53)',
      ].join('\n'),
    );
    expect(k.calls.map((c) => (c.input as { superseded?: unknown }).superseded).filter(Boolean)).toEqual([
      { prefix: 'R53:', keep: refs },
      { prefix: 'R54:', keep: [] },
      { prefix: 'R55:', keep: [] },
      { prefix: 'R56:', keep: [] },
      { prefix: 'R57:', keep: [] },
    ]);
  });

  it('R54, R55: asks for the check of a returned card and for the go/no-go, and keeps only what is due', async () => {
    const base = { projectId: 'CLIENTA-GB-LON-001', r31: [], plannedInstallationDate: '2027-01-05' };
    const received = '2026-12-03';
    const k = recordingKernel([
      { ...base, siteId: 's1', r54: { received, missing: ['Address', 'Floor plan'] } },
      { ...base, siteId: 's2', r54: { received, missing: null } },
      { ...base, siteId: 's3', r54: { received, missing: [] } },
      { ...base, siteId: 's4', r55: true },
    ]);
    await runReadinessAlertsJob(k.kernel);
    const { alerts } = k.calls.find((c) => c.name === 'work.alert.raise')?.input as {
      alerts: { ref: string; title: string; level: string }[];
    };
    const cards = ['s1', 's2', 's3'].map((id) => cardCheckRef(id, received));
    const decision = goNoGoDueRef('s4', '2027-01-05');
    expect(alerts.map((a) => [a.ref, a.level])).toEqual([...cards.map((r) => [r, 'P1']), [decision, 'P0']]);
    expect(alerts.map((a) => a.title.slice(a.title.indexOf(' — ') + 3))).toEqual([
      'still missing: Address, Floor plan (R54)',
      'no form with the site data is open in OCS (R54)',
      'every required question is answered (R54)',
      'decide and record it (R55)',
    ]);
    const kept = k.calls.map((c) => (c.input as { superseded?: unknown }).superseded).filter(Boolean);
    expect(kept.slice(1)).toEqual([
      { prefix: 'R54:', keep: cards },
      { prefix: 'R55:', keep: [decision] },
      { prefix: 'R56:', keep: [] },
      { prefix: 'R57:', keep: [] },
    ]);
  });

  it('R56: asks for the record of the installation visit', async () => {
    const k = recordingKernel([
      { siteId: 's1', projectId: 'CLIENTA-GB-LON-001', r31: [], r56: '2027-01-08' },
      { siteId: 's2', projectId: 'CLIENTA-GB-LON-002', r31: [], r56: null },
    ]);
    await runReadinessAlertsJob(k.kernel);
    const ref = visitRecordRef('s1', '2027-01-08');
    expect(k.calls[0]?.input).toEqual({
      alerts: [
        {
          siteId: 's1',
          ref,
          level: 'P1',
          title:
            'CLIENTA-GB-LON-001: installed on 2027-01-08 and the installation visit has no record — record the visit under Discussion (R56)',
        },
      ],
    });
    const kept = k.calls.map((c) => (c.input as { superseded?: { prefix: string } }).superseded);
    expect(kept.find((x) => x?.prefix === 'R56:')).toEqual({ prefix: 'R56:', keep: [ref] });
  });

  it('R57: asks to tell the store of the visit; a moved date asks again', async () => {
    const site = { siteId: 's1', projectId: 'CLIENTA-GB-LON-001', r31: [], r57: true };
    for (const date of ['2027-02-10', '2027-02-17']) {
      const k = recordingKernel([{ ...site, plannedInstallationDate: date }]);
      await runReadinessAlertsJob(k.kernel);
      const ref = visitNoticeRef('s1', date);
      const title = `CLIENTA-GB-LON-001: installation ${date} — tell security and the facility manager who comes, where and when (R57)`;
      expect(k.calls[0]?.input).toEqual({ alerts: [{ siteId: 's1', ref, level: 'P1', title }] });
      const kept = k.calls.map((c) => (c.input as { superseded?: { prefix: string } }).superseded);
      expect(kept.find((x) => x?.prefix === 'R57:')).toEqual({ prefix: 'R57:', keep: [ref] });
    }
  });

  it('asks nothing when there are no projects', async () => {
    const k = recordingKernel([]);
    expect(await runReadinessAlertsJob(k.kernel)).toEqual({ raised: 0, withdrawn: 0 });
    expect(k.calls).toEqual([]);
  });

  it('raises R8 (level P1) at D−20 while the date is not agreed with the market (D-44 (4)); withdraws it on the others', async () => {
    const sites = [
      {
        siteId: 's1',
        projectId: 'CLIENTA-GB-LON-001',
        r8: true,
        r31: [],
        plannedInstallationDate: '2027-01-05',
      },
      { siteId: 's2', projectId: 'CLIENTA-GB-LON-002', r8: false, r31: [], plannedInstallationDate: null },
    ];
    const k = recordingKernel(sites);
    await runReadinessAlertsJob(k.kernel);
    const raise = k.calls.find((c) => c.name === 'work.alert.raise')?.input as { alerts: unknown[] };
    expect(raise.alerts).toEqual([
      {
        siteId: 's1',
        ref: agreedDateRef('s1'),
        level: 'P1',
        title:
          'CLIENTA-GB-LON-001: installation 2027-01-05 is 20 working days away or less and the date is not agreed with the market — agree it and record it on the Lifecycle tab (R8)',
      },
    ]);
    const refs = k.calls
      .filter((c) => c.name === 'work.alert.resolve')
      .flatMap((c) => (c.input as { refs: string[] }).refs);
    expect(refs).toContain(agreedDateRef('s2'));
    expect(refs).not.toContain(agreedDateRef('s1'));
  });
});
