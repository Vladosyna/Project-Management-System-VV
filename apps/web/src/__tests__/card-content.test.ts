import { expect, it } from 'vitest';
import { cardContent } from '../card-content.ts';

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
