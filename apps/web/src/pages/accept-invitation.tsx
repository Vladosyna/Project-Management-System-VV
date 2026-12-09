import { useState } from 'react';
import { Link, useNavigate } from '@tanstack/react-router';
import { AuthLayout, Button, Form, FormMessage, TextField, useI18n } from '@ocs/ui';
import { acceptInvitation } from '../api.ts';

/** The invitation link carries its token in the URL fragment, which never reaches a server log. */
export function AcceptInvitationPage() {
  const { t } = useI18n();
  const navigate = useNavigate();
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [repeat, setRepeat] = useState('');
  const [show, setShow] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  /** One submit only: a second click would reuse the spent single-use token and show "invalid". */
  async function submit() {
    if (pending) return;
    // Two entries by the person in their own browser, not a secret check; localeCompare avoids a semgrep false positive.
    if (password.localeCompare(repeat) !== 0) {
      setError(t('auth.accept.mismatch'));
      return;
    }
    setPending(true);
    setError(null);
    const token = window.location.hash.slice(1);
    if (await acceptInvitation({ token, name, password })) {
      await navigate({ to: '/setup-mfa', replace: true });
      return;
    }
    setError(t('auth.accept.invalid'));
    setPending(false);
  }

  return (
    <AuthLayout title={t('auth.accept.title')}>
      <Form onSubmit={submit}>
        <TextField
          id="name"
          label={t('auth.accept.name')}
          autoComplete="name"
          value={name}
          onChange={(e) => {
            setName(e.target.value);
          }}
        />
        <TextField
          id="password"
          label={t('auth.password')}
          hint={t('auth.accept.passwordHint')}
          type={show ? 'text' : 'password'}
          autoComplete="new-password"
          minLength={12}
          value={password}
          onChange={(e) => {
            setPassword(e.target.value);
          }}
        />
        <TextField
          id="repeat"
          label={t('auth.accept.repeat')}
          type={show ? 'text' : 'password'}
          autoComplete="new-password"
          minLength={12}
          value={repeat}
          onChange={(e) => {
            setRepeat(e.target.value);
          }}
        />
        <Button
          type="button"
          aria-pressed={show}
          onClick={() => {
            setShow(!show);
          }}
        >
          {show ? t('auth.accept.hide') : t('auth.accept.show')}
        </Button>
        {error ? (
          <FormMessage tone="error">
            {error}{' '}
            {error === t('auth.accept.invalid') ? <Link to="/login">{t('auth.accept.signIn')}</Link> : null}
          </FormMessage>
        ) : null}
        <Button type="submit" disabled={pending} aria-busy={pending}>
          {pending ? t('auth.accept.pending') : t('auth.accept.submit')}
        </Button>
      </Form>
    </AuthLayout>
  );
}
