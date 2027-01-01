// Visual audit of 25 Dec, step 3: the market's form by section, with what is still missing in each.
import { expect, it } from 'vitest';
import type { MarketField } from './api.ts';
import { formSections } from './market-input.ts';

const field = (key: string, section: string, answered = false, applies = true) =>
  ({ key, section, applies, answer: answered ? { value: 'x' } : null, comments: [] as const }) as MarketField;

it('keeps the order of the form, counts what is answered and leaves out what does not apply', () => {
  const sections = formSections({
    missing: ['entrance'],
    fields: [
      field('city', 'A1', true),
      field('hours', 'A7'),
      field('entrance', 'A7'),
      field('mall_rules', 'A8', false, false),
    ],
  });
  expect(sections.map((s) => [s.key, s.answered, s.missing])).toEqual([
    ['A1', 1, 0],
    ['A7', 0, 1],
  ]);
  expect(sections[1]?.fields.map((x) => x.field.key)).toEqual(['entrance', 'hours']);
});
