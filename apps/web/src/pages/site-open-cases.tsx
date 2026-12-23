// D-60 §5 Open items: the project's open cases next to its actions, worst priority first. Each links to Cases,
// where the thread and work items are. Staff only: a role that may not read cases sees nothing here.
import { Link } from '@tanstack/react-router';
import { useEffect, useState } from 'react';
import { DataTable, useI18n } from '@ocs/ui';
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
    <DataTable
      caption={t('site.cases.heading')}
      rows={cases}
      rowId={(c) => c.id}
      columns={[
        {
          key: 'number',
          label: t('site.cases.number'),
          phone: 'title',
          render: (c) => (
            <>
              <Link to="/cases" search={{ case: c.id }}>
                {c.number}
              </Link>
            </>
          ),
        },
        { key: 'title', label: t('site.cases.title'), render: (c) => c.title },
        { key: 'priority', label: t('site.cases.priority'), render: (c) => c.priority },
        {
          key: 'status',
          label: t('site.cases.status'),
          render: (c) => t(`cases.status.${c.status}` as never),
        },
      ]}
    />
  );
}
