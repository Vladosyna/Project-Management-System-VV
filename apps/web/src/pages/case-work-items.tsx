// E6 AC2, AC6: the tasks of a case. A team gets one task with one owner and an ETA; R&D only when the case says enough
// (case-rules "Triage"), so what is missing is asked for here first. The server decides what may move where.
import { useState } from 'react';
import { Button, Form, FormMessage, SelectField, StatusChip, TextArea, TextField, useI18n } from '@ocs/ui';
import type { MessageKey } from '@ocs/i18n';
import {
  installerWrite,
  type CaseDetail,
  type SiteSummary,
  type StaffMember,
  type WorkItem,
} from '../api.ts';
import { dayLabel } from '../dates.ts';

const TEAMS = ['ALG', 'PLT', 'FW', 'TST', 'DEL'] as const;
type Outcome = 'forbidden' | 'invalid' | 'rule' | 'conflict' | 'failed';
type Save = (path: string, body: Record<string, unknown>) => Promise<boolean>;
const id = encodeURIComponent;

function ItemRow(props: { item: WorkItem; owner: string; save: Save }) {
  const { t, language } = useI18n();
  const w = props.item;
  const [to, setTo] = useState(w.nextStatuses[0] ?? '');
  const [reason, setReason] = useState('');
  const [eta, setEta] = useState(w.eta ?? '');
  const [why, setWhy] = useState('');
  return (
    <li>
      <strong>{w.number}</strong> {w.title}{' '}
      <StatusChip tone={w.status === 'done' ? 'ok' : w.status === 'rejected' ? 'breach' : 'progress'}>
        {t(`caseItems.status.${w.status}` as MessageKey)}
      </StatusChip>
      <div className="ocs-muted">
        {t('caseItems.line', {
          team: t(`caseItems.team.${w.team}`),
          owner: props.owner,
          eta: w.eta ? dayLabel(w.eta, language) : '—',
        })}
        {w.blocking ? '' : ` · ${t('caseItems.notBlocking')}`}
        {w.rejectReason ? ` · ${w.rejectReason}` : ''}
      </div>
      {w.nextStatuses.length > 0 ? (
        <details className="ocs-more">
          <summary>{t('caseItems.change', { number: w.number })}</summary>
          <Form
            onSubmit={async () => {
              const body = { status: to, ...(reason.trim() ? { reason } : {}) };
              await props.save(`work-items/${id(w.id)}/status`, body);
            }}
          >
            <SelectField
              id={`item-status-${w.id}`}
              label={t('caseItems.moveTo')}
              value={to}
              options={w.nextStatuses.map((s) => ({
                value: s,
                label: t(`caseItems.status.${s}` as MessageKey),
              }))}
              onChange={(e) => {
                setTo(e.currentTarget.value);
              }}
            />
            {to === 'rejected' ? (
              <TextField
                id={`item-reject-${w.id}`}
                label={t('caseItems.rejectReason')}
                value={reason}
                onChange={(e) => {
                  setReason(e.currentTarget.value);
                }}
              />
            ) : null}
            <Button type="submit" variant="secondary">
              {t('caseItems.saveStatus')}
            </Button>
          </Form>
          <Form
            onSubmit={async () => {
              await props.save(`work-items/${id(w.id)}/eta`, { eta, reason: why });
            }}
          >
            <TextField
              id={`item-eta-${w.id}`}
              type="date"
              label={t('caseItems.newEta')}
              value={eta}
              onChange={(e) => {
                setEta(e.currentTarget.value);
              }}
            />
            <TextField
              id={`item-eta-why-${w.id}`}
              label={t('caseItems.etaReason')}
              value={why}
              onChange={(e) => {
                setWhy(e.currentTarget.value);
              }}
            />
            <Button
              type="submit"
              variant="secondary"
              disabled={!eta || eta === w.eta || why.trim().length < 3}
            >
              {t('caseItems.saveEta')}
            </Button>
          </Form>
        </details>
      ) : null}
    </li>
  );
}

const NO_FACTS = { siteId: '', devices: '', firmwareVersion: '', algorithmVersion: '', from: '', to: '' };

function FactsForm(props: { c: CaseDetail; sites: readonly SiteSummary[]; save: Save }) {
  const { t } = useI18n();
  const [f, setF] = useState({ ...NO_FACTS, evidence: '' });
  const field = (key: keyof typeof f, type?: string) => (
    <TextField
      id={`facts-${key}`}
      type={type}
      label={t(`caseItems.facts.${key}`)}
      value={f[key]}
      onChange={(e) => {
        setF({ ...f, [key]: e.currentTarget.value });
      }}
    />
  );
  const save = async () => {
    await props.save(`cases/${id(props.c.id)}/facts`, {
      devices: f.devices.split(/[\s,;]+/).filter(Boolean),
      ...(f.siteId ? { siteId: f.siteId } : {}),
      ...(f.firmwareVersion.trim() ? { firmwareVersion: f.firmwareVersion } : {}),
      ...(f.algorithmVersion.trim() ? { algorithmVersion: f.algorithmVersion } : {}),
      ...(f.from ? { windowFrom: new Date(f.from).toISOString() } : {}),
      ...(f.to ? { windowTo: new Date(f.to).toISOString() } : {}),
      ...(f.evidence.trim() ? { evidence: f.evidence } : {}),
    });
  };
  return (
    <details className="ocs-more">
      <summary>{t('caseItems.facts')}</summary>
      <Form onSubmit={save}>
        {props.c.siteId === null ? (
          <SelectField
            id="facts-siteId"
            label={t('caseItems.facts.siteId')}
            value={f.siteId}
            options={[
              { value: '', label: '—' },
              ...props.sites
                .filter((s) => s.clientId === props.c.clientId)
                .map((s) => ({ value: s.id, label: `${s.projectId} · ${s.name}` })),
            ]}
            onChange={(e) => {
              setF({ ...f, siteId: e.currentTarget.value });
            }}
          />
        ) : null}
        {field('devices')}
        {field('firmwareVersion')}
        {field('algorithmVersion')}
        {field('from', 'datetime-local')}
        {field('to', 'datetime-local')}
        <TextArea
          id="facts-evidence"
          label={t('caseItems.facts.evidence')}
          value={f.evidence}
          onChange={(e) => {
            setF({ ...f, evidence: e.currentTarget.value });
          }}
        />
        <Button type="submit" variant="secondary">
          {t('caseItems.facts.save')}
        </Button>
      </Form>
    </details>
  );
}

export function CaseWorkItems(props: {
  c: CaseDetail;
  sites: readonly SiteSummary[];
  staff: readonly StaffMember[];
  onSaved: () => void;
}) {
  const { t } = useI18n();
  const { c } = props;
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [n, setN] = useState({ team: 'PLT', title: '', ownerId: '', eta: '', blocking: true });
  const save: Save = async (path, body) => {
    const r = await installerWrite(path, body).catch(() => 'failed' as const);
    setOutcome(r === 'ok' ? null : r);
    if (r === 'ok') props.onSaved();
    return r === 'ok';
  };
  const missing = n.team === 'DEL' ? [] : c.missingFacts;
  return (
    <section aria-labelledby="case-items-title">
      <h3 id="case-items-title">{t('caseItems.title')}</h3>
      {c.workItems.length === 0 ? <p className="ocs-muted">{t('caseItems.none')}</p> : null}
      <ul>
        {c.workItems.map((w) => (
          <ItemRow
            key={`${w.id}/${w.status}/${w.eta ?? ''}`}
            item={w}
            owner={props.staff.find((s) => s.id === w.ownerId)?.name ?? '—'}
            save={save}
          />
        ))}
      </ul>
      {c.status === 'closed' ? null : (
        <>
          <FactsForm key={c.missingFacts.join()} c={c} sites={props.sites} save={save} />
          <details className="ocs-more">
            <summary>{t('caseItems.add')}</summary>
            <Form
              onSubmit={async () => {
                const ok = await save(`cases/${id(c.id)}/work-items`, {
                  team: n.team,
                  title: n.title,
                  blocking: n.blocking,
                  ...(n.ownerId ? { ownerId: n.ownerId } : {}),
                  ...(n.eta ? { eta: n.eta } : {}),
                });
                if (ok) setN({ ...n, title: '', eta: '' });
              }}
            >
              <SelectField
                id="item-team"
                label={t('caseItems.team')}
                value={n.team}
                options={TEAMS.map((x) => ({ value: x, label: t(`caseItems.team.${x}`) }))}
                onChange={(e) => {
                  setN({ ...n, team: e.currentTarget.value });
                }}
              />
              <TextField
                id="item-title"
                label={t('caseItems.what')}
                value={n.title}
                onChange={(e) => {
                  setN({ ...n, title: e.currentTarget.value });
                }}
              />
              <SelectField
                id="item-owner"
                label={t('caseItems.owner')}
                value={n.ownerId}
                options={[
                  { value: '', label: '—' },
                  ...props.staff.map((s) => ({ value: s.id, label: s.name })),
                ]}
                onChange={(e) => {
                  setN({ ...n, ownerId: e.currentTarget.value });
                }}
              />
              <TextField
                id="item-eta"
                type="date"
                label={t('caseItems.eta')}
                value={n.eta}
                onChange={(e) => {
                  setN({ ...n, eta: e.currentTarget.value });
                }}
              />
              <label>
                <input
                  type="checkbox"
                  checked={n.blocking}
                  onChange={(e) => {
                    setN({ ...n, blocking: e.currentTarget.checked });
                  }}
                />{' '}
                {t('caseItems.blocking')}
              </label>
              {missing.length > 0 ? (
                <p>
                  {t('caseItems.missing', {
                    facts: missing.map((m) => t(`caseItems.missing.${m}` as MessageKey)).join(', '),
                  })}
                </p>
              ) : null}
              <Button type="submit" disabled={missing.length > 0 || n.title.trim() === ''}>
                {t('caseItems.save')}
              </Button>
            </Form>
          </details>
        </>
      )}
      {outcome ? <FormMessage tone="error">{t(`caseItems.outcome.${outcome}`)}</FormMessage> : null}
    </section>
  );
}
