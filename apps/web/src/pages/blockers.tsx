// /blockers — Vlad, 30 Nov: everything that blocks projects, in one list, for the Monday pack and the weekly call.
// Four kinds, worst first: open alerts (E8, each with its owner and due date), projects with readiness at risk (R9),
// projects not installed without an installation date, and open P0/P1 cases. Filter by client and country; each line
// names the owner and links to where the work is done. Internal (staff) view. Every string is an i18n key.
import { Link } from '@tanstack/react-router';
import { useEffect, useState } from 'react';
import { Card, LoadFailed, PageHeader, SelectField, TextField, useI18n } from '@ocs/ui';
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
import { loadPart } from '../load-part.ts';

type Kind = 'alert' | 'atRisk' | 'noDate' | 'case';
interface Blocker {
  readonly key: string;
  readonly kind: Kind;
  readonly projectId: string | null;
  readonly siteId: string | null;
  readonly what: string;
  readonly owner: string;
  readonly when: string;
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
const installed = (r: ProgrammeTrackerRow) => r.stage === 'installed' || r.stage === 'accepted';

export function BlockersPage() {
  const { t } = useI18n();
  const [data, setData] = useState<Data | null>(null);
  const [version, setVersion] = useState(0);
  const [clientId, setClientId] = useState('');
  const [country, setCountry] = useState('');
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
    (clientId === '' || s?.clientId === clientId) && (country === '' || s?.countryCode === country);
  const client = data.clients.find((c) => c.id === clientId);
  const rows: Blocker[] = [
    ...data.actions
      .filter((a) => a.source.kind === 'alert' && a.projectId !== null && inScope(byProject.get(a.projectId)))
      .map((a) => ({
        key: `a-${a.id}`,
        kind: 'alert' as const,
        projectId: a.projectId,
        siteId: a.projectId ? (byProject.get(a.projectId)?.id ?? null) : null,
        what: a.title,
        owner: 'userId' in a.owner ? (a.owner.name ?? name(a.owner.userId)) : a.owner.name,
        when: t('blockers.due', { date: a.due }),
      })),
    ...data.tracker
      .filter((r) => !installed(r) && inScope(data.sites.find((s) => s.id === r.siteId)))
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
              when: t('blockers.install', { date: r.plannedInstallationDate }),
            },
          ];
        return [];
      }),
    ...data.cases
      .filter(
        (c) =>
          c.status !== 'closed' &&
          (c.priority === 'P0' || c.priority === 'P1') &&
          (client === undefined || c.clientCode === client.shortCode),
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

  return (
    <>
      <PageHeader eyebrow={`/ ${t('blockers.title')}`} title={t('blockers.title')} />
      <SectionTabs tabs={TODAY_TABS} section="today" />
      {data.failed ? (
        <LoadFailed
          onRetry={() => {
            setVersion((v) => v + 1);
          }}
        />
      ) : null}
      <Card>
        <p>{t('blockers.intro')}</p>
        <SelectField
          id="bl-client"
          label={t('blockers.client')}
          value={clientId}
          options={[
            { value: '', label: t('blockers.allClients') },
            ...data.clients.map((c) => ({ value: c.id, label: `${c.shortCode} — ${c.name}` })),
          ]}
          onChange={(e) => {
            setClientId(e.currentTarget.value);
          }}
        />
        <TextField
          id="bl-country"
          label={t('blockers.country')}
          maxLength={2}
          value={country}
          onChange={(e) => {
            setCountry(e.currentTarget.value.trim().toUpperCase());
          }}
        />
        {data.failed ? null : (
          <p>
            {ORDER.map((k) =>
              t('blockers.count', {
                kind: t(`blockers.kind.${k}`),
                n: String(rows.filter((r) => r.kind === k).length),
              }),
            ).join(' · ')}
          </p>
        )}
      </Card>
      <Card title={t('blockers.list')} titleId="bl-list">
        {rows.length === 0 && !data.failed ? <p>{t('blockers.none')}</p> : null}
        {rows.length > 0 ? (
          <table className="ocs-table">
            <thead>
              <tr>
                {(['kind', 'project', 'what', 'owner', 'when'] as const).map((c) => (
                  <th key={c} scope="col">
                    {t(`blockers.col.${c}`)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.key}>
                  <td>{t(`blockers.kind.${r.kind}`)}</td>
                  <td>
                    {r.siteId && r.projectId ? (
                      <Link
                        to="/sites/$siteId/$tab"
                        params={{ siteId: r.siteId, tab: r.kind === 'alert' ? 'actions' : 'lifecycle' }}
                      >
                        {r.projectId}
                      </Link>
                    ) : (
                      <Link to="/cases">{t('blockers.case')}</Link>
                    )}
                  </td>
                  <td>{r.what}</td>
                  <td>{r.owner}</td>
                  <td>{r.when}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : null}
      </Card>
    </>
  );
}
