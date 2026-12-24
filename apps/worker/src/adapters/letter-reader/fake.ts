// A reader that answers what the test gives it, and remembers what it was asked.
import type { LetterQuestion, LetterReader } from './port.ts';

export function fakeLetterReader(answer: (q: LetterQuestion) => unknown) {
  const asked: LetterQuestion[] = [];
  const reader: LetterReader = {
    read: (q) => {
      asked.push(q);
      return Promise.resolve().then(() => answer(q));
    },
  };
  return { asked, reader };
}
