import { expect, it } from 'vitest';
import { cardContent, listContent, listsOf, NEW_STAKEHOLDER } from '../card-content.ts';

const sent = (...a: Parameters<typeof cardContent>) =>
  JSON.parse(JSON.stringify(cardContent(...a))) as unknown;

it('keeps the sections and fields the form does not show (Annex B)', () => {
  const saved = {
    commercial: { exclusions: { value: 'cabling' } },
    identification: { projectName: 'Old', folderPack: 'S' },
  };
  expect(sent(saved, { projectName: ' New ', projectType: 'new' })).toEqual({
    commercial: { exclusions: { value: 'cabling' } },
    identification: { projectName: 'New', folderPack: 'S', projectType: 'new' },
  });
});

it('a field emptied on the form is emptied on the card; a first card starts from the form', () => {
  expect(sent({ identification: { projectName: 'Old' } }, { projectName: '' })).toEqual({
    identification: {},
  });
  expect(sent(undefined, { projectName: 'A' })).toEqual({ identification: { projectName: 'A' } });
});

it('people and open items go to the card and back; an empty row is dropped, a half-filled one is not', () => {
  const person = { ...NEW_STAKEHOLDER, name: 'Person 01', email: 'person01@example.com' };
  const lists = {
    stakeholders: [person, NEW_STAKEHOLDER, { ...NEW_STAKEHOLDER, title: 'IT' }],
    openItems: [{ question: 'Who pays the lift?', ownerId: '', due: '' }],
    noOpenItems: false,
  };
  const sentLists = listContent(lists);
  expect(sentLists).toEqual({
    stakeholders: [
      { role: 'decision_maker', name: 'Person 01', email: 'person01@example.com' },
      { role: 'decision_maker', title: 'IT' },
    ],
    openItems: { items: lists.openItems },
  });
  expect(listsOf({ stakeholders: [{ role: 'decision_maker', name: 'Person 01' }] }).stakeholders).toEqual([
    { ...NEW_STAKEHOLDER, name: 'Person 01' },
  ]);
});

it('"none" is an answer of its own; nothing filled is no answer', () => {
  expect(listContent({ stakeholders: [], openItems: [], noOpenItems: true }).openItems).toEqual({
    none: true,
  });
  expect(listContent(listsOf(undefined))).toEqual({ stakeholders: undefined, openItems: undefined });
  expect(listsOf({ openItems: { none: true } }).noOpenItems).toBe(true);
});
