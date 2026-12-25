import { describe, expect, it } from 'vitest';
import { logText } from '../errors.ts';

describe('logText (security review, 25 Dec)', () => {
  it("keeps a failed query's text and cause, never its parameters", () => {
    const err = new Error(
      'Failed query: insert into "contact" ("email", "phone") values ($1, $2)\nparams: person09@example.test,+34 600 000 009',
      { cause: new Error('duplicate key value violates unique constraint "contact_email"') },
    );
    const text = logText(err);
    expect(text).toContain('Failed query: insert into "contact"');
    expect(text).toContain('params: <hidden>');
    expect(text).toContain('duplicate key value');
    expect(text).not.toMatch(/person09|600 000/);
  });

  it('logs any other error as it is', () => {
    expect(logText(new TypeError('x is not a function'))).toBe('TypeError: x is not a function');
  });
});
