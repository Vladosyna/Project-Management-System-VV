// Interface revision (Vlad, 21 Dec): the person's own things sit under their name at the foot of the menu, not in the
// main menu or on Home: their AI agents (D-33), adding a passkey (ADR-002) and signing out.
import { useState } from 'react';
import { Link, useNavigate } from '@tanstack/react-router';
import { Button, FormMessage, useI18n } from '@ocs/ui';
import { authClient } from './auth-client.ts';

/** `external`: an installer or client, who has no AI agents. */
export function UserMenu({ external = false }: { external?: boolean }) {
  const { t } = useI18n();
  const navigate = useNavigate();
  const [passkeyAdded, setPasskeyAdded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function addPasskey() {
    setError(null);
    const result = await authClient.passkey.addPasskey();
    if (result.error) setError(t('auth.error.generic'));
    else setPasskeyAdded(true);
  }
  async function signOut() {
    await authClient.signOut();
    await navigate({ to: '/login' });
  }
  return (
    <>
      {external ? null : (
        <Link to="/agents" className="ocs-nav__link">
          {t('nav.agents')}
        </Link>
      )}
      <Button variant="secondary" onClick={() => void addPasskey()}>
        {t('home.security.addPasskey')}
      </Button>
      <Button variant="secondary" onClick={() => void signOut()}>
        {t('home.security.signOut')}
      </Button>
      {passkeyAdded ? <FormMessage tone="ok">{t('home.security.passkeyAdded')}</FormMessage> : null}
      {error ? <FormMessage tone="error">{error}</FormMessage> : null}
    </>
  );
}
