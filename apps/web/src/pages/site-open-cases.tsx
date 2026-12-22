// D-60 §5 Open items: the project's open cases next to its actions, worst priority first. Each links to Cases,
// where the thread and work items are. Staff only: a role that may not read cases sees nothing here.
import { Link } from '@tanstack/react-router';
import { useEffect, useState } from 'react';
import { useI18n } from '@ocs/ui';
import { loadCases, type CaseRow } from '../api.ts';

/** The open cases of one project, P0 first. */
export function openCasesOf(cases: readonly CaseRow[] | undefined, siteId: string): CaseRow[] {
  return (cases ?? [])
    .filter((c) => c.siteId === siteId && c.status !== 'closed')
    .sort((a, b) => a.priority.localeCompare(b.priority));
}

export function SiteOpenCases(props: { siteId: string }) {
  const { t } = useI18n();
  const [cases, setCases] = useState<CaseRow[] | null>(null);
  useEffect(() => {
    loadCases().then(
      (all) => {
        setCases(openCasesOf(all, props.siteId));
      },
      () => {
        setCases([]);
      },
    );
  }, [props.siteId]);
  if (cases === null) return <p>{t('common.loading')}</p>;
  if (cases.length === 0) return <p>{t('site.cases.none')}</p>;
  return (
    <table className="ocs-table">
      <thead>
        <tr>
          <th scope="col">{t('site.cases.number')}</th>
          <th scope="col">{t('site.cases.title')}</th>
          <th scope="col">{t('site.cases.priority')}</th>
          <th scope="col">{t('site.cases.status')}</th>
        </tr>
      </thead>
      <tbody>
        {cases.map((c) => (
          <tr key={c.id}>
            <td>
              <Link to="/cases" search={{ case: c.id }}>
                {c.number}
              </Link>
            </td>
            <td>{c.title}</td>
            <td>{c.priority}</td>
            <td>{t(`cases.status.${c.status}` as never)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
