// "My desk" on Home (E5, E6, E8): what the signed-in person owns, at a glance — their open actions (overdue first,
// then the next 7 days; alerts marked), their projects that need attention (no installation date, readiness at risk,
// the next gate) and their open cases. Read-only; each line links to where the work is done. Staff only: a client
// user sees nothing here. Every string is an i18n key.
import { Link } from '@tanstack/react-router';
import { useEffect, useState } from 'react';
import { Card, useI18n } from '@ocs/ui';
import {
  loadActions,
  loadCases,
  loadPortfolio,
  loadProgrammeTracker,
  type CaseRow,
  type OpenAction,
  type ProgrammeTrackerRow,
} from '../api.ts';

const WEEK = 7;
const plus = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);
const installed = (r: ProgrammeTrackerRow) => r.stage === 'installed' || r.stage === 'accepted';

interface Desk {
  actions: OpenAction[];
  projects: ProgrammeTrackerRow[];
  cases: CaseRow[];
}

export function MyDesk(props: { userId: string }) {
  const { t } = useI18n();
  const [desk, setDesk] = useState<Desk | null>(null);
  useEffect(() => {
    void Promise.all([
      loadActions(true).catch(() => []),
      loadPortfolio().catch(() => ({ clients: [], sites: [] })),
      loadProgrammeTracker().catch(() => undefined),
      loadCases().catch(() => undefined),
    ]).then(([actions, portfolio, tracker, cases]) => {
      const mine = new Set(portfolio.sites.filter((s) => s.pmId === props.userId).map((s) => s.id));
      setDesk({
        actions,
        projects: (tracker ?? []).filter(
          (r) =>
            mine.has(r.siteId) && !installed(r) && (r.readinessAtRisk || r.plannedInstallationDate === null),
        ),
        cases: (cases ?? []).filter((c) => c.ownerId === props.userId && c.status !== 'closed'),
      });
    });
  }, [props.userId]);
  if (!desk) return <p>{t('common.loading')}</p>;

  const soon = plus(WEEK);
  const overdue = desk.actions.filter((a) => a.overdue);
  const upcoming = desk.actions.filter((a) => !a.overdue && a.due <= soon);
  const line = (a: OpenAction) => (
    <li key={a.id}>
      {a.source.kind === 'alert' ? <strong>{t('desk.alert')} </strong> : null}
      {a.projectId ? `${a.projectId} · ` : ''}
      {a.title} — {t('desk.due', { date: a.due })}
    </li>
  );
  return (
    <>
      <Card title={t('desk.actions')} titleId="desk-actions">
        <p>{t('desk.actionsSummary', { overdue: String(overdue.length), soon: String(upcoming.length) })}</p>
        {overdue.length === 0 && upcoming.length === 0 ? <p>{t('desk.nothing')}</p> : null}
        <ul aria-label={t('desk.actions')}>
          {overdue.map(line)}
          {upcoming.map(line)}
        </ul>
        <Link to="/actions">{t('desk.allActions')}</Link>
      </Card>
      <Card title={t('desk.projects')} titleId="desk-projects">
        {desk.projects.length === 0 ? <p>{t('desk.nothing')}</p> : null}
        <ul aria-label={t('desk.projects')}>
          {desk.projects.map((r) => (
            <li key={r.siteId}>
              <Link to="/sites/$siteId/$tab" params={{ siteId: r.siteId, tab: 'lifecycle' }}>
                {r.projectId}
              </Link>{' '}
              · {r.name} —{' '}
              {r.plannedInstallationDate === null
                ? t('desk.noDate')
                : t('desk.atRisk', { date: r.plannedInstallationDate })}
              {r.gates.find((g) => g.status === 'current')
                ? ` · ${t('desk.nextGate', { gate: r.gates.find((g) => g.status === 'current')?.name ?? '' })}`
                : ''}
            </li>
          ))}
        </ul>
      </Card>
      <Card title={t('desk.cases')} titleId="desk-cases">
        {desk.cases.length === 0 ? <p>{t('desk.nothing')}</p> : null}
        <ul aria-label={t('desk.cases')}>
          {desk.cases.map((c) => (
            <li key={c.id}>
              {c.number} · {c.priority} · {c.title}
            </li>
          ))}
        </ul>
        <Link to="/cases">{t('desk.allCases')}</Link>
      </Card>
    </>
  );
}
