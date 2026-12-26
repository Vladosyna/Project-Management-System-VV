// /weekly-report — E11 AC1 (D-44 (5)): the Friday report per client — what changed in one week (Monday to Sunday) in
// the client's projects (steps recorded, planned installation dates set or moved) and, for roles that see commercial
// data, its commercial records (added, confirmed, archived), and the client's open cases. An internal case stays on screen:
// on paper the report may reach the client. Every string is an i18n key.
import { Link } from '@tanstack/react-router';
import { useEffect, useState } from 'react';
import {
  Button,
  Card,
  DataTable,
  LoadFailed,
  PageHeader,
  SelectField,
  ShareBar,
  StatusChip,
  useI18n,
} from '@ocs/ui';
import type { MessageKey } from '@ocs/i18n';
import {
  loadCases,
  loadPortfolio,
  loadProgrammeTracker,
  loadQuestions,
  loadWeeklyCommercial,
  loadWeeklyProjects,
  type CaseRow,
  type ClientSummary,
  type DecisionQuestion,
  type ProgrammeTrackerRow,
  type WeeklyCommercialChange,
  type WeeklyProject,
} from '../api.ts';
import { Day } from '../day.tsx';
import { loadPart } from '../load-part.ts';
import { stepText } from '../feed-text.ts';
import { useReportClient } from '../report-client.ts';
import { REPORT_TABS, SectionTabs } from '../section-tabs.tsx';
import { storeCounts } from '../project-views.ts';
import { weekRows, type WeekRow } from '../weekly-groups.ts';
import { dayLabel } from '../dates.ts';

type Status = 'received' | 'pending' | 'approved' | 'rejected' | 'issued' | 'paid';
type Kind = 'client_quote' | 'client_po' | 'dpia' | 'client_invoice' | 'price_list';
type Part = 'hardware' | 'installation';
interface Week {
  projects: WeeklyProject[] | undefined;
  /** Every store of the client, for how far they are today. */
  stores: ProgrammeTrackerRow[] | undefined;
  commercial: WeeklyCommercialChange[] | undefined;
  /** Open cases of the client; undefined when the role may not see cases. */
  cases: CaseRow[] | undefined;
  /** I12: open questions about the client, late ones first (the list comes by due date). */
  questions: readonly DecisionQuestion[];
}

const iso = (d: Date) =>
  `${String(d.getFullYear())}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
/** This week's Monday and the 7 before it, newest first (the viewer's calendar). */
export function recentWeeks(today = new Date()): { start: string; end: string }[] {
  const monday = new Date(
    today.getFullYear(),
    today.getMonth(),
    today.getDate() - ((today.getDay() + 6) % 7),
  );
  return Array.from({ length: 8 }, (_, n) => {
    const start = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() - 7 * n);
    const end = new Date(start.getFullYear(), start.getMonth(), start.getDate() + 6);
    return { start: iso(start), end: iso(end) };
  });
}

/** One row per kind of change: how many stores, and each store with its day. */
function WeekTable(props: { rows: readonly WeekRow[]; caption: string }) {
  const { t, language } = useI18n();
  const what = (key: string) => (key === 'date' ? t('weeklyReport.dates') : stepText(t, key));
  const day = (on: string | null) => (on ? dayLabel(on, language) : '—');
  return (
    <DataTable
      caption={props.caption}
      rows={props.rows}
      rowId={(r) => r.what}
      columns={[
        {
          key: 'what',
          label: t('weeklyReport.col.what'),
          phone: 'title',
          render: (r) => <strong>{what(r.what)}</strong>,
        },
        { key: 'n', label: t('weeklyReport.col.stores'), align: 'end', render: (r) => r.stores.length },
        {
          key: 'which',
          label: t('weeklyReport.col.which'),
          wrap: true,
          filter: false,
          render: (r) => (
            <ul className="ocs-inline-list">
              {r.stores.map((s) => (
                <li key={s.siteId}>
                  {s.name}{' '}
                  <Link to="/sites/$siteId/$tab" params={{ siteId: s.siteId, tab: 'lifecycle' }}>
                    {s.projectId}
                  </Link>{' '}
                  <span className="ocs-muted">{s.from ? `${day(s.from)} → ${day(s.on)}` : day(s.on)}</span>
                </li>
              ))}
            </ul>
          ),
        },
      ]}
    />
  );
}

export function WeeklyReportPage() {
  const { t, language } = useI18n();
  const [weeks] = useState(() => recentWeeks());
  const [clients, setClients] = useState<ClientSummary[]>([]);
  const [clientId, setClientId] = useReportClient(clients);
  const [weekStart, setWeekStart] = useState(weeks[0]?.start ?? '');
  const [data, setData] = useState<Week | 'failed' | null>(null);
  const [showLater, setShowLater] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    loadPortfolio().then(
      (p) => {
        setData((was) => (was === 'failed' ? null : was));
        setClients(p.clients);
      },
      () => {
        setData('failed');
      },
    );
  }, [attempt]);
  useEffect(() => {
    if (!clientId) return;
    setData(null);
    const code = clients.find((c) => c.id === clientId)?.shortCode;
    Promise.all([
      loadWeeklyProjects(clientId, weekStart),
      loadWeeklyCommercial(clientId, weekStart),
      loadCases(),
      loadPart(loadQuestions(), []),
      loadPart(loadProgrammeTracker({ clientId }), undefined),
    ]).then(
      ([p, c, all, q, stores]) => {
        if (q.failed) throw new Error('questions');
        const cases = all?.filter((x) => x.clientCode === code && x.status !== 'closed');
        const questions = q.value.filter((x) => x.status === 'open' && x.clientCode === code);
        setShowLater(false);
        setData({
          projects: p?.projects,
          stores: stores.value,
          commercial: c?.changes,
          cases,
          questions,
        });
      },
      () => {
        setData('failed');
      },
    );
  }, [clients, clientId, weekStart]);

  const week = typeof data === 'object' && data !== null ? data : null;
  const client = clients.find((c) => c.id === clientId);
  const weekEnd = weeks.find((w) => w.start === weekStart)?.end ?? '';
  const news = weekRows(week?.projects ?? []);
  const old = weekRows(week?.projects ?? [], true);
  const commercial = (week?.commercial ?? []).filter((c) => showLater || !c.enteredLater);
  const later =
    old.reduce((n, r) => n + r.stores.length, 0) +
    (week?.commercial ?? []).filter((c) => c.enteredLater).length;
  const counts = week?.stores && storeCounts(week.stores, iso(new Date()));
  const shares = (c: ReturnType<typeof storeCounts>) =>
    (
      [
        ['installed', 'done', c.installed],
        ['dated', 'next', c.dated],
        ['undated', 'early', c.undated],
        ['passed', 'none', c.passed],
      ] as const
    ).map(([key, step, value]) => ({
      ...{ key, step, value, text: String(value) },
      label: t(`weeklyReport.share.${key}`),
    }));
  const changeText = (c: WeeklyCommercialChange) =>
    c.change === 'added' && !c.confirmed
      ? t('weeklyReport.change.proposed')
      : t(`weeklyReport.change.${c.change}`);

  return (
    <>
      <PageHeader eyebrow={`/ ${t('weeklyReport.title')}`} title={t('weeklyReport.title')} />
      <SectionTabs tabs={REPORT_TABS} section="reports" />
      {/* Printed or saved as PDF on Fridays: the pickers stay on screen, the summary line goes on paper. */}
      <div className="ocs-no-print ocs-stack">
        <Card>
          <p>{t('weeklyReport.intro')}</p>
          <SelectField
            id="weekly-client"
            label={t('weeklyReport.client')}
            value={clientId}
            options={[
              { value: '', label: t('weeklyReport.pickClient') },
              ...clients.map((c) => ({ value: c.id, label: `${c.shortCode} — ${c.name}` })),
            ]}
            onChange={(e) => {
              setClientId(e.currentTarget.value);
            }}
          />
          <SelectField
            id="weekly-week"
            label={t('weeklyReport.week')}
            value={weekStart}
            options={weeks.map((w) => ({
              value: w.start,
              label: `${dayLabel(w.start, language)} – ${dayLabel(w.end, language)}`,
            }))}
            onChange={(e) => {
              setWeekStart(e.currentTarget.value);
            }}
          />
          {clientId && data === null ? <p>{t('common.loading')}</p> : null}
          {data === 'failed' ? (
            <LoadFailed
              onRetry={() => {
                setAttempt((n) => n + 1);
              }}
            />
          ) : null}
          {week ? (
            <Button
              variant="secondary"
              onClick={() => {
                window.print();
              }}
            >
              {t('weeklyReport.print')}
            </Button>
          ) : null}
        </Card>
      </div>
      {week && client ? (
        <p>
          {t('weeklyReport.summary', {
            client: `${client.shortCode} — ${client.name}`,
            start: dayLabel(weekStart, language),
            end: dayLabel(weekEnd, language),
          })}
        </p>
      ) : null}
      {week ? (
        <>
          {counts && counts.all > 0 ? (
            <Card
              title={t('weeklyReport.progress', {
                installed: String(counts.installed),
                all: String(counts.all),
                week: String(news.find((r) => r.what === 'installed')?.stores.length ?? 0),
              })}
              titleId="weekly-progress"
            >
              <ShareBar label={t('weeklyReport.stores.all')} shares={shares(counts)} legend />
            </Card>
          ) : null}
          <Card title={t('weeklyReport.projects')} titleId="weekly-projects">
            {week.projects === undefined ? <p>{t('weeklyReport.noAccess')}</p> : null}
            {week.projects && news.length === 0 ? <p>{t('weeklyReport.noProjects')}</p> : null}
            {news.length > 0 ? <WeekTable rows={news} caption={t('weeklyReport.projects')} /> : null}
            {later > 0 ? (
              <div className="ocs-row">
                <span>{t('weeklyReport.later', { count: String(later) })}</span>
                <Button
                  size="sm"
                  variant="quiet"
                  className="ocs-no-print"
                  aria-expanded={showLater}
                  onClick={() => {
                    setShowLater(!showLater);
                  }}
                >
                  {t(showLater ? 'weeklyReport.later.hide' : 'weeklyReport.later.show')}
                </Button>
              </div>
            ) : null}
            {showLater && later > 0 ? <WeekTable rows={old} caption={t('weeklyReport.later.title')} /> : null}
          </Card>
          {/* Internal questions stay on screen: the printed report may reach the client. */}
          {week.questions.length > 0 ? (
            <div className="ocs-no-print ocs-stack">
              <Card title={t('weeklyReport.questions')} titleId="weekly-questions">
                <ul className="ocs-board__list">
                  {week.questions.map((q) => (
                    <li key={q.id}>
                      {q.overdue ? (
                        <StatusChip tone="breach">{t('weeklyReport.questionLate')}</StatusChip>
                      ) : null}{' '}
                      {t('weeklyReport.question', {
                        question: q.question,
                        who: q.decider.name ?? '—',
                        due: dayLabel(q.due, language),
                      })}
                    </li>
                  ))}
                </ul>
              </Card>
            </div>
          ) : null}
          {week.commercial ? (
            <Card title={t('weeklyReport.commercial')} titleId="weekly-commercial">
              {commercial.length === 0 ? <p>{t('weeklyReport.noCommercial')}</p> : null}
              {commercial.length > 0 ? (
                <table className="ocs-table">
                  <thead>
                    <tr>
                      <th scope="col">{t('weeklyReport.col.date')}</th>
                      <th scope="col">{t('weeklyReport.col.change')}</th>
                      <th scope="col">{t('portfolio.col.projectId')}</th>
                      <th scope="col">{t('weeklyReport.col.record')}</th>
                      <th scope="col">{t('weeklyReport.col.status')}</th>
                      <th scope="col">{t('weeklyReport.col.eur')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {commercial.map((c) => (
                      <tr key={`${c.change}-${c.on}-${c.projectId}-${String(c.reference)}`}>
                        <td>
                          <Day on={c.on} />
                        </td>
                        <td>{changeText(c)}</td>
                        <td>{c.projectId}</td>
                        <td>
                          {t(`commercial.kind.${c.kind as Kind}`)}
                          {c.part === 'all' ? '' : ` (${t(`weeklyReport.part.${c.part as Part}`)})`}
                          {c.reference ? ` ${c.reference}` : ''}
                        </td>
                        <td>{t(`commercial.status.${c.status as Status}`)}</td>
                        <td>{c.eur ?? '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : null}
            </Card>
          ) : null}
          <Card title={t('weeklyReport.cases')} titleId="weekly-cases">
            {week.cases === undefined ? <p>{t('weeklyReport.noCaseAccess')}</p> : null}
            {week.cases?.length === 0 ? <p>{t('weeklyReport.noCases')}</p> : null}
            <ul className="ocs-board__list">
              {week.cases?.map((c) => {
                /** Only what was written for the client goes on paper. */
                const forClient = c.visibility === 'client' ? c.clientTitle : null;
                return (
                  <li key={c.id} className={forClient === null ? 'ocs-no-print' : undefined}>
                    <Link to="/cases" search={{ case: c.id }}>
                      {c.number}
                    </Link>{' '}
                    {forClient ?? c.title} · {t(`cases.status.${c.status}` as MessageKey)}
                    {forClient === null ? ` · ${t('weeklyReport.internalCase')}` : ''}
                  </li>
                );
              })}
            </ul>
          </Card>
        </>
      ) : null}
    </>
  );
}
