// One case beside the list (D-53, D-69): its facts, the next status, opening it to the client, the thread, and the comment
// box that says who will read it.
import { Link } from '@tanstack/react-router';
import { useEffect, useState } from 'react';
import {
  AudienceComposer,
  Button,
  Form,
  FormMessage,
  LoadFailed,
  SelectField,
  SidePanel,
  StatusChip,
  TextField,
  Thread,
  useI18n,
  type Audience,
} from '@ocs/ui';
import type { MessageKey } from '@ocs/i18n';
import {
  addCaseComment,
  addShownComment,
  loadCase,
  loadCaseThread,
  loadInstallerPartners,
  loadWarranty,
  openCaseToClient,
  publishCaseComment,
  type CaseComment,
  type CaseDetail,
  type SiteSummary,
  type StaffMember,
  type Warranty,
} from '../api.ts';
import { withBase } from '../base-path.ts';
import { dayLabel } from '../dates.ts';
import { CaseWorkItems } from './case-work-items.tsx';
import { CaseLetters } from './case-mail.tsx';
import { CaseStatusForm } from './case-status.tsx';
import { useWarrantyText } from './site-warranty.tsx';

type Outcome = 'ok' | 'forbidden' | 'invalid' | 'failed' | 'internal';
const TEAMS = ['delivery', 'platform', 'algorithms', 'firmware', 'testing'] as const;

export function CasePanel(props: {
  caseId: string;
  clientCode: string;
  sites: readonly SiteSummary[];
  staff: readonly StaffMember[];
  onChanged: () => void;
  onClose: () => void;
}) {
  const { t, language } = useI18n();
  const [c, setCase] = useState<CaseDetail | null>(null);
  const [thread, setThread] = useState<CaseComment[]>([]);
  const [partners, setPartners] = useState<string[] | null>(null);
  const [reload, setReload] = useState(0);
  const [broken, setBroken] = useState(false);
  const [team, setTeam] = useState<string>('delivery');
  const [clientTitle, setClientTitle] = useState('');
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  useEffect(() => {
    Promise.all([loadCase(props.caseId), loadCaseThread(props.caseId)]).then(
      ([d, m]) => {
        setCase(d ?? null);
        setThread(m ?? []);
        setBroken(false);
      },
      () => {
        setBroken(true);
      },
    );
  }, [props.caseId, reload]);
  useEffect(() => {
    loadInstallerPartners().then(
      (list) => {
        setPartners(list.map((p) => p.name));
      },
      () => {
        setPartners(null);
      },
    );
  }, []);
  /** D-107: whether the store is in warranty, for the team that decides who pays. */
  const warrantyText = useWarrantyText();
  const [warranty, setWarranty] = useState<Warranty | null>(null);
  const siteId = c?.siteId ?? null;
  useEffect(() => {
    let current = true;
    setWarranty(null);
    if (siteId)
      loadWarranty(siteId).then(
        (w) => {
          if (current) setWarranty(w ?? null);
        },
        () => undefined,
      );
    return () => {
      current = false;
    };
  }, [siteId]);
  const again = () => {
    setReload((n) => n + 1);
  };
  const run = async (write: () => Promise<Outcome>): Promise<boolean> => {
    setOutcome(null);
    const r = await write().catch(() => 'failed' as const);
    setOutcome(r);
    const saved = r === 'ok' || r === 'internal';
    if (saved) again();
    return saved;
  };
  if (broken) return <LoadFailed onRetry={again} />;
  if (!c) return null;
  const shared = c.visibility === 'client';
  const site = props.sites.find((s) => s.id === c.siteId);
  const day = (d: string | null) => (d ? dayLabel(d, language) : '—');
  const send = (body: string, audience: Audience) =>
    run(() => (audience === 'client' ? addShownComment : addCaseComment)(c.id, { team, body }));
  const fact = (label: string, value: string) => (
    <li>
      <span className="ocs-muted">{label}</span>
      <span>{value}</span>
    </li>
  );
  return (
    <SidePanel
      title={c.title}
      onClose={props.onClose}
      meta={
        <>
          <strong>{c.number}</strong>
          <StatusChip tone={c.priority === 'P0' ? 'escalated' : 'wait'}>{c.priority}</StatusChip>
          <StatusChip tone={c.status === 'closed' || c.status === 'resolved' ? 'ok' : 'progress'}>
            {t(`cases.status.${c.status}` as MessageKey)}
          </StatusChip>
          {site ? (
            <Link to="/sites/$siteId/$tab" params={{ siteId: site.id, tab: 'open' }}>
              {site.name}
            </Link>
          ) : null}
        </>
      }
      footer={
        <AudienceComposer
          client={props.clientCode}
          // Without the list of partner names their names cannot be caught: then internal only (rule 5).
          canShow={shared && partners !== null}
          blockedWords={partners ?? []}
          onSend={send}
          extra={
            <SelectField
              id="case-team"
              label={t('cases.asTeam')}
              value={team}
              options={TEAMS.map((x) => ({ value: x, label: t(`cases.team.${x}`) }))}
              onChange={(e) => {
                setTeam(e.currentTarget.value);
              }}
            />
          }
        />
      }
    >
      <ul className="ocs-facts ui-table">
        {fact(t('cases.open.ownerId'), props.staff.find((s) => s.id === c.ownerId)?.name ?? '—')}
        {fact(t('cases.internalEta'), day(c.eta))}
        {fact(t('cases.clientDate'), day(c.committedClientDate))}
        {c.devices.length > 0 ? fact(t('site.tile.devices'), c.devices.join(', ')) : null}
        {warranty ? fact(t('warranty.title'), warrantyText(warranty)) : null}
        {shared ? fact(t('cases.clientSees'), c.clientTitle ?? '') : null}
      </ul>
      <CaseStatusForm
        key={`${c.id}/${c.status}`}
        caseId={c.id}
        status={c.status}
        next={c.nextStatuses}
        onSaved={() => {
          again();
          props.onChanged();
        }}
      />
      <CaseWorkItems
        key={c.id}
        c={c}
        sites={props.sites}
        staff={props.staff}
        onSaved={() => {
          again();
          props.onChanged();
        }}
      />
      {shared ? (
        <p>
          <a href={withBase(`/api/cases/${c.id}/draft.eml`)} download>
            {t('cases.draft')}
          </a>{' '}
          <span className="ocs-muted">{t('cases.draftHint')}</span>
        </p>
      ) : (
        <details className="ocs-more">
          <summary>{t('cases.openToClient')}</summary>
          <Form
            onSubmit={async () => {
              if (await run(() => openCaseToClient(c.id, clientTitle.trim()))) {
                setClientTitle('');
                props.onChanged();
              }
            }}
          >
            <TextField
              id="case-client-title"
              label={t('cases.clientTitle')}
              value={clientTitle}
              onChange={(e) => {
                setClientTitle(e.currentTarget.value);
              }}
            />
            <Button type="submit">{t('cases.openToClient')}</Button>
          </Form>
        </details>
      )}
      <CaseLetters key={`mail-${c.id}`} caseId={c.id} />
      {thread.length === 0 ? <p className="ocs-muted">{t('cases.noComments')}</p> : null}
      <Thread
        label={t('cases.thread')}
        messages={thread.map((m) => ({
          id: m.id,
          who: m.team ? t(`cases.team.${m.team}` as MessageKey) : props.clientCode,
          at: `${dayLabel(m.at.slice(0, 10), language)} ${m.at.slice(11, 16)}`,
          body: m.body,
          audience: m.audience,
          action:
            m.audience === 'internal' && shared ? (
              <Button size="sm" onClick={() => void run(() => publishCaseComment(m.id))}>
                {t('cases.publish')}
              </Button>
            ) : null,
        }))}
      />
      {outcome ? (
        <FormMessage tone={outcome === 'ok' ? 'ok' : 'error'}>{t(`cases.outcome.${outcome}`)}</FormMessage>
      ) : null}
    </SidePanel>
  );
}
