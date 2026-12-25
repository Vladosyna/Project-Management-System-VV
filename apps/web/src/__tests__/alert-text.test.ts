import { expect, it } from 'vitest';
import { translate, type MessageKey } from '@ocs/i18n';
import { alertText, ruleOf } from '../alert-text.ts';
import { sourceLabel } from '../source.ts';

const say = (language: 'en' | 'zh') => (key: MessageKey, values?: Record<string, string>) =>
  translate(language, key, values);
const alert = (ref: string, title: string, projectId: string | null = 'CLIENTA-PT-LIS-001') => ({
  projectId,
  title,
  source: { kind: 'alert', ref },
});

it('an alert reads as the sentence of its rule, in the language of the screen', () => {
  const a = alert('R50:x', 'CLIENTA-PT-LIS-001: installed with an approved DPIA, not calibrated yet (R50)');
  expect(alertText(say('en'), 'en', a)).toBe('Can be calibrated: installed, DPIA approved');
  expect(alertText(say('zh'), 'zh', a)).toBe('可以校准：已安装，DPIA 已批准');
});

it('keeps the day of the installation and the case it is about', () => {
  const dated = alert('R9:x', 'CLIENTA-PT-LIS-001: installation 2099-01-05, readiness not confirmed (R9)');
  expect(alertText(say('en'), 'en', dated)).toMatch(/^Installation Mon 5 Jan 2099: /);
  const about = alert('R18:x', 'CS-0001: a camera is dark: no ETA 2 working days after it was taken (R18)');
  expect(alertText(say('en'), 'en', about)).toBe('CS-0001: a camera is dark: no ETA yet, set one');
});

it('what has facts of its own keeps them, without the Project ID and the rule', () => {
  const short = alert('R44:x', 'CLIENTA-PT-LIS-001: installation 2027-01-05, short 2 × CAM (R44)');
  expect(alertText(say('en'), 'en', short)).toBe('Installation 2027-01-05, short 2 × CAM');
  expect(alertText(say('en'), 'en', { ...short, source: { kind: 'manual', ref: null } })).toBe(short.title);
});

it('the source names the rule, never the key of the database', () => {
  expect(ruleOf({ kind: 'alert', ref: 'R50:abc:2026-12-01' })).toBe('R50');
  expect(sourceLabel(say('en'), { kind: 'alert', ref: 'R50:abc' })).toBe('Source: Rule R50');
  expect(sourceLabel(say('en'), { kind: 'alert', ref: 'COND:abc:def' })).toBe('Source: Alert');
  expect(sourceLabel(say('en'), { kind: 'mail', ref: 'id@example.com' })).toBe(
    'Source: Mail · id@example.com',
  );
});
