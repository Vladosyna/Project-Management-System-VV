// A failed sign-in names its real cause, not always "wrong password".
import { describe, expect, it } from 'vitest';
import { signInErrorKey } from '../pages/login.tsx';

describe('signInErrorKey', () => {
  it('maps each status to its message', () => {
    expect(signInErrorKey(401)).toBe('auth.signIn.failed');
    expect(signInErrorKey(429)).toBe('auth.signIn.tooMany');
    expect(signInErrorKey(403)).toBe('auth.signIn.origin');
    expect(signInErrorKey(500)).toBe('auth.signIn.unavailable');
    expect(signInErrorKey(undefined)).toBe('auth.signIn.unavailable');
  });
});
