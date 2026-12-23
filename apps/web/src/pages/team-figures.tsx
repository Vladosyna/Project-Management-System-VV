// /team-figures — domain/case-rules.md "Metrics": one week per team and for the cases. Per team, never per person.
import { useEffect, useState } from 'react';
import { Card, LoadFailed, PageHeader, SelectField, useI18n } from '@ocs/ui';
import { loadTeamFigures, type TeamFigures } from '../api.ts';
import { CASE_TABS, SectionTabs } from '../section-tabs.tsx';
import { recentWeeks } from './weekly-report.tsx';

export function TeamFiguresPage() {
  const { t } = useI18n();
  const [weeks] = useState(() => recentWeeks());
  const [weekStart, setWeekStart] = useState(weeks[0]?.start ?? '');
  const [data, setData] = useState<TeamFigures | 'failed' | 'forbidden' | null>(null);
  const [version, setVersion] = useState(0);
  useEffect(() => {
    let current = true;
    const show = (d: TeamFigures | 'failed' | 'forbidden') => {
      if (current) setData(d);
    };
    setData(null);
    loadTeamFigures(weekStart).then(
      (d) => {
        show(d ?? 'forbidden');
      },
      () => {
        show('failed');
      },
    );
    return () => {
      current = false;
    };
  }, [weekStart, version]);
  const share = (n: number, total: number) =>
    total === 0 ? '—' : t('teamFigures.of', { n: String(n), total: String(total) });

  return (
    <>
      <PageHeader eyebrow={`/ ${t('nav.cases')}`} title={t('teamFigures.title')} />
      <SectionTabs tabs={CASE_TABS} section="cases" />
      <Card>
        <p>{t('teamFigures.intro')}</p>
        <SelectField
          id="figures-week"
          label={t('weeklyReport.week')}
          value={weekStart}
          options={weeks.map((w) => ({ value: w.start, label: `${w.start} – ${w.end}` }))}
          onChange={(e) => {
            setWeekStart(e.currentTarget.value);
          }}
        />
        {data === null ? <p>{t('common.loading')}</p> : null}
        {data === 'forbidden' ? <p>{t('teamFigures.noAccess')}</p> : null}
        {data === 'failed' ? (
          <LoadFailed
            onRetry={() => {
              setVersion((v) => v + 1);
            }}
          />
        ) : null}
      </Card>
      {data !== null && typeof data === 'object' ? (
        <>
          <Card title={t('teamFigures.items')} titleId="figures-items">
            <table className="ocs-table">
              <thead>
                <tr>
                  <th scope="col">{t('cases.team')}</th>
                  <th scope="col">{t('teamFigures.added')}</th>
                  <th scope="col">{t('teamFigures.eta')}</th>
                  <th scope="col">{t('teamFigures.slips')}</th>
                  <th scope="col">{t('teamFigures.done')}</th>
                  <th scope="col">{t('teamFigures.onTime')}</th>
                </tr>
              </thead>
              <tbody>
                {data.teams.map((r) => (
                  <tr key={r.team}>
                    <td>{t(`caseItems.team.${r.team}`)}</td>
                    <td>{r.added}</td>
                    <td>
                      {r.daysToEta === null
                        ? '—'
                        : t('teamFigures.etaValue', {
                            days: String(r.daysToEta),
                            late: String(r.etaLate),
                            count: String(r.etaSet),
                          })}
                    </td>
                    <td>{r.slips}</td>
                    <td>{r.done}</td>
                    <td>{share(r.onTime, r.donePromised)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="ui-caption ocs-muted">{t('teamFigures.onTimeNote')}</p>
          </Card>
          <Card title={t('teamFigures.cases')} titleId="figures-cases">
            <table className="ocs-table">
              <tbody>
                {(
                  [
                    ['opened', String(data.cases.opened), null],
                    ['complete', share(data.cases.complete, data.cases.opened), 'completeNote'],
                    ['answer', String(data.cases.daysToAnswer ?? '—'), 'answerNote'],
                    ['reopened', `${String(data.cases.resolved)} / ${String(data.cases.reopened)}`, null],
                  ] as const
                ).map(([key, value, note]) => (
                  <tr key={key}>
                    <th scope="row">{t(`teamFigures.${key}`)}</th>
                    <td>{value}</td>
                    <td className="ocs-muted">{note ? t(`teamFigures.${note}`) : null}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        </>
      ) : null}
    </>
  );
}
