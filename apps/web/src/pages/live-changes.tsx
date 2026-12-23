// /live-changes — the change calendar (R22, Change-management SOP Part 1): changes to devices live at our stores, planned
// together or one by one. The client is told by a person outside OCS; here the notice is recorded, and without it a change
// cannot be recorded as made. The outcome needs a check or a log.
import { useEffect, useState } from 'react';
import { Link } from '@tanstack/react-router';
import {
  Button,
  Card,
  CheckboxGroup,
  Form,
  FormMessage,
  LoadFailed,
  PageHeader,
  SelectField,
  StatusChip,
  TextField,
  useI18n,
} from '@ocs/ui';
import {
  installerWrite,
  loadLiveChanges,
  loadPortfolio,
  loadStaff,
  type LiveChange,
  type SiteSummary,
  type StaffMember,
} from '../api.ts';
import { Day } from '../day.tsx';
import { loadPart } from '../load-part.ts';
import { WithPanel } from '../with-panel.tsx';
import { CASE_TABS, SectionTabs } from '../section-tabs.tsx';
import { dayLabel } from '../dates.ts';

const KINDS = ['firmware', 'configuration', 'remote_command', 'physical'] as const;
const NOTICES = ['notice', 'approval', 'contract'] as const;
const OUTCOMES = ['succeeded', 'failed', 'rolled_back'] as const;
const TONE = { notice: 'breach', make: 'wait', confirm: 'risk', none: 'ok' } as const;
const EMPTY = {
  kind: 'firmware',
  description: '',
  plannedOn: '',
  ownerId: '',
  signOffRef: '',
  rollbackPlan: '',
};
type Outcome = Awaited<ReturnType<typeof installerWrite>> | 'failed';
type Run = (step: string, input: Record<string, unknown>) => Promise<boolean>;

/** The step that comes next for the stores of one change: notice, made, outcome. */
function NextStep(props: { id: string; next: 'notice' | 'make' | 'confirm'; ids: string[]; run: Run }) {
  const { t } = useI18n();
  const { next, ids: changeIds, run } = props;
  const [choice, setChoice] = useState('');
  const [date, setDate] = useState('');
  const [ref, setRef] = useState('');
  const options =
    next === 'notice'
      ? NOTICES.map((n) => ({ value: n, label: t(`liveChanges.notice.${n}`) }))
      : OUTCOMES.map((o) => ({ value: o, label: t(`liveChanges.confirm.${o}`) }));
  const written = ref.trim().length >= 3;
  const ready = (next === 'make' || (choice && written)) && (next === 'confirm' || date);
  const save = async () => {
    if (next === 'notice') await run('notice', { changeIds, kind: choice, on: date, ref });
    if (next === 'make') await run('made', { changeIds, executedOn: date });
    if (next === 'confirm') await run('outcome', { changeIds, outcome: choice, ref });
  };
  return (
    <Form onSubmit={save}>
      {next === 'make' ? null : (
        <SelectField
          id={`${props.id}-choice`}
          label={t(`liveChanges.${next}.choice`)}
          value={choice}
          options={[{ value: '', label: '—' }, ...options]}
          onChange={(e) => {
            setChoice(e.currentTarget.value);
          }}
        />
      )}
      {next === 'confirm' ? null : (
        <TextField
          id={`${props.id}-date`}
          type="date"
          label={t(`liveChanges.${next}.date`)}
          value={date}
          onChange={(e) => {
            setDate(e.currentTarget.value);
          }}
        />
      )}
      <TextField
        id={`${props.id}-ref`}
        label={t(`liveChanges.${next}.ref`)}
        value={ref}
        onChange={(e) => {
          setRef(e.currentTarget.value);
        }}
      />
      <div>
        <Button type="submit" disabled={!ready}>
          {t(`liveChanges.${next}.save`)}
        </Button>{' '}
        {next === 'confirm' ? null : (
          <Button
            variant="quiet"
            disabled={!written}
            onClick={() => void run('withdraw', { changeIds, reason: ref })}
          >
            {t('liveChanges.withdraw')}
          </Button>
        )}
      </div>
    </Form>
  );
}

export function LiveChangesPage() {
  const { t, language } = useI18n();
  const [rows, setRows] = useState<LiveChange[] | 'failed' | 'forbidden' | null>(null);
  const [sites, setSites] = useState<readonly SiteSummary[]>([]);
  const [staff, setStaff] = useState<readonly StaffMember[]>([]);
  const [form, setForm] = useState(EMPTY);
  const [filter, setFilter] = useState('');
  const [siteIds, setSiteIds] = useState<string[]>([]);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [open, setOpen] = useState(false);
  const [version, setVersion] = useState(0);
  const reload = () => {
    setVersion((n) => n + 1);
  };
  useEffect(() => {
    loadLiveChanges().then(setRows, () => {
      setRows('failed');
    });
  }, [version]);
  useEffect(() => {
    void loadPart(loadPortfolio(), undefined).then((r) => {
      setSites(r.value?.sites ?? []);
    });
    void loadPart(loadStaff(), undefined).then((r) => {
      setStaff(r.value ?? []);
    });
  }, []);
  const run: Run = async (step, input) => {
    const r = await installerWrite(`live-changes/${step}`, input).catch(() => 'failed' as const);
    setOutcome(r);
    if (r === 'ok') reload();
    return r === 'ok';
  };
  const plan = async () => {
    if (!(await run('plan', { ...form, siteIds }))) return;
    setForm(EMPTY);
    setSiteIds([]);
    setOpen(false);
  };
  const set = (key: keyof typeof EMPTY) => (e: { currentTarget: { value: string } }) => {
    setForm({ ...form, [key]: e.currentTarget.value });
  };
  const field = (key: 'description' | 'plannedOn' | 'signOffRef' | 'rollbackPlan', type = 'text') => (
    <TextField
      id={`lc-${key}`}
      type={type}
      label={t(`liveChanges.${key}`)}
      value={form[key]}
      onChange={set(key)}
    />
  );
  const wanted = filter.trim().toLowerCase();
  const shown = sites.filter(
    (s) => siteIds.includes(s.id) || (wanted && `${s.projectId} ${s.name}`.toLowerCase().includes(wanted)),
  );
  const list = Array.isArray(rows) ? rows : [];
  /** Stores changed together and at the same step are handled together. */
  const parts = [...new Set(list.map((r) => `${r.groupId}:${r.next}`))].map((key) => ({
    key,
    stores: list.filter((r) => `${r.groupId}:${r.next}` === key),
  }));
  return (
    <>
      <PageHeader
        eyebrow={t('nav.cases')}
        title={t('liveChanges.title')}
        actions={
          Array.isArray(rows) ? (
            <Button
              variant="primary"
              onClick={() => {
                setOpen(true);
              }}
            >
              {t('liveChanges.plan')}
            </Button>
          ) : null
        }
      />
      <SectionTabs tabs={CASE_TABS} section="cases" />
      <p>{t('liveChanges.intro')}</p>
      {outcome ? (
        <FormMessage tone={outcome === 'ok' ? 'ok' : 'error'}>
          {t(`liveChanges.outcome.${outcome}`)}
        </FormMessage>
      ) : null}
      {rows === null ? <p>{t('common.loading')}</p> : null}
      {rows === 'failed' ? <LoadFailed onRetry={reload} /> : null}
      {rows === 'forbidden' ? <p>{t('liveChanges.noAccess')}</p> : null}
      <WithPanel
        open={open}
        title={t('liveChanges.plan')}
        onClose={() => {
          setOpen(false);
        }}
        panel={
          <Form onSubmit={plan}>
            <SelectField
              id="lc-kind"
              label={t('liveChanges.kind')}
              value={form.kind}
              options={KINDS.map((k) => ({ value: k, label: t(`liveChanges.kind.${k}`) }))}
              onChange={set('kind')}
            />
            {field('description')}
            <TextField
              id="lc-filter"
              label={t('liveChanges.filter')}
              value={filter}
              onChange={(e) => {
                setFilter(e.currentTarget.value);
              }}
            />
            {shown.length > 0 ? (
              <CheckboxGroup
                legend={t('liveChanges.stores')}
                options={shown.map((s) => ({ id: s.id, label: `${s.projectId} · ${s.name}` }))}
                value={siteIds}
                onChange={setSiteIds}
              />
            ) : null}
            {field('plannedOn', 'date')}
            <SelectField
              id="lc-owner"
              label={t('liveChanges.owner')}
              value={form.ownerId}
              options={[{ value: '', label: '—' }, ...staff.map((s) => ({ value: s.id, label: s.name }))]}
              onChange={set('ownerId')}
            />
            {field('signOffRef')}
            {field('rollbackPlan')}
            <Button
              type="submit"
              disabled={siteIds.length === 0 || Object.values(form).some((v) => v.trim() === '')}
            >
              {t('liveChanges.savePlan')}
            </Button>
          </Form>
        }
      >
        {Array.isArray(rows) && rows.length === 0 ? <p>{t('liveChanges.none')}</p> : null}
        {parts.map(({ key, stores }) => {
          const c = stores[0];
          if (!c) return null;
          const title = `${dayLabel(c.plannedOn, language)} · ${t(`liveChanges.kind.${c.kind}`)}: ${c.description}`;
          return (
            <Card key={key} title={title} titleId={`lc-${key}`}>
              <p>
                <StatusChip tone={c.outcome && c.outcome !== 'succeeded' ? 'breach' : TONE[c.next]}>
                  {c.outcome ? t(`liveChanges.confirm.${c.outcome}`) : t(`liveChanges.next.${c.next}`)}
                </StatusChip>{' '}
                {stores.map((s, n) => (
                  <span key={s.id}>
                    {n > 0 ? ', ' : ''}
                    <Link to="/sites/$siteId" params={{ siteId: s.siteId }}>
                      {s.projectId}
                    </Link>
                  </span>
                ))}
              </p>
              <p>
                {t('liveChanges.before', {
                  owner: c.owner ?? '—',
                  signOff: c.signOffRef,
                  rollback: c.rollbackPlan,
                })}
              </p>
              {c.noticeKind ? (
                <p>
                  {t(`liveChanges.notice.${c.noticeKind}`)}: <Day on={c.noticeOn} />, {c.noticeRef}
                </p>
              ) : null}
              {c.executedOn ? (
                <p>
                  {t('liveChanges.madeOn', { date: dayLabel(c.executedOn, language) })} {c.outcomeRef}
                </p>
              ) : null}
              {c.next === 'none' ? null : (
                <NextStep id={`lc-${key}`} next={c.next} ids={stores.map((s) => s.id)} run={run} />
              )}
            </Card>
          );
        })}
      </WithPanel>
    </>
  );
}
