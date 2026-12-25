// What a feed item says, in words: a step, a commercial record and an installer job carry a code (D-69, "Words").
import type { Language, MessageKey } from '@ocs/i18n';
import { alertText } from './alert-text.ts';
import type { FeedItem } from './api.ts';

type T = (key: MessageKey, values?: Record<string, string>) => string;
const STEPS = [
  ...['card_requested', 'card_received', 'card_complete', 'readiness_confirmed', 'go_no_go'],
  ...['installed', 'accepted'],
];

/** A step in words. Another key is a gate of the client's template: a short one is an abbreviation (PO, DPIA). */
export function stepText(t: T, step: string): string {
  if (STEPS.includes(step)) return t(`lifecycle.step.${step}` as MessageKey);
  if (step.length <= 4) return step.toUpperCase();
  const words = step.replaceAll(/[_-]+/g, ' ');
  return `${words.charAt(0).toUpperCase()}${words.slice(1)}`;
}

export function feedText(
  t: T,
  item: Pick<FeedItem, 'kind' | 'text' | 'detail'> & Partial<Pick<FeedItem, 'source'>>,
  language: Language = 'en',
  projectId?: string | null,
): string {
  if (item.kind === 'alert_raised' && item.source)
    return alertText(t, language, { title: item.text, projectId: projectId ?? null, source: item.source });
  if (item.kind === 'step') return stepText(t, item.text);
  if (item.kind === 'installer_job') return t(`installers.scope.${item.text}` as MessageKey);
  if (item.kind === 'commercial' && item.text === item.detail.type)
    return t(`commercial.kind.${item.text}` as MessageKey);
  return item.text;
}
