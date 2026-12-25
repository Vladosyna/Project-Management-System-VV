// E5, E6, E8, D-58: staff see their work and proposals visible under the existing query permissions.
import { Link, useNavigate } from '@tanstack/react-router';
import { useEffect, useState } from 'react';
import { Card, Counters, FilterBar, FormMessage, LoadFailed, useI18n, WorkList } from '@ocs/ui';
import {
  completeActionOf,
  loadActions,
  loadAiProposals,
  loadCases,
  loadPortfolio,
  loadProgrammeTracker,
  loadQuestions,
  loadTickets,
  type CaseRow,
  type OpenAction,
  type ProgrammeTrackerRow,
  type SiteSummary,
} from '../api.ts';
import { dayLabel } from '../dates.ts';
import { loadPart } from '../load-part.ts';
import { newOnMine } from '../ticket-views.ts';
import { inMyStores, isMyStore, MY_STORES } from '../my-stores.ts';
import { nextSteps } from '../next-step.ts';
import { datePassed, inView } from '../project-views.ts';
import { waitingOnOthers, workList, type Waiting } from '../work-list.ts';
import { useWorkRows } from '../work-row.tsx';

const installed = (r: ProgrammeTrackerRow) => r.stage === 'installed' || r.stage === 'accepted';

interface Desk {
  actions: OpenAction[];
  projects: ProgrammeTrackerRow[];
  cases: CaseRow[];
  sites: SiteSummary[];
  /** Installations of the next 14 days, soonest first. */
  next: ProgrammeTrackerRow[];
  waiting: Waiting[];
  /** My open stores without a next step (D-69). */
  noStep: number;
  /** Tickets linked to my stores in the last seven days (D-65 (2)). */
  newTickets: number;
  proposals: number;
  /** I12: open questions I decide, and how many are past their day. */
  questions: { open: number; late: number };
  failed: boolean;
}

export function MyDesk(props: { userId: string }) {
  const { t, language } = useI18n();
  const navigate = useNavigate();
  const [only, setOnly] = useState<'late' | 'week' | null>(null);
  /** D-89: '' both, or only the stores where I am the main PM, or only those I was added to. */
  const [which, setWhich] = useState('');
  const [desk, setDesk] = useState<Desk | null>(null);
  const [decided, setDecided] = useState(0);
  const [refused, setRefused] = useState(false);
  useEffect(() => {
    void Promise.all([
      loadPart(loadActions(true), []),
      loadPart(loadPortfolio(), { clients: [], sites: [] }),
      loadPart(loadProgrammeTracker(), []),
      loadPart(loadCases(), []),
      loadPart(loadActions(false), []),
      loadPart(loadAiProposals(), null),
      loadPart(loadTickets(), null),
      loadPart(loadQuestions(), []),
    ]).then(([actions, portfolio, tracker, cases, team, proposals, tickets, questions]) => {
      const toDecide = questions.value.filter((q) => q.forMe && q.status === 'open');
      const facts = {
        today: new Date().toISOString().slice(0, 10),
        pmOf: undefined,
        hasPo: undefined,
        toCalibrate: undefined,
        camerasToCheck: undefined,
        hasStep: undefined,
      };
      const steps = nextSteps(team.value);
      const mine = new Set(portfolio.value.sites.filter((s) => isMyStore(s, props.userId)).map((s) => s.id));
      /** A case is mine, or the main PM's in a store where I am a PM beside (D-89). */
      const isMyCase = (c: CaseRow) =>
        c.ownerId === props.userId ||
        portfolio.value.sites.some(
          (s) => s.id === c.siteId && s.pmId === c.ownerId && isMyStore(s, props.userId),
        );
      setDesk({
        sites: portfolio.value.sites,
        actions: actions.value,
        projects: tracker.value.filter(
          (r) =>
            r.status === 'open' &&
            mine.has(r.siteId) &&
            !installed(r) &&
            (r.readinessAtRisk || datePassed(r, facts.today) || r.plannedInstallationDate === null),
        ),
        cases: cases.value.filter((c) => isMyCase(c) && c.status !== 'closed'),
        next: tracker.value
          .filter((r) => inView(r, 'soon', facts))
          .sort((a, b) => (a.plannedInstallationDate ?? '').localeCompare(b.plannedInstallationDate ?? '')),
        noStep: tracker.value.filter(
          (r) => mine.has(r.siteId) && inView(r, 'noStep', { ...facts, hasStep: (id) => steps.has(id) }),
        ).length,
        newTickets: newOnMine(tickets.value?.tickets ?? [], portfolio.value.sites, props.userId, Date.now()),
        waiting: waitingOnOthers(team.value),
        proposals: proposals.value?.length ?? 0,
        questions: { open: toDecide.length, late: toDecide.filter((q) => q.overdue).length },
        failed: [actions, portfolio, tracker, cases, team, proposals, tickets, questions].some(
          (x) => x.failed,
        ),
      });
    });
  }, [props.userId, decided]);
  // A desk left open all day stays current: read again when the person comes back to the tab.
  useEffect(() => {
    const again = () => {
      setDecided((n) => n + 1);
    };
    window.addEventListener('focus', again);
    return () => {
      window.removeEventListener('focus', again);
    };
  }, []);
  const reload = () => {
    setDecided((n) => n + 1);
  };
  const done = async (id: string) => {
    setRefused(false);
    const r = await completeActionOf(id).catch(() => 'failed' as const);
    if (r === 'ok') reload();
    else setRefused(true);
  };
  const rows = useWorkRows((id) => void done(id), desk?.sites ?? []);
  if (!desk) return <p>{t('common.loading')}</p>;

  const today = new Date().toISOString().slice(0, 10);
  const beside = desk.sites.some((s) => inMyStores(s, 'beside', props.userId));
  // Work of no store is my own: it is not in the list of the stores I was added to.
  const chosen = (siteId: string | null) =>
    siteId === null
      ? which !== 'beside'
      : inMyStores(
          desk.sites.find((s) => s.id === siteId),
          which,
          props.userId,
        );
  const idOf = new Map(desk.sites.map((s) => [s.projectId, s.id]));
  const items = workList(today, {
    actions: desk.actions.filter((a) => chosen(a.projectId === null ? null : (idOf.get(a.projectId) ?? ''))),
    atRisk: desk.projects.filter((r) => (r.readinessAtRisk || datePassed(r, today)) && chosen(r.siteId)),
    cases: desk.cases.filter((c) => chosen(c.siteId)),
  });
  const noDate = desk.projects.filter((r) => r.plannedInstallationDate === null).length;
  const late = items.filter((x) => x.overdue);
  const week = items.filter((x) => x.group === 'week');
  const shown = only === 'late' ? late : only === 'week' ? week : items;
  const toggle = (key: 'late' | 'week') => () => {
    setOnly(only === key ? null : key);
  };
  return (
    <>
      {desk.failed ? <LoadFailed onRetry={reload} /> : null}
      {/* A figure that could not be read is not a zero. */}
      {desk.failed ? null : (
        <Counters
          label={t('today.figures')}
          items={[
            {
              key: 'late',
              count: late.length,
              text: t('status.breach'),
              bad: true,
              pressed: only === 'late',
              onClick: toggle('late'),
            },
            {
              key: 'week',
              count: week.length,
              text: t('today.dueWeek'),
              pressed: only === 'week',
              onClick: toggle('week'),
            },
            {
              key: 'proposals',
              count: desk.proposals,
              text: t('today.proposals'),
              onClick: () => void navigate({ to: '/proposals' }),
            },
            {
              key: 'soon',
              count: desk.next.length,
              text: t('projects.view.soon'),
              onClick: () => void navigate({ to: '/projects', search: { view: 'soon' } }),
            },
          ]}
        />
      )}
      {beside ? (
        <FilterBar
          value={{ stores: which }}
          onChange={(change) => {
            setWhich(change.stores ?? '');
          }}
          filters={[
            {
              key: 'stores',
              label: t('myStores'),
              options: MY_STORES.filter((v) => v !== 'mine').map((v) => ({
                value: v,
                label: t(`myStores.${v}`),
              })),
            },
          ]}
        />
      ) : null}
      <div className="ocs-split">
        <Card title={t('today.mine')} titleId="today-mine" aside={t('today.order')} flush>
          {refused ? <FormMessage tone="error">{t('task.outcome.forbidden')}</FormMessage> : null}
          {!desk.failed && shown.length === 0 ? <p className="ocs-empty">{t('desk.nothing')}</p> : null}
          <WorkList label={t('today.mine')} rows={rows(shown)} />
          {desk.questions.open > 0 ? (
            <p className="ocs-empty">
              <Link to="/proposals" search={{ tab: 'questions' }}>
                {t('today.questions', {
                  count: String(desk.questions.open),
                  late: String(desk.questions.late),
                })}
              </Link>
            </p>
          ) : null}
          {desk.newTickets > 0 ? (
            <p className="ocs-empty">
              <Link to="/tickets" search={{ view: 'mine' }}>
                {t('today.newTickets', { count: String(desk.newTickets) })}
              </Link>
            </p>
          ) : null}
          {!desk.failed && desk.noStep > 0 ? (
            <p className="ocs-empty">
              <Link to="/projects" search={{ pm: props.userId, view: 'noStep' }}>
                {t('today.noStep', { count: String(desk.noStep) })}
              </Link>
            </p>
          ) : null}
          {noDate > 0 ? (
            <p className="ocs-empty">
              <Link to="/projects" search={{ pm: props.userId, view: 'noDate' }}>
                {t('today.noDate', { count: String(noDate) })}
              </Link>
            </p>
          ) : null}
        </Card>
        <div className="ocs-stack">
          <Card title={t('today.next')} titleId="today-next">
            {!desk.failed && desk.next.length === 0 ? (
              <p className="ocs-muted">{t('today.next.none')}</p>
            ) : null}
            <ul className="ocs-facts ui-table">
              {desk.next.slice(0, 6).map((r) => (
                <li key={r.siteId}>
                  <Link to="/sites/$siteId/$tab" params={{ siteId: r.siteId, tab: 'overview' }}>
                    {r.name}
                  </Link>
                  <span className="ocs-muted">{dayLabel(r.plannedInstallationDate ?? '', language)}</span>
                </li>
              ))}
            </ul>
          </Card>
          <Card title={t('today.waiting')} titleId="today-waiting">
            {!desk.failed && desk.waiting.length === 0 ? (
              <p className="ocs-muted">{t('desk.nothing')}</p>
            ) : null}
            <ul className="ocs-facts ui-table">
              {desk.waiting.slice(0, 6).map((w) => (
                <li key={w.name}>
                  <span>{w.name}</span>
                  <span className="ocs-muted">
                    {t('today.waiting.line', { count: String(w.count), date: dayLabel(w.oldest, language) })}
                  </span>
                </li>
              ))}
            </ul>
          </Card>
        </div>
      </div>
    </>
  );
}
