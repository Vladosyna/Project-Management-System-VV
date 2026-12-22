// E5, E6, E8, D-58: staff see their work and proposals visible under the existing query permissions.
import { Link } from '@tanstack/react-router';
import { useEffect, useState } from 'react';
import { Button, Card, FormMessage, LoadFailed, StatusChip, useI18n } from '@ocs/ui';
import {
  completeActionOf,
  loadActions,
  loadCases,
  loadPortfolio,
  loadProgrammeTracker,
  type CaseRow,
  type OpenAction,
  type ProgrammeTrackerRow,
} from '../api.ts';
import { loadPart } from '../load-part.ts';
import { GROUPS, workList, type WorkItem } from '../work-list.ts';
import { AiProposalList } from './site-ai-proposals.tsx';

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
  const [refused, setRefused] = useState(false);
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
  if (!desk) return <p>{t('common.loading')}</p>;

  const items = workList(new Date().toISOString().slice(0, 10), {
    actions: desk.actions,
    atRisk: desk.projects.filter((r) => r.readinessAtRisk),
    cases: desk.cases,
  });
  const noDate = desk.projects.filter((r) => r.plannedInstallationDate === null).length;
  const reload = () => {
    setDecided((n) => n + 1);
  };
  const done = async (id: string) => {
    setRefused(false);
    const r = await completeActionOf(id).catch(() => 'failed' as const);
    if (r === 'ok') reload();
    else setRefused(true);
  };
  return (
    <>
      {desk.failed ? <LoadFailed onRetry={reload} /> : null}
      <Card title={t('today.mine')} titleId="today-mine">
        {refused ? <FormMessage tone="error">{t('task.outcome.forbidden')}</FormMessage> : null}
        {!desk.failed && items.length === 0 && noDate === 0 ? <p>{t('desk.nothing')}</p> : null}
        {GROUPS.map((g) => {
          const rows = items.filter((x) => x.group === g);
          if (rows.length === 0) return null;
          const heading = `${t(`today.group.${g}`)} · ${String(rows.length)}`;
          return (
            <section key={g}>
              <h3>{heading}</h3>
              <ul className="ocs-board__list" aria-label={heading}>
                {rows.map((x) => (
                  <WorkLine key={x.key} item={x} onDone={(id) => void done(id)} />
                ))}
              </ul>
            </section>
          );
        })}
        {noDate > 0 ? (
          <p>
            <Link to="/projects" search={{ pm: props.userId, view: 'noDate' }}>
              {t('today.noDate', { count: String(noDate) })}
            </Link>
          </p>
        ) : null}
      </Card>
      <AiProposalList max={5} onDecided={reload} />
    </>
  );
}

function WorkLine(props: { item: WorkItem; onDone: (id: string) => void }) {
  const { t } = useI18n();
  const x = props.item;
  return (
    <li className="ocs-board__card">
      <div className="ocs-board__meta">
        {t(`today.kind.${x.kind}`)}
        {x.kind === 'store' ? (
          <>
            {' · '}
            <Link to="/sites/$siteId/$tab" params={{ siteId: x.id, tab: 'lifecycle' }}>
              {x.projectId}
            </Link>
          </>
        ) : x.projectId ? (
          ` · ${x.projectId}`
        ) : null}{' '}
        {x.overdue ? <StatusChip tone="breach" /> : null}
      </div>
      <div className="ocs-board__title">
        {x.kind === 'case' ? (
          <Link to="/cases" search={{ case: x.id }}>
            {x.title}
          </Link>
        ) : (
          x.title
        )}
      </div>
      {x.date ? (
        <div className="ocs-board__meta">
          {t(x.kind === 'store' ? 'desk.atRisk' : 'desk.due', { date: x.date })}
        </div>
      ) : null}
      {x.kind === 'action' || x.kind === 'alert' ? (
        <Button
          aria-label={`${t('task.done')}: ${x.title}`}
          onClick={() => {
            props.onDone(x.id);
          }}
        >
          {t('task.done')}
        </Button>
      ) : null}
    </li>
  );
}
