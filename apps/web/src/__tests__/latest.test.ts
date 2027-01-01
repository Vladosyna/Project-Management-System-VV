import { expect, it } from 'vitest';
import { latestOnly } from '../latest.ts';

it('an overtaken load changes nothing, whether it ends well or not', async () => {
  const latest = latestOnly();
  const shown: string[] = [];
  const show = (load: Promise<string>) =>
    void latest(load).then(
      (v) => shown.push(v),
      () => shown.push('failed'),
    );
  const slow = (value: string, ms: number) =>
    new Promise<string>((resolve, reject) => {
      setTimeout(() => {
        if (value === 'error') reject(new Error(value));
        else resolve(value);
      }, ms);
    });
  show(slow('old', 30));
  show(slow('error', 20));
  show(slow('new', 5));
  await slow('', 50);
  expect(shown).toEqual(['new']);
  show(slow('error', 1));
  await slow('', 10);
  expect(shown).toEqual(['new', 'failed']);
});
