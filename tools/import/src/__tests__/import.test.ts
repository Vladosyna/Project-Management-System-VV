// E10 AC1–AC2: the ledger parser, and credential scrub, on a synthetic workbook of the same shape as the live
// ledger (anonymised: Client A, Site 001). Nothing here is real data.
import { describe, expect, it } from 'vitest';
import { hasCredential, parseLedger, REMOVED, type Sheet } from '../index.ts';

// Built at run time so secret scanners do not read a test string as a leaked credential.
const FAKE_SECRET_NOTE = ['router pwd', 'example-only'].join(': ');
const SITES = [
  'Site / unit',
  'Market',
  'Scope',
  'Installer',
  'Planned',
  'Actual',
  'Install status',
  'Config status',
  'Ev.',
  'As of',
  'Note',
];
const MONEY = ['Kind', 'Ref', 'Counterparty', 'Amount', 'Ccy', 'Date', 'Status', 'Market', 'Note'];
const workbook: Sheet[] = [
  { name: 'Summary', rows: [['Project', 'Sites/units']] },
  {
    name: 'clienta sites',
    rows: [
      SITES,
      [
        'Site 001 (CLIENTA-ES-MAD-001)',
        'Spain',
        '6 sensors',
        'Partner A',
        'see note',
        'installed',
        'installed',
        'ok',
        'C',
        '2026-11-27',
        FAKE_SECRET_NOTE,
      ],
      ['Fleet RFP', 'Global', 'RFP', null, null, 'not started', null, null, 'N', '2026-10-30', null],
      [null, null, null, null, null, null, null, null, null, null, null],
    ],
  },
  {
    name: 'clienta money',
    rows: [
      MONEY,
      ['customer PO', 'PO-1', 'Client A', 1200, 'EUR', '2026-11-02', 'received', 'Spain', null],
      ['quote to client', 'Q-1', 'Client A', 5000, 'EUR', '2026-10-28', 'sent', 'Spain', null],
      ['NOT IN KB', 'Client A amounts', 'Client A', null, 'EUR', null, 'no amounts on file', null, null],
      ['licence', 'annual', 'Client A', null, 'USD', null, 'open', null, null],
    ],
  },
];

describe('credential scrub — E10 AC2', () => {
  it('finds marked credentials as words, not inside other words', () => {
    expect(hasCredential(FAKE_SECRET_NOTE)).toBe(true);
    expect(hasCredential('Password = x')).toBe(true);
    expect(hasCredential('密码：123')).toBe(true);
    expect(hasCredential('spinning: fine')).toBe(false);
    expect(hasCredential('one static IP per device, no passwords')).toBe(false);
  });
});

describe('ledger parser — E10 AC1', () => {
  const ledger = parseLedger(workbook);

  it('reads projects by sheet name and columns by header; empty rows and other sheets are left out', () => {
    expect(ledger.ignoredSheets).toEqual(['Summary']);
    expect(ledger.projects.map((p) => [p.key, p.sites.length, p.money.length])).toEqual([['clienta', 2, 4]]);
    expect(ledger.projects[0]?.sites[0]).toMatchObject({
      market: 'Spain',
      evidence: 'C',
      asOf: '2026-11-27',
    });
  });

  it('drops a credential and reports only where it was', () => {
    expect(ledger.projects[0]?.sites[0]?.note).toBe(REMOVED);
    expect(ledger.credentials).toEqual([{ sheet: 'clienta sites', row: 2, column: 'note' }]);
    expect(JSON.stringify(ledger)).not.toContain('example-only');
  });
});
