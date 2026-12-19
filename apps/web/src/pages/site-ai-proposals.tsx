// D-58: AI proposals require a person's decision on My desk or the project's Overview and Technical sections.
import { Link } from '@tanstack/react-router';
import { useEffect, useState } from 'react';
import { Button, FormMessage, TextField, useI18n } from '@ocs/ui';
import type { MessageKey } from '@ocs/i18n';
import { decideAiProposal, loadAiProposals, type AiProposal } from '../api.ts';

type Fields = Record<string, unknown>;
const plain = (v: unknown) => typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean';
/** Ids are shown by the page itself; the rest is what the person checks. */
const shown = (input: Fields) => Object.entries(input).filter(([k]) => k !== 'siteId');
const text = (v: unknown) => (typeof v === 'string' ? v : JSON.stringify(v));

function Row(props: { p: AiProposal; showStore: boolean; onDone: () => void }) {
  const { t } = useI18n();
  const [mode, setMode] = useState<'view' | 'edit' | 'reject'>('view');
  const [fields, setFields] = useState<Fields>(props.p.input);
  const [reason, setReason] = useState('');
  const [error, setError] = useState<MessageKey | null>(null);
  const what = t(`aiProposals.target.${props.p.targetCommand}` as MessageKey);
  const decide = async (body: Record<string, unknown>) => {
    setError(null);
    const r = await decideAiProposal(props.p.id, body).catch(() => 'failed' as const);
    if (r === 'ok') props.onDone();
    else setError(`aiProposals.outcome.${r}` as MessageKey);
  };
  const edited = (): Fields => {
    const out: Fields = {};
    for (const [k, v] of Object.entries(fields)) {
      const was = props.p.input[k];
      out[k] = typeof was === 'number' && typeof v === 'string' ? Number(v) : v;
    }
    return out;
  };
  return (
    <li>
      {props.showStore && props.p.siteId ? (
        <>
          <Link to="/sites/$siteId" params={{ siteId: props.p.siteId }}>
            {props.p.projectId}
          </Link>{' '}
          ·{' '}
        </>
      ) : null}
      <strong>{what}</strong>:{' '}
      {shown(props.p.input)
        .map(([k, v]) => `${k}: ${text(v)}`)
        .join(' · ')}
      <div className="ocs-board__meta">
        {t('aiProposals.from', { agent: props.p.agent, source: props.p.source.label ?? props.p.source.ref })}
      </div>
      {mode === 'edit'
        ? shown(fields)
            .filter(([, v]) => plain(v))
            .map(([k, v]) => (
              <TextField
                key={k}
                id={`aip-${props.p.id}-${k}`}
                label={k}
                value={text(v)}
                onChange={(e) => {
                  setFields({ ...fields, [k]: e.currentTarget.value });
                }}
              />
            ))
        : null}
      {mode === 'reject' ? (
        <TextField
          id={`aip-${props.p.id}-reason`}
          label={t('aiProposals.reason')}
          value={reason}
          onChange={(e) => {
            setReason(e.currentTarget.value);
          }}
        />
      ) : null}
      <div>
        {mode === 'view' ? (
          <>
            <Button
              aria-label={`${t('aiProposals.accept')}: ${what}`}
              onClick={() => void decide({ decision: 'accept' })}
            >
              {t('aiProposals.accept')}
            </Button>{' '}
            <Button
              variant="secondary"
              aria-label={`${t('aiProposals.edit')}: ${what}`}
              onClick={() => {
                setMode('edit');
              }}
            >
              {t('aiProposals.edit')}
            </Button>{' '}
            <Button
              variant="secondary"
              aria-label={`${t('aiProposals.reject')}: ${what}`}
              onClick={() => {
                setMode('reject');
              }}
            >
              {t('aiProposals.reject')}
            </Button>
          </>
        ) : (
          <>
            <Button
              onClick={() => {
                if (mode === 'edit') void decide({ decision: 'edit', input: edited() });
                else if (reason.trim()) void decide({ decision: 'reject', reason: reason.trim() });
                else setError('aiProposals.reasonNeeded');
              }}
            >
              {t(mode === 'edit' ? 'aiProposals.saveAccept' : 'aiProposals.reject')}
            </Button>{' '}
            <Button
              variant="secondary"
              onClick={() => {
                setMode('view');
                setFields(props.p.input);
                setError(null);
              }}
            >
              {t('commercial.cancel')}
            </Button>
          </>
        )}
      </div>
      {error ? <FormMessage tone="error">{t(error)}</FormMessage> : null}
    </li>
  );
}

/** Without a siteId, the query returns all proposals visible under the person's existing permissions. */
export function AiProposalList(props: { siteId?: string; onDecided: () => void }) {
  const { t } = useI18n();
  const [list, setList] = useState<AiProposal[] | null>(null);
  const [version, setVersion] = useState(0);
  useEffect(() => {
    let active = true;
    loadAiProposals(props.siteId).then(
      (rows) => {
        if (active) setList(rows);
      },
      () => {
        if (active) setList(null);
      },
    );
    return () => {
      active = false;
    };
  }, [props.siteId, version]);
  if (!list || list.length === 0) return null;
  const title = t('aiProposals.title', { n: String(list.length) });
  return (
    <section aria-label={title}>
      <h3>{title}</h3>
      <ul>
        {list.map((p) => (
          <Row
            key={p.id}
            p={p}
            showStore={props.siteId === undefined}
            onDone={() => {
              setVersion((n) => n + 1);
              props.onDecided();
            }}
          />
        ))}
      </ul>
    </section>
  );
}
