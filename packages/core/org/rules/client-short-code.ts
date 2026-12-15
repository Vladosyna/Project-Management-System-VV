// SOP-DEL-02 §3 — evaluator. Reads only ./client-short-code.config.ts; refuses with RuleViolation citing the clause.
import { RuleViolation } from '../../kernel/index.ts';
import { clientShortCodeRule } from './client-short-code.config.ts';

/** Throws unless `code` is one or more Latin capital letters. Callers upper-case the input first. */
export function checkClientShortCode(code: string): void {
  const { letters, cite } = clientShortCodeRule;
  let onlyLetters = true;
  for (const c of code) if (!letters.includes(c)) onlyLetters = false;
  if (code.length === 0 || !onlyLetters) {
    throw new RuleViolation(cite, `client short code "${code}" must be letters A–Z only`);
  }
}
