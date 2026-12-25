// Store overview (Vlad, 13 Nov: "short information on the project, with a way to go deeper on every topic"), on the design
// system (D-69): what blocks the date, the gates, the notes, and short facts that link to their sections.
import { Link } from '@tanstack/react-router';
import type { ReactNode } from 'react';
import { Card, GateTrack, StatusChip, useI18n } from '@ocs/ui';
import type { FeedItem, SiteDevice, SiteSummary } from '../api.ts';
import { dayLabel } from '../dates.ts';
import { SiteAfter } from './site-after.tsx';
import { dateBlockers, type StoreFacts } from '../store-facts.ts';
import { storeGates } from '../project-views.ts';

/**
 * The sections of a store. Seven stand in the row (visual audit of 25 Dec); INSTALLATION_PARTS share one of them.
 * The old tab names stay valid URLs and open the section that now holds them (LEGACY_TABS).
 */
export const SITE_TABS = [
  'overview',
  'installation',
  'technical',
  'commercial',
  'open',
  'discussion',
  'files',
  'lifecycle',
  'intake',
  'forms',
] as const;
/** The way to the installation in four parts under one tab: the points, the steps, the market's form, the Sales card. */
export const INSTALLATION_PARTS = ['installation', 'lifecycle', 'forms', 'intake'] as const;
export const LEGACY_TABS: Readonly<Record<string, SiteTab>> = {
  devices: 'technical',
  network: 'technical',
  installers: 'technical',
  actions: 'open',
  timeline: 'discussion',
  settings: 'overview',
};
export type SiteTab = (typeof SITE_TABS)[number];

const DAY = 86_400_000;
const TONE = { action: 'breach', noDate: 'wait', atRisk: 'risk', notAgreed: 'wait', case: 'risk' } as const;

/** Switches with at least one offline device (devices without a switch are not counted). */
const switchesWithOffline = (devices: readonly SiteDevice[]) =>
  new Set(devices.filter((d) => d.platformStatus === 'offline' && d.switchName).map((d) => d.switchName))
    .size;

export function SiteOverview(props: {
  site: SiteSummary;
  feed: FeedItem[];
  facts: StoreFacts;
  notes: ReactNode;
  values: ReactNode;
  settings: ReactNode;
  now?: Date;
}) {
  const { t, language } = useI18n();
  const { life, devices, actions, cases, planned } = props.facts;
  const now = (props.now ?? new Date()).getTime();
  const offline = devices?.filter((d) => d.platformStatus === 'offline') ?? [];
  const overDay = offline.filter((d) => d.offlineSince !== null && now - Date.parse(d.offlineSince) > DAY);
  const withIssues = devices?.filter((d) => d.firmwareIssues.length > 0).length ?? 0;
  const visit = props.feed.find((f) => f.kind === 'visit');
  const coverage = typeof visit?.detail.coverage === 'string' ? visit.detail.coverage : null;
  const blockers = dateBlockers(props.facts);
  const installed = life?.steps.some((s) => s.step === 'installed') ?? false;
  const fact = (tab: SiteTab, label: string, value: ReactNode) => (
    <li>
      <Link to="/sites/$siteId/$tab" params={{ siteId: props.site.id, tab }}>
        {label}
      </Link>
      <span>{value}</span>
    </li>
  );
  const late = (due: string) =>
    t('today.late', { days: String(Math.max(1, Math.floor((now - Date.parse(due)) / DAY))) });
  const overdue = actions?.filter((a) => a.overdue).length ?? 0;
  const p0 = cases?.filter((c) => c.priority === 'P0').length ?? 0;
  const count = (n: number, bad: number, note: string) => (
    <>
      {n}
      {bad > 0 ? <StatusChip tone="breach">{note}</StatusChip> : null}
    </>
  );
  return (
    <div className="ocs-split">
      <div className="ocs-stack">
        {life && installed ? (
          <SiteAfter key={props.site.id} siteId={props.site.id} life={life} />
        ) : life ? (
          <Card title={t('store.blocks')} titleId="store-blocks">
            {blockers.length === 0 ? <p className="ocs-muted">{t('store.blocks.none')}</p> : null}
            <ul className="ocs-facts ui-table">
              {blockers.map((b) => (
                <li key={b.key}>
                  <span>{b.text ?? t(`store.block.${b.kind}`)}</span>
                  <StatusChip tone={TONE[b.kind]}>
                    {b.due ? late(b.due) : t(`store.block.state.${b.kind}`)}
                  </StatusChip>
                </li>
              ))}
            </ul>
          </Card>
        ) : null}
        {life && !installed && life.gates.length > 0 ? (
          <Card title={t('store.gates')} titleId="store-gates">
            <GateTrack expanded gates={storeGates(life, (d) => dayLabel(d, language))} />
          </Card>
        ) : null}
        {props.values}
        {props.notes}
        {props.settings}
      </div>
      <div className="ocs-stack">
        <Card title={t('site.tile.devices')} titleId="store-devices">
          <ul className="ocs-facts ui-table">
            {planned !== undefined
              ? fact('technical', t('store.planned'), planned ?? t('site.tile.planNone'))
              : null}
            {devices ? (
              <>
                {fact('technical', t('store.registered'), devices.length)}
                {fact(
                  'technical',
                  t('store.offline'),
                  count(
                    offline.length,
                    overDay.length,
                    t('site.tile.overDay', { count: String(overDay.length) }),
                  ),
                )}
                {devices.some((d) => d.switchName)
                  ? fact('technical', t('site.tile.network'), switchesWithOffline(devices))
                  : null}
                {withIssues > 0 ? fact('technical', t('store.firmware'), withIssues) : null}
              </>
            ) : null}
            <li>
              <span className="ocs-muted">{t('site.tile.alerts')}</span>
              <span>
                {t(
                  props.site.platformRef
                    ? props.site.deviceAlertsEnabled
                      ? 'site.tile.on'
                      : 'site.tile.off'
                    : 'site.tile.notLinked',
                )}
              </span>
            </li>
          </ul>
        </Card>
        <Card title={t('site.tab.open')} titleId="store-open">
          <ul className="ocs-facts ui-table">
            {actions
              ? fact(
                  'open',
                  t('site.tile.actions'),
                  count(actions.length, overdue, t('site.tile.actionsNote', { overdue: String(overdue) })),
                )
              : null}
            {cases
              ? fact(
                  'open',
                  t('site.tile.cases'),
                  count(cases.length, p0, t('site.tile.casesNote', { p0: String(p0) })),
                )
              : null}
            {fact(
              'discussion',
              t('site.tile.lastVisit'),
              visit
                ? [
                    dayLabel(visit.at.slice(0, 10), language),
                    coverage ? t('site.coverage', { coverage }) : null,
                  ]
                    .filter(Boolean)
                    .join(' · ')
                : t('site.tile.noVisit'),
            )}
          </ul>
        </Card>
        {life && installed && life.gates.length > 0 ? (
          <Card title={t('store.gates')} titleId="store-gates">
            <ul className="ocs-facts ui-table">
              {life.gates.map((g) => (
                <li key={g.key}>
                  <span>{g.name}</span>
                  <span>{g.doneOn ? dayLabel(g.doneOn, language) : t('after.later')}</span>
                </li>
              ))}
            </ul>
          </Card>
        ) : null}
      </div>
    </div>
  );
}
