// D-70 — the store's checklist behind "Readiness confirmed" and "Accepted".
import { expect, it } from 'vitest';
import { stepChecklist, type ChecklistItem } from '../step-checklist.ts';

const item = (key: string, value: unknown, more: Partial<ChecklistItem> = {}): ChecklistItem => ({
  key,
  labelEn: key,
  labelZh: key,
  template: 'Market Input',
  dueOffset: 'd_minus_2',
  required: true,
  value,
  hasFile: false,
  ...more,
});
const later = (blocks: boolean) => ({ done: false, later: { on: '2026-12-20', blocks } });
const keys = (step: string, standard: 'L' | 'S', items: ChecklistItem[]) => {
  const c = stepChecklist(step, standard, items);
  return c && [c.settled, c.total, c.open.map((o) => o.key)];
};

it('readiness: items due before installation; optional ones only when they block', () => {
  const items = [
    item('access', { done: true, evidence: 'E-mail' }),
    item('permits', { done: false, notApplicable: 'Street store' }, { dueOffset: 'd_minus_20' }),
    item('ladder', later(false)),
    item('switch', later(true)),
    item('internet', undefined),
    item('cables', undefined, { required: false }),
    item('dpia', undefined, { dueOffset: 'before_calibration' }),
  ];
  expect(keys('readiness_confirmed', 'S', items)).toEqual([3, 5, ['switch', 'internet']]);
  // R36: the go/no-go looks at the D−2 items only.
  expect(keys('go_no_go', 'S', items)).toEqual([2, 4, ['switch', 'internet']]);
});

it("acceptance: the document of the site's standard; no checklist gives nothing", () => {
  const items = [
    item(
      's',
      { done: true, evidence: 'Signed' },
      { template: 'Installation Acceptance Form', dueOffset: null },
    ),
    item('l', undefined, { template: 'Acceptance Certificate', dueOffset: null }),
  ];
  expect(keys('accepted', 'S', items)).toEqual([1, 1, []]);
  expect(keys('accepted', 'L', items)).toEqual([0, 1, ['l']]);
  expect(keys('readiness_confirmed', 'S', items)).toBeNull();
  expect(keys('installed', 'S', items)).toBeNull();
});
