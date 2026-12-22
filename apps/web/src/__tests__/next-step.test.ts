import { expect, it } from 'vitest';
import type { OpenAction } from '../api.ts';
import { nextStepOf, nextSteps } from '../next-step.ts';

const a = (id: string, due: string, over: Partial<OpenAction> = {}): OpenAction => ({
  id,
  projectId: 'CLIENTA-ES-MAD-001',
  title: id,
  owner: { name: 'Client IT' },
  due,
  overdue: false,
  status: 'open',
  nextStep: false,
  source: { kind: 'manual', ref: null },
  ...over,
});

it('is the chosen action, else the earliest task a person set, never an alert', () => {
  const alert = a('alert', '2026-12-01', { source: { kind: 'alert', ref: 'R26' } });
  const late = a('late', '2027-01-20');
  const soon = a('soon', '2027-01-10');
  expect(nextStepOf([alert])).toBeUndefined();
  expect(nextStepOf([alert, late, soon])?.id).toBe('soon');
  expect(nextStepOf([alert, soon, { ...late, nextStep: true }])?.id).toBe('late');
});

it('finds the next step of each store', () => {
  const other = a('other', '2027-01-05', { projectId: 'CLIENTA-ES-MAD-002' });
  const steps = nextSteps([a('one', '2027-01-10'), other, a('loose', '2027-01-01', { projectId: null })]);
  expect([...steps].map(([id, x]) => [id, x.id])).toEqual([
    ['CLIENTA-ES-MAD-001', 'one'],
    ['CLIENTA-ES-MAD-002', 'other'],
  ]);
});
