// D-61 tier C: personal tokens for agents that cannot sign in with OAuth. Created by the person for themselves,
// shown once (with a ready config), at most 90 days, revoked in one click. Never stored in the browser.
import { useEffect, useState } from 'react';
import { Button, Card, DataTable, FormMessage, useI18n } from '@ocs/ui';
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
        <DataTable
          caption={t('tokens.title')}
          rows={tokens}
          rowId={(k) => k.id}
          columns={[
            { key: 'name', label: t('tokens.name'), phone: 'title', render: (k) => k.name },
            { key: 'hint', label: t('tokens.hint'), render: (k) => <>…{k.hint}</> },
            { key: 'expires', label: t('tokens.expires'), render: (k) => <Day on={k.expiresAt} /> },
            { key: 'used', label: t('tokens.lastUsed'), render: (k) => <Day on={k.lastUsedAt} /> },
            {
              key: 'do',
              label: t('agents.col.do'),
              render: (k) =>
                k.active ? (
                  <Button
                    type="button"
                    aria-label={`${t('tokens.revoke')}: ${k.name}`}
                    onClick={() => void revoke(k.id)}
                  >
                    {t('tokens.revoke')}
                  </Button>
                ) : (
                  t('tokens.inactive')
                ),
            },
          ]}
        />
      ) : null}
    </Card>
  );
}
