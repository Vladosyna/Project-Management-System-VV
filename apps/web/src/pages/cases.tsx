// /cases — E6 / D-53 (mockups Cases, Case), on the design system (D-69): the list of cases on the left, the chosen case in
// a panel beside it with its facts and thread. Staff and R&D write under a team label; a comment is internal unless a
// delivery person shows it to the client, which needs the case open to the client with a client-facing title. OCS sends
// nothing outside OCS. Every string is an i18n key.
import { Link } from '@tanstack/react-router';
import { useEffect, useState } from 'react';
import {
  Button,
  DataTable,
  FilterBar,
  LoadFailed,
  PageHeader,
  SidePanel,
  StatusChip,
  useI18n,
  type Column,
} from '@ocs/ui';
import type { MessageKey } from '@ocs/i18n';
import {
  loadCases,
  loadPortfolio,
  loadStaff,
  type CaseRow,
  type SiteSummary,
  type StaffMember,
} from '../api.ts';
import { CASE_VIEWS, caseViewOf, inCaseView } from '../case-views.ts';
import { dayLabel } from '../dates.ts';
import { loadPart } from '../load-part.ts';
import { CASE_TABS, SectionTabs } from '../section-tabs.tsx';
import { useAddress } from '../use-address.ts';
import { CasePanel } from './case-panel.tsx';
import { OpenCase } from './open-case.tsx';

const TEAMS = ['ALG', 'PLT', 'FW', 'DEL', 'TST'] as const;

export function CasesPage() {
  const { t, language } = useI18n();
  const [rows, setRows] = useState<CaseRow[] | 'forbidden' | 'failed' | null>(null);
  const [people, setPeople] = useState<{ sites: SiteSummary[]; staff: StaffMember[] }>({
    sites: [],
    staff: [],
  });
  // The open case and the filters are in the address: a link, Back and the top-bar search all work (UX audit, item 5).
  const address = useAddress();
  const chosen = address.get('case');
  const view = caseViewOf(address.get('view'));
  const client = address.get('client');
  const team = address.get('team');
  const [version, setVersion] = useState(0);
  const [adding, setAdding] = useState(false);
  const reload = () => {
    setVersion((n) => n + 1);
  };
  useEffect(() => {
    loadCases().then(
      (r) => {
        setRows(r ?? 'forbidden');
      },
      () => {
        setRows('failed');
      },
    );
  }, [chosen, version]);
  useEffect(() => {
    void Promise.all([loadPart(loadPortfolio(), { clients: [], sites: [] }), loadPart(loadStaff(), [])]).then(
      ([portfolio, staff]) => {
        setPeople({ sites: portfolio.value.sites, staff: staff.value });
      },
    );
  }, []);

  const all = Array.isArray(rows) ? rows : [];
  const filtered = all.filter(
    (c) => (!client || c.clientCode === client) && (!team || c.teams.includes(team)),
  );
  const shown = filtered.filter((c) => inCaseView(c, view));
  const current = all.find((c) => c.id === chosen);
  const teamName = (x: string) => t(`cases.workTeam.${x}` as MessageKey);
  const columns: Column<CaseRow>[] = [
    {
      key: 'number',
      label: t('cases.col.number'),
      sortValue: (c) => c.number,
      render: (c) => (
        <Link
          className="ui-code"
          to="/cases"
          search={(prev: Record<string, unknown>) => ({ ...prev, case: c.id }) as never}
          onClick={() => {
            setAdding(false);
          }}
        >
          {c.number}
        </Link>
      ),
    },
    {
      key: 'title',
      label: t('cases.col.caseTitle'),
      phone: 'title',
      sortValue: (c) => c.title,
      render: (c) => c.title,
    },
    {
      key: 'client',
      label: t('cases.col.client'),
      sortValue: (c) => c.clientCode,
      render: (c) => c.clientCode,
    },
    {
      key: 'priority',
      label: t('cases.col.priority'),
      sortValue: (c) => c.priority,
      render: (c) =>
        c.priority === 'P0' ? <StatusChip tone="escalated">{c.priority}</StatusChip> : c.priority,
    },
    {
      key: 'status',
      label: t('cases.col.status'),
      sortValue: (c) => c.status,
      render: (c) => t(`cases.status.${c.status}` as MessageKey),
    },
    {
      key: 'team',
      label: t('cases.col.team'),
      sortValue: (c) => c.teams.join(),
      render: (c) =>
        c.status === 'waiting' && c.waitingOn
          ? t(`cases.waitingOn.${c.waitingOn}`)
          : c.teams.map(teamName).join(', ') || '—',
    },
    {
      key: 'eta',
      label: t('cases.col.eta'),
      sortValue: (c) => c.eta ?? '9',
      render: (c) =>
        c.eta ? (
          dayLabel(c.eta, language)
        ) : inCaseView(c, 'noEta') ? (
          <StatusChip tone="risk">{t('cases.noEta')}</StatusChip>
        ) : (
          '—'
        ),
    },
  ];
  const panel = adding || chosen !== '';
  return (
    <>
      <PageHeader
        eyebrow={`/ ${t('cases.title')}`}
        title={t('cases.title')}
        {...(Array.isArray(rows) ? { count: filtered.filter((c) => inCaseView(c, 'open')).length } : {})}
        actions={
          <Button
            variant="primary"
            onClick={() => {
              setAdding(true);
            }}
          >
            {t('cases.open.heading')}
          </Button>
        }
      />
      <SectionTabs tabs={CASE_TABS} section="cases" />
      {rows === null ? <p>{t('common.loading')}</p> : null}
      {rows === 'forbidden' ? <p>{t('cases.noAccess')}</p> : null}
      {rows === 'failed' ? <LoadFailed onRetry={reload} /> : null}
      {Array.isArray(rows) ? (
        <>
          <nav className="ocs-tabs" aria-label={t('cases.views')}>
            {CASE_VIEWS.map((v) => (
              <Link
                key={v}
                to="/cases"
                search={(prev: Record<string, unknown>) =>
                  ({ ...prev, view: v === 'open' ? undefined : v }) as never
                }
                activeOptions={{ includeSearch: true, explicitUndefined: true }}
                aria-current={v === view ? 'page' : undefined}
              >
                {t(`cases.view.${v}`)}{' '}
                <span className="ocs-tabs__count">{filtered.filter((c) => inCaseView(c, v)).length}</span>
              </Link>
            ))}
          </nav>
          <FilterBar
            value={{ client, team }}
            onChange={address.set}
            filters={[
              {
                key: 'client',
                label: t('cases.col.client'),
                options: [...new Set(all.map((c) => c.clientCode))]
                  .sort()
                  .map((x) => ({ value: x, label: x })),
              },
              {
                key: 'team',
                label: t('cases.team'),
                options: TEAMS.map((x) => ({ value: x, label: teamName(x) })),
              },
            ]}
          />
        </>
      ) : null}
      <div className={panel ? 'ocs-split ocs-split--panel' : undefined}>
        <div>
          {Array.isArray(rows) && shown.length === 0 ? (
            <p>{t(all.length === 0 ? 'cases.none' : 'cases.noneHere')}</p>
          ) : null}
          {shown.length > 0 ? (
            <DataTable
              caption={t('cases.title')}
              // Beside the open case the list keeps what tells cases apart; the panel has the rest.
              columns={panel ? columns.filter((c) => c.key !== 'client' && c.key !== 'status') : columns}
              rows={shown}
              rowId={(c) => c.id}
              currentId={chosen}
              sort={{ key: 'priority', dir: 'asc' }}
              onOpen={(c) => {
                setAdding(false);
                address.open({ case: c.id });
              }}
            />
          ) : null}
        </div>
        {adding ? (
          <SidePanel
            title={t('cases.open.heading')}
            onClose={() => {
              setAdding(false);
            }}
          >
            <OpenCase onOpened={reload} />
          </SidePanel>
        ) : chosen ? (
          <CasePanel
            key={chosen}
            caseId={chosen}
            clientCode={current?.clientCode ?? t('cases.fromClient')}
            sites={people.sites}
            staff={people.staff}
            onChanged={reload}
            onClose={() => {
              address.open({ case: '' });
            }}
          />
        ) : null}
      </div>
    </>
  );
}
