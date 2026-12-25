// Records to confirm: documents an agent or a colleague entered, one line each with its amount, stores, the client's PO and
// the source, so nobody confirms an amount unseen. A confirmed line stays a few seconds with Undo; nothing is recorded
// before that, and the next line does not move under the pointer.
import { useMemo, useState, type ReactNode } from 'react';
import { Button, DataTable, SourceTag, StatusChip, TextField, useI18n } from '@ocs/ui';
import type { MessageKey } from '@ocs/i18n';
import {
  confirmPending,
  rejectPending,
  type CommercialPortfolioRow,
  type Confirmation,
  type SiteSummary,
} from '../api.ts';
import { countryName, dayLabel } from '../dates.ts';
import { useHeldDecisions } from '../held-decisions.ts';
import { amountMissing, kindKey, poCheck, sourceKind, sumEur } from '../record-line.ts';
import { WithPanel } from '../with-panel.tsx';

export function ConfirmRecords(props: {
  records: readonly Confirmation[];
  sites: ReadonlyMap<string, SiteSummary>;
  /** Undefined: this person may not see the money of the stores. */
  money: readonly CommercialPortfolioRow[] | undefined;
  /** The link to the page of a record. */
  target: (r: Confirmation, text: string) => ReactNode;
  onDone: () => void;
}) {
  const { t, language } = useI18n();
  const [settled, setSettled] = useState<readonly string[]>([]);
  const [failed, setFailed] = useState<ReadonlyMap<string, MessageKey>>(new Map());
  const [refusing, setRefusing] = useState<readonly string[] | null>(null);
  const [reason, setReason] = useState('');
  const [sending, setSending] = useState(false);
  const byId = useMemo(() => new Map(props.records.map((r) => [r.id, r])), [props.records]);
  const { held, hold, undo } = useHeldDecisions<'confirm', 'forbidden' | 'invalid'>(
    (id) => confirmPending(byId.get(id)?.kind ?? '', id),
    (refused, more) => {
      setSettled((s) => s.filter((id) => !refused.has(id)));
      setFailed(
        new Map(
          [...refused].map(([id, why]) => [
            id,
            why === 'forbidden' ? 'proposals.forbidden' : 'proposals.refused',
          ]),
        ),
      );
      if (!more) props.onDone();
    },
  );
  const number = (n: number) =>
    n.toLocaleString(language === 'zh' ? 'zh-CN' : 'en-GB', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
  const eur = (n: number) => t('commercial.overview.eur', { eur: number(n) });
  const storesOf = (r: Confirmation) =>
    (r.details?.siteIds ?? (r.siteId ? [r.siteId] : [])).flatMap((id) => {
      const s = props.sites.get(id);
      return s ? [s] : [];
    });
  const title = (r: Confirmation) =>
    r.details ? (r.details.reference ?? r.details.who ?? t(kindKey(r))) : r.label;
  const document = (r: Confirmation) => {
    const d = r.details;
    if (!d) return r.label;
    const more = [
      d.reference ? d.who : null,
      d.what === 'dpia' || d.what === 'lpa' ? t(`proposals.agreement.${d.what}`) : null,
      d.status && ['pending', 'approved', 'rejected', 'paid'].includes(d.status)
        ? t(`commercial.status.${d.status as 'pending'}`)
        : null,
      d.on ? dayLabel(d.on, language) : null,
    ].filter(Boolean);
    return (
      <>
        <strong>{title(r)}</strong> <span className="ocs-muted">{more.join(', ')}</span>
      </>
    );
  };
  const store = (r: Confirmation) => {
    const [first, ...others] = storesOf(r);
    const country = r.details?.countryCode ? countryName(r.details.countryCode, language) : '';
    if (!first) return props.target(r, country || t('proposals.openPage'));
    return (
      <>
        {props.target(r, first.projectId)} {first.name}
        {others.length > 0 ? (
          <span title={others.map((s) => `${s.projectId} ${s.name}`).join('\n')}>
            {' '}
            {t('proposals.moreStores', { n: String(others.length) })}
          </span>
        ) : null}
      </>
    );
  };
  const amount = (r: Confirmation) => {
    const d = r.details;
    if (!d) return '—';
    if (amountMissing(d)) return <StatusChip tone="risk">{t('proposals.noAmount')}</StatusChip>;
    if (!d.money) return '—';
    const { amount: a, currency, eur: e } = d.money;
    return (
      <>
        <strong>
          {number(Number(a))} {currency}
        </strong>
        {currency !== 'EUR' && e ? <span className="ocs-muted"> {eur(Number(e))}</span> : null}
      </>
    );
  };
  const order = (r: Confirmation) => {
    const check = props.money ? poCheck(r, props.money) : null;
    if (!check) return '—';
    if (check.state === 'none') return <StatusChip tone="risk">{t('proposals.noPo')}</StatusChip>;
    return (
      <>
        {eur(check.ordered)}{' '}
        {check.state === 'over' ? (
          <StatusChip tone="breach">{t('proposals.overPo', { eur: number(check.over) })}</StatusChip>
        ) : null}
      </>
    );
  };
  const confirm = (ids: readonly string[]) => {
    setSettled((s) => [...s, ...ids]);
    setFailed(new Map());
    hold({ ids, decision: 'confirm' });
  };
  const takeBack = () => {
    const back = undo();
    if (back) setSettled((s) => s.filter((id) => !back.ids.includes(id)));
  };
  const refuse = async (ids: readonly string[]) => {
    setSending(true);
    const refused = new Map<string, MessageKey>();
    for (const id of ids) {
      const outcome = await rejectPending(byId.get(id)?.kind ?? '', id, reason.trim()).catch(
        () => 'refused' as const,
      );
      if (outcome !== 'ok')
        refused.set(id, outcome === 'forbidden' ? 'proposals.forbidden' : 'proposals.notRejected');
    }
    setSending(false);
    setFailed(refused);
    setRefusing(null);
    props.onDone();
  };
  const ask = (ids: readonly string[]) => {
    setReason('');
    setRefusing(ids);
  };
  const actions = (r: Confirmation) => {
    if (settled.includes(r.id))
      return (
        <span className="ocs-row">
          <Button size="sm" disabled>
            {t('decisions.status.confirmed')}
          </Button>
          {held?.ids.includes(r.id) ? (
            <Button
              size="sm"
              variant="quiet"
              aria-label={`${t('decisions.undo')}: ${title(r)}`}
              onClick={takeBack}
            >
              {t('decisions.undo')}
            </Button>
          ) : null}
        </span>
      );
    const why = failed.get(r.id);
    return (
      <span className="ocs-row">
        <Button
          size="sm"
          aria-label={`${t('proposals.confirmOne')}: ${title(r)}`}
          onClick={() => {
            confirm([r.id]);
          }}
        >
          {t('proposals.confirmOne')}
        </Button>
        <Button
          size="sm"
          variant="quiet"
          aria-label={`${t('mi.proposal.reject')}: ${title(r)}`}
          onClick={() => {
            ask([r.id]);
          }}
        >
          {t('mi.proposal.reject')}
        </Button>
        {why ? <span role="alert">{t(why)}</span> : null}
      </span>
    );
  };
  const pick = (ids: readonly string[]) =>
    ids.flatMap((id) => {
      const r = byId.get(id);
      return r && !settled.includes(id) ? [r] : [];
    });
  const summary = (rows: readonly Confirmation[]) => {
    const sum = sumEur(rows);
    const missing = rows.filter((r) => r.details && amountMissing(r.details)).length;
    return [
      sum === null ? '' : eur(sum),
      missing > 0 ? t('proposals.withoutAmount', { n: String(missing) }) : '',
    ]
      .filter(Boolean)
      .join(', ');
  };
  return (
    <WithPanel
      open={refusing !== null}
      title={t('proposals.rejectTitle')}
      onClose={() => {
        setRefusing(null);
      }}
      panel={
        refusing ? (
          <div className="ocs-stack">
            <ul className="ocs-lines">
              {pick(refusing).map((r) => (
                <li key={r.id}>
                  {t(kindKey(r))}: {title(r)}
                </li>
              ))}
            </ul>
            <TextField
              id="proposals-reject-reason"
              label={t('mi.proposal.reason')}
              value={reason}
              autoFocus
              maxLength={500}
              onChange={(e) => {
                setReason(e.currentTarget.value);
              }}
            />
            <div>
              <Button
                variant="danger"
                disabled={sending || reason.trim() === ''}
                onClick={() => void refuse(refusing)}
              >
                {t('proposals.rejectTitle')}
              </Button>
            </div>
          </div>
        ) : null
      }
    >
      {props.records.some((r) => r.details && amountMissing(r.details)) ? (
        <p className="ocs-muted">{t('proposals.noAmountHint')}</p>
      ) : null}
      <DataTable
        caption={t('proposals.confirm')}
        rows={props.records}
        rowId={(r) => r.id}
        rowLabel={title}
        groupOf={(r) => t(kindKey(r))}
        groupNote={summary}
        columns={[
          {
            key: 'doc',
            label: t('proposals.col.document'),
            phone: 'title',
            wrap: true,
            sortValue: title,
            render: document,
          },
          {
            key: 'store',
            label: t('decisions.col.store'),
            wrap: true,
            sortValue: (r) => storesOf(r)[0]?.projectId ?? '',
            filter: false,
            render: store,
          },
          {
            key: 'amount',
            label: t('proposals.col.amount'),
            align: 'end',
            sortValue: (r) => Number(r.details?.money?.eur ?? r.details?.money?.amount ?? 0),
            filter: false,
            render: amount,
          },
          {
            key: 'po',
            label: t('proposals.col.po'),
            align: 'end',
            phone: 'bare',
            filter: false,
            render: order,
          },
          {
            key: 'source',
            label: t('proposals.col.source'),
            clip: true,
            filter: (r) => r.sourceRef ?? '',
            render: (r) =>
              r.sourceRef ? <SourceTag kind={sourceKind(r.sourceRef)}>{r.sourceRef}</SourceTag> : '—',
          },
          { key: 'go', label: t('proposals.col.decision'), filter: false, render: actions },
        ]}
        batch={(ids, clear) => {
          const rows = pick(ids);
          return (
            <>
              <span>{summary(rows)}</span>
              <Button
                size="sm"
                variant="primary"
                disabled={rows.length === 0}
                onClick={() => {
                  confirm(rows.map((r) => r.id));
                  clear();
                }}
              >
                {t('proposals.confirmChosen')}
              </Button>
              <Button
                size="sm"
                disabled={rows.length === 0}
                onClick={() => {
                  ask(rows.map((r) => r.id));
                  clear();
                }}
              >
                {t('proposals.rejectChosen')}
              </Button>
            </>
          );
        }}
      />
      {held ? (
        <div className="ocs-toast ui-table" role="status">
          <span>
            {t('proposals.confirmed', { count: String(held.ids.length) })}{' '}
            {summary(held.ids.flatMap((id) => byId.get(id) ?? []))}
          </span>
          <button type="button" className="ocs-toast__undo ui-label" onClick={takeBack}>
            {t('decisions.undo')}
          </button>
        </div>
      ) : null}
    </WithPanel>
  );
}
