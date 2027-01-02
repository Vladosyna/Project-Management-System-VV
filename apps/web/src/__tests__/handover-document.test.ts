import { describe, expect, it } from 'vitest';
import type { InstallationWorkbench } from '@ocs/contracts';
import type { SiteAccuracy, SiteDevice } from '../api.ts';
import { handoverDocument } from '../handover-document.ts';

const device = (sn: string, more: Partial<SiteDevice> = {}): SiteDevice => ({
  id: sn,
  sn,
  model: 'G6',
  mac: 'AA:BB:CC:00:00:01',
  ip: '192.0.2.10',
  status: 'installed',
  switchName: 'SW-SECRET',
  switchPort: '7',
  firmware: '1.0',
  algorithmVersion: null,
  firmwareIssues: [{ id: 'i', summary: 'ISSUE-SECRET', severity: 'info', source: null }],
  platformStatus: 'online',
  offlineSince: null,
  registered: true,
  channels: [],
  ...more,
});
const point = (pointNo: number, sn: string, location: string | null) => ({
  id: `p${String(pointNo)}`,
  revision: 'r',
  siteId: 's',
  proposalId: 'q',
  pointNo,
  model: 'G6',
  location,
  zoneId: location ? 'z' : null,
  device: { id: sn, sn, model: 'G6', ip: '192.0.2.10', switchName: null, switchPort: null },
  shipped: true,
  online: true,
  flags: [],
});
const work: InstallationWorkbench = {
  proposal: { id: 'q', version: 1, models: ['G6'] },
  points: [point(1, 'SN-B', 'Left door')],
  zones: [{ id: 'z', kind: 'gate', name: 'North gate', planned: false }],
  devices: [],
  canEdit: true,
  job: { status: 'done', partnerLabel: 'PARTNER-SECRET' },
};
const test = (sn: string, day: string, percent: number, verdict: 'passed' | 'failed') => ({
  id: sn + day,
  sn,
  ...{ place: null, level: null, lowTraffic: false, classes: null, note: null },
  metric: 'people_in' as const,
  windowFrom: `${day}T10:00:00Z`,
  windowTo: `${day}T11:00:00Z`,
  systemCount: percent,
  manualCount: 100,
  percent,
  verdict,
});
const accuracy = (tests: SiteAccuracy['tests']): SiteAccuracy => ({
  clientId: 'c',
  thresholds: [{ metric: 'people_in', minPercent: 95, sourceRef: 'SOURCE-SECRET' }],
  ...{ tests, results: [], totals: [], retest: [], notInOperation: [] },
});
const life = (...steps: [string, string][]) => ({
  steps: steps.map(([step, doneOn]) => ({
    id: step,
    step,
    doneOn,
    evidence: 'EVIDENCE-SECRET',
    evidenceKind: null,
    note: 'NOTE-SECRET',
  })),
});

describe('handoverDocument (SOP-DEL-04 CIP-L §5)', () => {
  it('lists each installed device with serial, MAC and place, planned points first', () => {
    const devices = [
      device('SN-A', { channels: [{ no: 1, gate: 'Main entrance' }], model: 'G6-B' }),
      device('SN-B'),
      device('SN-BROKEN', { status: 'faulty' }),
      device('SN-ON-THE-WAY', { status: 'shipped', platformStatus: null }),
      device('SN-LINKED', { status: 'planned', mac: null }),
    ];
    const d = handoverDocument(devices, work, undefined, life(['installed', '2027-01-02']));
    expect(d.equipment.map((e) => [e.sn, e.pointNo, e.place])).toEqual([
      ['SN-B', 1, 'North gate, Left door'],
      ['SN-A', null, 'Main entrance'],
      ['SN-LINKED', null, null],
    ]);
    expect(d.models).toEqual([
      { model: 'G6', count: 2 },
      { model: 'G6-B', count: 1 },
    ]);
    expect(d.missing).toEqual([
      { key: 'noMac', sns: ['SN-LINKED'] },
      { key: 'noPlace', sns: ['SN-LINKED'] },
      { key: 'noTest', sns: ['SN-B', 'SN-A', 'SN-LINKED'] },
    ]);
  });

  it('shows the last test of a sensor, and tells staff when it is below what the client accepts', () => {
    const tests = [
      test('SN-B', '2027-01-04', 97, 'passed'),
      test('SN-B', '2027-01-03', 80, 'failed'),
      test('SN-A', '2027-01-03', 90, 'failed'),
      test('SN-GONE', '2027-01-03', 99, 'passed'),
    ];
    const d = handoverDocument([device('SN-A'), device('SN-B')], work, accuracy(tests), life());
    expect(d.tests.map((x) => [x.sn, x.on, x.percent, x.min])).toEqual([
      ['SN-A', '2027-01-03', 90, 95],
      ['SN-B', '2027-01-04', 97, 95],
    ]);
    expect(d.missing.map((m) => m.key)).toEqual(['notInstalled', 'noPlace', 'belowThreshold']);
  });

  it('a test of a counting point named on the sheet counts for the sensor at that place (D-108)', () => {
    const named = { ...test('SN-X', '2027-01-04', 98, 'passed'), sn: null };
    const tests = [
      { ...named, place: 'north gate, left door' },
      { ...named, id: 'x2', place: 'Shop 7' },
    ];
    const d = handoverDocument([device('SN-B')], work, accuracy(tests), life(['installed', '2027-01-02']));
    expect(d.tests.map((x) => x.name)).toEqual(['north gate, left door', 'Shop 7']);
    expect(d.missing).toEqual([]);
  });

  it('carries nothing internal: no address, switch, note, source, problem or partner', () => {
    const tests = [test('SN-A', '2027-01-03', 97, 'passed')];
    const d = handoverDocument([device('SN-A')], work, accuracy(tests), life(['installed', '2027-01-02']));
    expect(JSON.stringify(d)).not.toMatch(/SECRET|192\.0\.2/);
  });
});
