// AI suggestions on a Market Input form (MI-3, D-56 (2)): the open proposals of one request, in the form's field order.
// Each shows the field, the proposed value next to the current answer, the agent, the source message and when.
// Accept makes it the current answer (the old one is kept); Reject opens a reason field (Vlad, 8 Dec) and needs a reason. A person decides; the API checks
// who may. i18n keys only; labels in EN / 中文.
import { useCallback, useEffect, useId, useState } from 'react';
import { Button, FormMessage, TextField, useI18n } from '@ocs/ui';
import { decideMarketProposal, loadMarketProposals, type MarketProposal } from '../api.ts';
import { acceptable, acceptSuggestions } from '../accept-suggestions.ts';
import { dayLabel } from '../dates.ts';
import { agentName } from '../record-words.ts';
import { answerText, decisionInput } from '../market-input.ts';
import { useLatest } from '../latest.ts';

type Outcome = 'forbidden' | 'invalid' | 'failed' | 'reason_needed';

function ProposalRow(props: { proposal: MarketProposal; onDone: () => void }) {
  const { t, language } = useI18n();
  const p = props.proposal;
  const label = language === 'zh' ? p.labelZh : p.labelEn;
  // Vlad, 8 Dec (as #298): the reason field shows only once the person chooses Reject.
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState('');
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const decide = async (decision: 'accepted' | 'rejected') => {
    const input = decisionInput(decision, reason);
    if (!input) {
      setOutcome('reason_needed');
      return;
    }
    const r = await decideMarketProposal(p.id, input).catch(() => 'failed' as const);
    setOutcome(r === 'ok' ? null : r);
    if (r === 'ok') props.onDone();
  };
  return (
    <li className="ocs-board__card ocs-suggestion">
      <div className="ocs-suggestion__text">
        <div className="ocs-board__title">
          {label}: {answerText(p.type, p.value, t)}
        </div>
        <div className="ocs-board__meta">
          {t('mi.proposal.current', { value: p.current === null ? '—' : answerText(p.type, p.current, t) })} ·{' '}
          {t('mi.proposal.from', {
            agent: agentName(p.agent),
            source: p.sourceMessage,
            at: dayLabel(p.proposedAt.slice(0, 10), language),
          })}
        </div>
      </div>
      {rejecting ? (
        <>
          <TextField
            id={`mi-reject-${p.id}`}
            label={t('mi.proposal.reason')}
            value={reason}
            onChange={(e) => {
              setReason(e.currentTarget.value);
            }}
          />
          <div className="ocs-row">
            <Button
              type="button"
              variant="secondary"
              aria-label={`${t('mi.proposal.reject')}: ${label}`}
              onClick={() => {
                void decide('rejected');
              }}
            >
              {t('mi.proposal.reject')}
            </Button>{' '}
            <Button
              type="button"
              variant="secondary"
              onClick={() => {
                setRejecting(false);
                setReason('');
                setOutcome(null);
              }}
            >
              {t('mi.proposal.cancel')}
            </Button>
          </div>
        </>
      ) : (
        <div className="ocs-row">
          <Button
            type="button"
            aria-label={`${t('mi.proposal.accept')}: ${label}`}
            onClick={() => {
              void decide('accepted');
            }}
          >
            {t('mi.proposal.accept')}
          </Button>{' '}
          <Button
            type="button"
            variant="secondary"
            aria-label={`${t('mi.proposal.reject')}: ${label}`}
            onClick={() => {
              setRejecting(true);
            }}
          >
            {t('mi.proposal.reject')}
          </Button>
        </div>
      )}
      {outcome ? <FormMessage tone="error">{t(`mi.proposal.${outcome}`)}</FormMessage> : null}
    </li>
  );
}

/** The request's open AI suggestions; nothing is shown when there are none or the role may not see them. */
export function ProposalReview(props: { requestId: string; version?: number; onDone: () => void }) {
  const { t } = useI18n();
  const [list, setList] = useState<readonly MarketProposal[]>([]);
  const [sending, setSending] = useState(false);
  const [left, setLeft] = useState(0);
  const headingId = useId(); // several requests can be on one page (Proposals)
  const latest = useLatest();
  const reload = useCallback(() => {
    latest(loadMarketProposals(props.requestId)).then(
      (l) => {
        setList(l ?? []);
      },
      () => {
        setList([]);
      },
    );
  }, [latest, props.requestId]);
  // `version`: the page around it was read again.
  useEffect(reload, [reload, props.version]);
  if (list.length === 0) return null;
  const good = acceptable(list);
  const acceptAll = async () => {
    setSending(true);
    setLeft(await acceptSuggestions(good));
    setSending(false);
    reload();
    props.onDone();
  };
  return (
    <section aria-labelledby={headingId}>
      <h3 id={headingId}>{t('mi.proposal.title', { count: String(list.length) })}</h3>
      {good.length > 1 ? (
        <Button type="button" size="sm" variant="primary" disabled={sending} onClick={() => void acceptAll()}>
          {t('mi.proposal.acceptAll', { count: String(good.length) })}
        </Button>
      ) : null}
      {good.length < list.length ? <p className="ocs-muted">{t('mi.proposal.twice')}</p> : null}
      {left > 0 ? (
        <FormMessage tone="error">{t('mi.proposal.left', { count: String(left) })}</FormMessage>
      ) : null}
      <ul className="ocs-board__list">
        {list.map((p) => (
          <ProposalRow
            key={p.id}
            proposal={p}
            onDone={() => {
              reload();
              props.onDone();
            }}
          />
        ))}
      </ul>
    </section>
  );
}
