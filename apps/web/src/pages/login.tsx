import { useState } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { AuthLayout, Button, Form, FormMessage, TextField, useI18n } from '@ocs/ui';
import { authClient } from '../auth-client.ts';

/** Password, then the TOTP code; or a passkey alone. */
/**
 * The real cause of a failed sign-in, not always "wrong password": 401 wrong email or password; 429 too many
 * attempts (better-auth rate limit); 403 the page was opened from an address the server does not trust; else the
 * server or the network failed.
 */
export function signInErrorKey(status: number | undefined) {
  if (status === 401) return 'auth.signIn.failed';
  if (status === 429) return 'auth.signIn.tooMany';
  if (status === 403) return 'auth.signIn.origin';
  return 'auth.signIn.unavailable';
}

export function LoginPage() {
  const { t } = useI18n();
  const navigate = useNavigate();
  const [step, setStep] = useState<'password' | 'totp'>('password');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  /**
   * D-33: when an AI client sent the person here to sign in (OAuth authorize), the auth client carries the signed
   * OAuth query and the server answers with where to continue (the consent page or the client); otherwise home.
   */
  const home = async (data?: unknown) => {
    const next = data as { redirect?: boolean; url?: string } | null | undefined;
    if (next?.redirect && typeof next.url === 'string') window.location.assign(next.url);
    else await navigate({ to: '/' });
  };

  async function signIn() {
    setError(null);
    const { data, error: failed } = await authClient.signIn.email({ email, password });
    if (failed) {
      setError(t(signInErrorKey(failed.status)));
      return;
    }
    if ('twoFactorRedirect' in data && data.twoFactorRedirect) setStep('totp');
    else await home(data);
  }

  async function verify() {
    setError(null);
    const { data, error: failed } = await authClient.twoFactor.verifyTotp({ code });
    if (failed) setError(t('auth.totp.failed'));
    else await home(data);
  }

  async function passkey() {
    setError(null);
    const result = await authClient.signIn.passkey();
    if (result.error) setError(t('auth.error.generic'));
    else await home(result.data);
  }

  if (step === 'totp') {
    return (
      <AuthLayout title={t('auth.totp.title')}>
        <Form onSubmit={verify}>
          <TextField
            id="code"
            label={t('auth.totp.code')}
            inputMode="numeric"
            autoComplete="one-time-code"
            value={code}
            onChange={(e) => {
              setCode(e.target.value);
            }}
          />
          {error ? <FormMessage tone="error">{error}</FormMessage> : null}
          <Button type="submit">{t('auth.totp.submit')}</Button>
        </Form>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout title={t('auth.signIn.title')}>
      <Form onSubmit={signIn}>
        <TextField
          id="email"
          label={t('auth.email')}
          type="email"
          autoComplete="username webauthn"
          value={email}
          onChange={(e) => {
            setEmail(e.target.value);
          }}
        />
        <TextField
          id="password"
          label={t('auth.password')}
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(e) => {
            setPassword(e.target.value);
          }}
        />
        {error ? <FormMessage tone="error">{error}</FormMessage> : null}
        <Button type="submit">{t('auth.signIn.submit')}</Button>
        <Button variant="secondary" onClick={() => void passkey()}>
          {t('auth.signIn.passkey')}
        </Button>
      </Form>
    </AuthLayout>
  );
}
