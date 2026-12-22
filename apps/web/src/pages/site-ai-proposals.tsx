// D-58: AI proposals require a person's decision on My desk or the project's Overview and Technical sections.
import { Link } from '@tanstack/react-router';
import { useEffect, useState } from 'react';
import { Button, FormMessage, LoadFailed, TextField, useI18n } from '@ocs/ui';
import type { MessageKey } from '@ocs/i18n';
import {
  decideAiProposal,
  loadAiProposals,
  loadInstallerPartners,
  loadPortfolio,
  loadStaff,
  type AiProposal,
} from '../api.ts';
import { loadPart } from '../load-part.ts';
import { isPlain, proposalLines } from '../proposal-text.ts';

type Fields = Record<string, unknown>;
/** Field names a person reads; one without a label keeps its own name, spaced. */
const FIELDS = [
  'title',
  'owner',
  'ownerId',
  'due',
  'visibility',
  'type',
  'priority',
  'description',
  'clientId',
  'model',
  'firmware',
  'summary',
  'severity',
  'status',
  'scope',
  'sensorCount',
  'partnerId',
  'proposalRef',
  'items',
  'devices',
  'evidence',
  'body',
  'caseId',
  'team',
  'sn',
  'mac',
  'ip',
] as const;
const spaced = (k: string) => k.replace(/([A-Z])/g, ' $1').toLowerCase();

function Row(props: {
  p: AiProposal;
  names: ReadonlyMap<string, string>;
  showStore: boolean;
  onDone: () => void;
}) {
  const { t } = useI18n();
  const label = (k: string) =>
    (FIELDS as readonly string[]).includes(k)
      ? t(`aiProposals.field.${k as (typeof FIELDS)[number]}`)
      : spaced(k);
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
      {proposalLines(props.p.input, props.names, t('aiProposals.unknown'))
        .map((l) => `${label(l.key)}: ${l.value}`)
        .join(' · ')}
      <div className="ocs-board__meta">
        {t('aiProposals.from', { agent: props.p.agent, source: props.p.source.label ?? props.p.source.ref })}
      </div>
      {mode === 'edit'
        ? Object.entries(fields)
            .filter(([k, v]) => k !== 'siteId' && isPlain(v))
            .map(([k, v]) => (
              <TextField
                key={k}
                id={`aip-${props.p.id}-${k}`}
                label={label(k)}
                value={String(v)}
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
export function AiProposalList(props: {
  siteId?: string;
  /** Home shows the first few and links to the Proposals page. */
  max?: number;
  onDecided: () => void;
}) {
  const { t } = useI18n();
  const [list, setList] = useState<AiProposal[] | 'failed' | null>(null);
  const [names, setNames] = useState<ReadonlyMap<string, string>>(new Map());
  const [version, setVersion] = useState(0);
  useEffect(() => {
    let active = true;
    loadAiProposals(props.siteId).then(
      (rows) => {
        if (active) setList(rows);
      },
      () => {
        if (active) setList('failed');
      },
    );
    return () => {
      active = false;
    };
  }, [props.siteId, version]);
  // Names for the ids in the proposals, read only when there is something to show.
  const some = Array.isArray(list) && list.length > 0;
  useEffect(() => {
    if (!some) return;
    void Promise.all([
      loadPart(loadStaff(), []),
      loadPart(loadPortfolio(), { clients: [], sites: [] }),
      loadPart(loadInstallerPartners(), []),
    ]).then(([staff, p, partners]) => {
      setNames(
        new Map([
          ...staff.value.map((x) => [x.id, x.name] as const),
          ...p.value.clients.map((x) => [x.id, x.name] as const),
          ...p.value.sites.map((x) => [x.id, x.projectId] as const),
          ...partners.value.map((x) => [x.id, x.name] as const),
        ]),
      );
    });
  }, [some]);
  if (list === 'failed')
    return (
      <LoadFailed
        onRetry={() => {
          setVersion((n) => n + 1);
        }}
      />
    );
  if (!list || list.length === 0) return null;
  const rows = props.max === undefined ? list : list.slice(0, props.max);
  const title = t('aiProposals.title', { n: String(list.length) });
  return (
    <section aria-label={title}>
      <h3>{title}</h3>
      <ul>
        {rows.map((p) => (
          <Row
            key={p.id}
            p={p}
            names={names}
            showStore={props.siteId === undefined}
            onDone={() => {
              setVersion((n) => n + 1);
              props.onDecided();
            }}
          />
        ))}
      </ul>
      {rows.length < list.length ? (
        <Link to="/proposals">{t('aiProposals.all', { n: String(list.length) })}</Link>
      ) : null}
    </section>
  );
}
