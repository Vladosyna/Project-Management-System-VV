// The link of one client's market, on the store's Market input tab (MI-5, D-37 decision 1). A PM or director issues it,
// sees it once and sends it to the market themselves: OCS never does (CLAUDE.md §3 rule 4). Revoking closes it at once.
import { useCallback, useEffect, useState } from 'react';
import { Button, Form, FormMessage, StatusChip, TextField, useI18n } from '@ocs/ui';
import { countryName } from '../dates.ts';
import {
  domainsIn,
  issueMarketLink,
  lastDayOf,
  loadMarketLinks,
  revokeMarketLink,
  type MarketLinks,
} from '../market-links.ts';
import { MarketWorkbook } from './market-workbook.tsx';
import { withBase } from '../base-path.ts';
import { useLatest } from '../latest.ts';

export function MarketLinkCard(props: {
  clientId: string;
  countryCode: string;
  canIssue: boolean;
  onAnswers: () => void;
}) {
  const { clientId, countryCode } = props;
  const { t, language } = useI18n();
  const [data, setData] = useState<MarketLinks | null>(null);
  const [lastDay, setLastDay] = useState('');
  const [domains, setDomains] = useState('');
  const [reason, setReason] = useState<string | null>(null);
  const [issued, setIssued] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const latest = useLatest();
  const reload = useCallback(() => {
    latest(loadMarketLinks(clientId)).then(
      (d) => {
        setData(d ?? null);
      },
      () => {
        setData(null);
      },
    );
  }, [latest, clientId]);
  useEffect(reload, [reload]);
  if (!data) return null;
  const active = data.links.find((l) => l.countryCode === countryCode && l.state === 'active');
  const run = async (step: () => Promise<boolean>) => {
    const ok = await step().catch(() => false);
    setFailed(!ok);
    if (ok) reload();
  };
  return (
    <section aria-labelledby="market-link-title" className="ocs-stack">
      <h3 id="market-link-title">
        {t('marketLink.title', { country: countryName(countryCode, language) })}{' '}
        {active ? (
          <StatusChip tone="ok">{t('marketLink.active', { date: lastDayOf(active.expiresAt) })}</StatusChip>
        ) : null}
      </h3>
      {active ? <p>{t('marketLink.for', { domains: active.emailDomains.join(', ') || '—' })}</p> : null}
      {!data.open ? <p>{t('marketLink.closed')}</p> : null}
      {data.open && !active && props.canIssue ? (
        <Form
          onSubmit={() =>
            run(async () => {
              const link = await issueMarketLink(clientId, {
                countryCode,
                lastDay,
                emailDomains: domainsIn(domains),
              });
              setIssued(link ?? null);
              return link !== undefined;
            })
          }
        >
          <TextField
            id="market-link-day"
            label={t('marketLink.lastDay')}
            hint={t('marketLink.lastDayHint')}
            type="date"
            value={lastDay}
            onChange={(e) => {
              setLastDay(e.currentTarget.value);
            }}
          />
          <TextField
            id="market-link-domains"
            label={t('marketLink.domains')}
            hint={t('marketLink.domainsHint')}
            value={domains}
            onChange={(e) => {
              setDomains(e.currentTarget.value);
            }}
          />
          <Button type="submit" disabled={lastDay === '' || domainsIn(domains).length === 0}>
            {t('marketLink.issue')}
          </Button>
        </Form>
      ) : null}
      {issued ? (
        <TextField
          id="market-link-url"
          label={t('marketLink.url')}
          hint={t('marketLink.once')}
          readOnly
          value={issued}
          onFocus={(e) => {
            e.currentTarget.select();
          }}
        />
      ) : null}
      {active && props.canIssue && reason === null ? (
        <div>
          <Button
            onClick={() => {
              setReason('');
            }}
          >
            {t('marketLink.revoke')}
          </Button>
        </div>
      ) : null}
      {active && reason !== null ? (
        <Form
          onSubmit={() =>
            run(async () => {
              const ok = await revokeMarketLink(active.id, reason);
              if (ok) {
                setReason(null);
                setIssued(null);
              }
              return ok;
            })
          }
        >
          <TextField
            id="market-link-reason"
            label={t('marketLink.reason')}
            value={reason}
            onChange={(e) => {
              setReason(e.currentTarget.value);
            }}
          />
          <Button type="submit" variant="danger" disabled={reason.trim() === ''}>
            {t('marketLink.revokeNow')}
          </Button>
        </Form>
      ) : null}
      <p>
        <a href={withBase(`/api/clients/${clientId}/markets/${countryCode}/forms.xlsx`)} download>
          {t('marketLink.workbook')}
        </a>{' '}
        {t('marketLink.workbookHint')}
      </p>
      {props.canIssue ? (
        <MarketWorkbook clientId={clientId} countryCode={countryCode} onSaved={props.onAnswers} />
      ) : null}
      {failed ? <FormMessage tone="error">{t('marketLink.failed')}</FormMessage> : null}
    </section>
  );
}
