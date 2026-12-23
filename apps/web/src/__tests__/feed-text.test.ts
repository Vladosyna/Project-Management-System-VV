import { expect, it } from 'vitest';
import { translate, type MessageKey } from '@ocs/i18n';
import { feedText, stepText } from '../feed-text.ts';

const t = (key: MessageKey) => translate('en', key);

it('a feed item never shows a code (visual audit, 23 Dec)', () => {
  expect(feedText(t, { kind: 'installer_job', text: 'full', detail: {} })).toBe('Full on-site');
  expect(feedText(t, { kind: 'commercial', text: 'client_quote', detail: { type: 'client_quote' } })).toBe(
    'Client quotation',
  );
  expect(feedText(t, { kind: 'commercial', text: 'REF-1', detail: { type: 'client_quote' } })).toBe('REF-1');
  expect(feedText(t, { kind: 'step', text: 'card_complete', detail: {} })).toBe('Card complete');
  expect(feedText(t, { kind: 'comment', text: 'full', detail: {} })).toBe('full');
});

it('a step that is a gate of the template is said in words', () => {
  expect(stepText(t, 'po')).toBe('PO');
  expect(stepText(t, 'site_survey')).toBe('Site survey');
});
