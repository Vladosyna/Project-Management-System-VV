// /blockers — Vlad, 30 Nov: everything that blocks projects, in one list, for the Monday pack and the weekly call.
// Four kinds, worst first: open alerts (E8, each with its owner and due date), projects with readiness at risk (R9),
// projects not installed without an installation date, and open P0/P1 cases. Filter by client and country; each line
// names the owner and links to where the work is done. A store to calibrate (R50, R58) is work, not a blocker; many
// stores with the same alert are one line (visual audit, 26 Dec). Internal (staff) view. Every string is an i18n key.
import { Link } from '@tanstack/react-router';
import { useEffect, useState } from 'react';
import { DataTable, FilterBar, LoadFailed, PageHeader, StatusChip, useI18n, type Column } from '@ocs/ui';
import { alertText, ruleOf } from '../alert-text.ts';
import {
  loadActions,
  loadCases,
  loadPortfolio,
  loadProgrammeTracker,
  loadStaff,
  type CaseRow,
  type ClientSummary,
  type OpenAction,
  type ProgrammeTrackerRow,
  type SiteSummary,
  type StaffMember,
} from '../api.ts';
import { SectionTabs, TODAY_TABS } from '../section-tabs.tsx';
import { countryName, dayLabel } from '../dates.ts';
import { useAddress } from '../use-address.ts';
import { inMyStores, MY_STORES } from '../my-stores.ts';
import { loadPart } from '../load-part.ts';
import { oneLineEach } from '../work-list.ts';
import { VIEW } from '../work-row.tsx';

type Kind = 'alert' | 'atRisk' | 'noDate' | 'case';
interface Blocker {
  readonly key: string;
  readonly kind: Kind;
  readonly projectId: string | null;
  readonly siteId: string | null;
  readonly what: string;
  readonly owner: string;
  readonly when: string;
  /** Many stores with this alert: how many, and its rule. */
  readonly many?: { readonly count: number; readonly rule: string };
}
interface Data {
  actions: OpenAction[];
  tracker: ProgrammeTrackerRow[];
  cases: CaseRow[];
  sites: SiteSummary[];
  clients: ClientSummary[];
  staff: StaffMember[];
  failed: boolean;
}
const ORDER: readonly Kind[] = ['alert', 'atRisk', 'noDate', 'case'];
const TONE = { alert: 'breach', atRisk: 'risk', noDate: 'wait', case: 'escalated' } as const;
const installed = (r: ProgrammeTrackerRow) => r.stage === 'installed' || r.stage === 'accepted';

export function BlockersPage(props: { userId: string }) {
  const { t, language } = useI18n();
  const [data, setData] = useState<Data | null>(null);
  const [version, setVersion] = useState(0);
  const address = useAddress();
  const clientId = address.get('client');
  const country = address.get('country');
  const which = address.get('stores');
  useEffect(() => {
    void Promise.all([
      loadPart(loadActions(false), []),
      loadPart(loadProgrammeTracker(), []),
      loadPart(loadCases(), []),
      loadPart(loadPortfolio(), { clients: [], sites: [] }),
      loadPart(loadStaff(), []),
    ]).then(([actions, tracker, cases, portfolio, staff]) => {
      setData({
        actions: actions.value,
        tracker: tracker.value,
        cases: cases.value,
        ...portfolio.value,
        staff: staff.value,
        failed: [actions, tracker, cases, portfolio, staff].some((x) => x.failed),
      });
    });
  }, [version]);
  if (!data) return <p>{t('common.loading')}</p>;

  const name = (id: string | null | undefined) =>
    data.staff.find((s) => s.id === id)?.name ?? t('blockers.noOwner');
  const byProject = new Map(data.sites.map((s) => [s.projectId, s]));
  const inScope = (s: SiteSummary | undefined) =>
    (clientId === '' || s?.clientId === clientId) &&
    (country === '' || s?.countryCode === country) &&
    inMyStores(s, which, props.userId);
  const client = data.clients.find((c) => c.id === clientId);
  const rows: Blocker[] = [
    ...oneLineEach(
      data.actions
        .filter(
          (a) =>
            a.source.kind === 'alert' &&
            !['R50', 'R58'].includes(ruleOf(a.source) ?? '') &&
            a.projectId !== null &&
            inScope(byProject.get(a.projectId)),
        )
        .sort((a, b) => a.due.localeCompare(b.due))
        .map((a) => ({ ...a, key: `a-${a.id}` })),
    ).map((a) => ({
      key: a.key,
      ...(a.same ? { many: { count: a.same.length, rule: ruleOf(a.source) ?? '' } } : {}),
      kind: 'alert' as const,
      projectId: a.projectId,
      siteId: a.projectId ? (byProject.get(a.projectId)?.id ?? null) : null,
      what: alertText(t, language, a),
      owner: 'userId' in a.owner ? (a.owner.name ?? name(a.owner.userId)) : a.owner.name,
      when: t('blockers.due', { date: dayLabel(a.due, language) }),
    })),
    ...data.tracker
      .filter(
        (r) => r.status === 'open' && !installed(r) && inScope(data.sites.find((s) => s.id === r.siteId)),
      )
      .flatMap((r): Blocker[] => {
        const pm = name(data.sites.find((s) => s.id === r.siteId)?.pmId);
        const gate = r.gates.find((g) => g.status === 'current')?.name ?? t('blockers.noGate');
        const base = { projectId: r.projectId, siteId: r.siteId, owner: pm };
        if (r.plannedInstallationDate === null)
          return [
            {
              ...base,
              key: `d-${r.siteId}`,
              kind: 'noDate' as const,
              what: t('blockers.noDateWhat', { gate }),
              when: '—',
            },
          ];
        if (r.readinessAtRisk)
          return [
            {
              ...base,
              key: `r-${r.siteId}`,
              kind: 'atRisk' as const,
              what: t('blockers.atRiskWhat', { gate }),
              when: t('blockers.install', { date: dayLabel(r.plannedInstallationDate, language) }),
            },
          ];
        return [];
      }),
    ...data.cases
      .filter(
        (c) =>
          c.status !== 'closed' &&
          (c.priority === 'P0' || c.priority === 'P1') &&
          (client === undefined || c.clientCode === client.shortCode) &&
          // A case of no store is on the list of its owner.
          (c.siteId
            ? inMyStores(
                data.sites.find((s) => s.id === c.siteId),
                which,
                props.userId,
              )
            : which === '' || (which !== 'beside' && c.ownerId === props.userId)),
      )
      .map((c) => ({
        key: `c-${c.id}`,
        kind: 'case' as const,
        projectId: null,
        siteId: null,
        what: `${c.number} · ${c.priority} · ${c.title}`,
        owner: name(c.ownerId),
        when: t(`cases.status.${c.status}` as never),
      })),
  ].sort((a, b) => ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind));

  const text = (key: 'what' | 'owner' | 'when'): Column<Blocker> => ({
    key,
    label: t(`blockers.col.${key}`),
    sortValue: (r) => r[key],
    render: (r) => r[key],
  });
  const columns: Column<Blocker>[] = [
    {
      key: 'kind',
      label: t('blockers.col.kind'),
      phone: 'hide',
      render: (r) => <StatusChip tone={TONE[r.kind]}>{t(`blockers.kind.${r.kind}`)}</StatusChip>,
    },
    {
      key: 'project',
      label: t('blockers.col.project'),
      sortValue: (r) => r.projectId ?? '',
      render: (r) =>
        r.many ? (
          <Link
            {...(VIEW[r.many.rule]
              ? { to: '/projects', search: { view: VIEW[r.many.rule] } }
              : { to: '/actions' })}
          >
            {t('blockers.stores', { count: String(r.many.count) })}
          </Link>
        ) : r.siteId && r.projectId ? (
          <Link
            className="ui-code"
            to="/sites/$siteId/$tab"
            params={{ siteId: r.siteId, tab: r.kind === 'alert' ? 'actions' : 'lifecycle' }}
          >
            {r.projectId}
          </Link>
        ) : (
          <Link to="/cases">{t('blockers.case')}</Link>
        ),
    },
    { ...text('what'), wrap: true },
    text('owner'),
    text('when'),
  ];

  return (
    <>
      <PageHeader eyebrow="" title={t('blockers.title')} />
      <SectionTabs tabs={TODAY_TABS} section="today" />
      <p className="ocs-page-note">{t('blockers.intro')}</p>
      {data.failed ? (
        <LoadFailed
          onRetry={() => {
            setVersion((v) => v + 1);
          }}
        />
      ) : null}
      <FilterBar
        value={{ client: clientId, country, stores: which }}
        onChange={(change) => {
          address.set('client' in change ? { ...change, country: '' } : change);
        }}
        filters={[
          {
            key: 'client',
            label: t('blockers.client'),
            options: data.clients.map((c) => ({ value: c.id, label: `${c.shortCode} — ${c.name}` })),
          },
          {
            key: 'country',
            label: t('projects.filter.country'),
            options: [
              ...new Set(
                data.sites.filter((s) => !clientId || s.clientId === clientId).map((s) => s.countryCode),
              ),
            ]
              .sort()
              .map((c) => ({ value: c, label: countryName(c, language) })),
          },
          {
            key: 'stores',
            label: t('myStores'),
            options: MY_STORES.map((v) => ({ value: v, label: t(`myStores.${v}`) })),
          },
        ]}
        {...(data.failed
          ? {}
          : {
              result: ORDER.map((k) =>
                t('blockers.count', {
                  kind: t(`blockers.kind.${k}`),
                  n: String(rows.reduce((n, r) => n + (r.kind === k ? (r.many?.count ?? 1) : 0), 0)),
                }),
              ).join(' · '),
            })}
      />
      <section aria-label={t('blockers.list')}>
        {rows.length === 0 && !data.failed ? <p>{t('blockers.none')}</p> : null}
        {rows.length > 0 ? (
          <DataTable
            caption={t('blockers.list')}
            columns={columns}
            rows={rows}
            rowId={(r) => r.key}
            groupOf={(r) => String(ORDER.indexOf(r.kind))}
            groupLabel={(g) => t(`blockers.kind.${ORDER[Number(g)] ?? 'alert'}`)}
          />
        ) : null}
      </section>
    </>
  );
}
