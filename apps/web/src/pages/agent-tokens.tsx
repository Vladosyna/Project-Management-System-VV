// D-61 tier C: personal tokens for agents that cannot sign in with OAuth. Created by the person for themselves,
// shown once (with a ready config), at most 90 days, revoked in one click. Never stored in the browser.
import { useEffect, useState } from 'react';
import { Button, Card, FormMessage, useI18n } from '@ocs/ui';
import { createAgentToken, loadAgentTokens, revokeAgentToken, type AgentTokenInfo } from '../api.ts';
import { Day } from '../day.tsx';
import { bridgeJson, CopyBlock, mcpUrl } from './connect-agent.tsx';

export function AgentTokens() {
  const { t } = useI18n();
  const [tokens, setTokens] = useState<AgentTokenInfo[] | 'failed' | null>(null);
  const [version, setVersion] = useState(0);
  const [name, setName] = useState('');
  const [days, setDays] = useState(90);
  const [created, setCreated] = useState<string | null>(null);
  const [invalid, setInvalid] = useState(false);
  useEffect(() => {
    loadAgentTokens().then(setTokens, () => {
      setTokens('failed');
    });
  }, [version]);

  const create = async () => {
    setInvalid(false);
    const r = await createAgentToken(name.trim(), days).catch(() => 'invalid' as const);
    if (r === 'invalid') {
      setInvalid(true);
      return;
    }
    setCreated(r.token);
    setName('');
    setVersion((v) => v + 1);
  };
  const revoke = async (id: string) => {
    if ((await revokeAgentToken(id).catch(() => 'failed')) === 'ok') setVersion((v) => v + 1);
    else setTokens('failed');
  };

  return (
    <Card>
      <h2>{t('tokens.title')}</h2>
      <p>{t('tokens.intro')}</p>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void create();
        }}
      >
        <label>
          {t('tokens.name')}
          <input
            value={name}
            maxLength={100}
            required
            onChange={(e) => {
              setName(e.target.value);
            }}
          />
        </label>{' '}
        <label>
          {t('tokens.days')}
          <input
            type="number"
            min={1}
            max={90}
            value={days}
            onChange={(e) => {
              setDays(Number(e.target.value));
            }}
          />
        </label>{' '}
        <Button type="submit">{t('tokens.create')}</Button>
      </form>
      {invalid ? <FormMessage tone="error">{t('tokens.invalid')}</FormMessage> : null}
      {created ? (
        <div>
          <FormMessage tone="ok">{t('tokens.once')}</FormMessage>
          <CopyBlock text={created} label={t('tokens.token')} />
          <p>{t('tokens.config')}</p>
          <CopyBlock text={bridgeJson(mcpUrl(), created)} label={t('tokens.config')} />
        </div>
      ) : null}
      {tokens === 'failed' ? <FormMessage tone="error">{t('agents.failed')}</FormMessage> : null}
      {Array.isArray(tokens) && tokens.length > 0 ? (
        <table className="ocs-table">
          <thead>
            <tr>
              <th scope="col">{t('tokens.name')}</th>
              <th scope="col">{t('tokens.hint')}</th>
              <th scope="col">{t('tokens.expires')}</th>
              <th scope="col">{t('tokens.lastUsed')}</th>
              <th scope="col">{t('agents.col.do')}</th>
            </tr>
          </thead>
          <tbody>
            {tokens.map((k) => (
              <tr key={k.id}>
                <td>{k.name}</td>
                <td>…{k.hint}</td>
                <td>
                  <Day on={k.expiresAt} />
                </td>
                <td>
                  <Day on={k.lastUsedAt} />
                </td>
                <td>
                  {k.active ? (
                    <Button
                      type="button"
                      aria-label={`${t('tokens.revoke')}: ${k.name}`}
                      onClick={() => void revoke(k.id)}
                    >
                      {t('tokens.revoke')}
                    </Button>
                  ) : (
                    t('tokens.inactive')
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : null}
    </Card>
  );
}
