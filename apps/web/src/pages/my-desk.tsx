// E5, E6, E8, D-58: staff see their work and proposals visible under the existing query permissions.
import { Link } from '@tanstack/react-router';
import { useEffect, useState } from 'react';
import { Card, LoadFailed, useI18n } from '@ocs/ui';
import {
  loadActions,
  loadCases,
  loadPortfolio,
  loadProgrammeTracker,
  type CaseRow,
  type OpenAction,
  type ProgrammeTrackerRow,
} from '../api.ts';
import { loadPart } from '../load-part.ts';
import { AiProposalList } from './site-ai-proposals.tsx';

const WEEK = 7;
const plus = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);
const installed = (r: ProgrammeTrackerRow) => r.stage === 'installed' || r.stage === 'accepted';

interface Desk {
  actions: OpenAction[];
  projects: ProgrammeTrackerRow[];
  cases: CaseRow[];
  failed: boolean;
}

export function MyDesk(props: { userId: string }) {
  const { t } = useI18n();
  const [desk, setDesk] = useState<Desk | null>(null);
  const [decided, setDecided] = useState(0);
  useEffect(() => {
    void Promise.all([
      loadPart(loadActions(true), []),
      loadPart(loadPortfolio(), { clients: [], sites: [] }),
      loadPart(loadProgrammeTracker(), []),
      loadPart(loadCases(), []),
    ]).then(([actions, portfolio, tracker, cases]) => {
      const mine = new Set(portfolio.value.sites.filter((s) => s.pmId === props.userId).map((s) => s.id));
      setDesk({
        actions: actions.value,
        projects: tracker.value.filter(
          (r) =>
            mine.has(r.siteId) && !installed(r) && (r.readinessAtRisk || r.plannedInstallationDate === null),
        ),
        cases: cases.value.filter((c) => c.ownerId === props.userId && c.status !== 'closed'),
        failed: [actions, portfolio, tracker, cases].some((x) => x.failed),
      });
    });
  }, [props.userId, decided]);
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
      {desk.failed ? (
        <LoadFailed
          onRetry={() => {
            setDecided((n) => n + 1);
          }}
        />
      ) : null}
      <Card title={t('desk.actions')} titleId="desk-actions">
        {desk.failed ? null : (
          <p>
            {t('desk.actionsSummary', { overdue: String(overdue.length), soon: String(upcoming.length) })}
          </p>
        )}
        {!desk.failed && overdue.length === 0 && upcoming.length === 0 ? <p>{t('desk.nothing')}</p> : null}
        <ul aria-label={t('desk.actions')}>
          {overdue.map(line)}
          {upcoming.map(line)}
        </ul>
        <Link to="/actions">{t('desk.allActions')}</Link>
      </Card>
      <AiProposalList
        max={5}
        onDecided={() => {
          setDecided((n) => n + 1);
        }}
      />
      <Card title={t('desk.projects')} titleId="desk-projects">
        {!desk.failed && desk.projects.length === 0 ? <p>{t('desk.nothing')}</p> : null}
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
        {!desk.failed && desk.cases.length === 0 ? <p>{t('desk.nothing')}</p> : null}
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
