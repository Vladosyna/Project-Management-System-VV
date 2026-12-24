import { expect, it } from 'vitest';
import { baseStepsLeft } from '../pages/next-steps.ts';

const card = ['card_requested', 'card_received', 'card_complete'];
const baseSteps = [...card, 'readiness_confirmed', 'go_no_go', 'installed', 'accepted'];
const left = (done: string[], optionalSteps: string[]) =>
  baseStepsLeft({ baseSteps, optionalSteps, steps: done.map((step) => ({ step })) });

it('an installed store without a card is offered only its acceptance', () => {
  expect(left(['readiness_confirmed', 'go_no_go', 'installed'], card)).toEqual({
    open: ['accepted'],
    passedBy: card,
    next: 'accepted',
  });
});

it('a new store is offered every step, the first required one chosen', () => {
  expect(left([], ['card_requested'])).toEqual({ open: baseSteps, passedBy: [], next: 'card_received' });
  expect(left([], card).next).toBe('readiness_confirmed');
  expect(left(baseSteps, card)).toEqual({ open: [], passedBy: [], next: '' });
});
