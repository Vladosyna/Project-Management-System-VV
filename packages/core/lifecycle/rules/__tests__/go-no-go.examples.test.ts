// R36, D-79 — examples.
import { expect, it } from 'vitest';
import { checkGoNoGo, goNoGoIsPast } from '../go-no-go.ts';

const run = (more: Partial<Parameters<typeof checkGoNoGo>[0]>) => () =>
  checkGoNoGo({ open: ['Ladder'], reason: 'Installer brings one', roles: ['pm'], isAgent: false, ...more });

it('open items hold it back; a PM or director may go on with a reason', () => {
  expect(run({ open: [], reason: null })()).toBeNull();
  expect(run({ reason: null })).toThrow('Ladder');
  expect(run({})()).toBe('Recorded with open readiness items: Ladder. Reason: Installer brings one');
  expect(run({ roles: ['director'] })()).toContain('Ladder');
});

it('not Sales, and not an AI agent acting for a PM', () => {
  expect(run({ roles: ['sales'] })).toThrow('Only a PM or a director');
  expect(run({ isAgent: true })).toThrow('Only a PM or a director');
});

it('an AI agent learns the call for a store already installed (D-90); a person does not see it', () => {
  expect(run({ isAgent: true, reason: null })).toThrow('withEarlier: true');
  expect(run({ reason: null })).not.toThrow('withEarlier');
});

it('after the installation day it records the past', () => {
  expect(goNoGoIsPast('2026-12-01', '2026-12-02')).toBe(true);
  expect(goNoGoIsPast('2026-12-02', '2026-12-02')).toBe(false);
  expect(goNoGoIsPast(null, '2026-12-02')).toBe(false);
});
