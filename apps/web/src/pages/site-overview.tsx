// Site overview (Vlad, 13 Nov: "short information on the project, with a way to go deeper on every topic"):
// one tile per topic with its key numbers, each a link to its tab. Also the open actions of the project.
import { Link } from '@tanstack/react-router';
import { useEffect, useState, type ReactNode } from 'react';
import { StatusChip, useI18n } from '@ocs/ui';
import {
  loadCases,
  loadLifecycle,
  loadProposal,
  loadSiteActions,
  loadSiteDevices,
  type FeedItem,
  type CaseRow,
  type OpenAction,
  type SiteLifecycle,
  type SiteDevice,
  type SiteSummary,
} from '../api.ts';
import { STEP_LABELS } from './site-lifecycle.tsx';
import { openCasesOf } from './site-open-cases.tsx';

/**
 * D-60 §5 (Vlad, 5 Dec): five sections instead of eleven tabs, plus a "More" row for the rarely used ones.
 * The old tab names stay valid URLs and open the section that now holds them (LEGACY_TABS).
 */
export const SITE_SECTIONS = [
  'overview',
  'installation',
  'technical',
  'commercial',
  'open',
  'discussion',
] as const;
export const SITE_MORE = ['intake', 'forms', 'lifecycle', 'files', 'settings'] as const;
export const SITE_TABS = [...SITE_SECTIONS, ...SITE_MORE] as const;
export const LEGACY_TABS: Readonly<Record<string, SiteTab>> = {
  devices: 'technical',
  network: 'technical',
  installers: 'technical',
  actions: 'open',
  timeline: 'discussion',
};
export type SiteTab = (typeof SITE_TABS)[number];

const DAY = 86_400_000;

/** Switches with at least one offline device (devices without a switch are not counted). */
const switchesWithOffline = (devices: SiteDevice[]) =>
  new Set(devices.filter((d) => d.platformStatus === 'offline' && d.switchName).map((d) => d.switchName))
    .size;

function Tile(props: { siteId: string; tab: SiteTab; label: string; value: string; note: ReactNode }) {
  return (
    <Link to="/sites/$siteId/$tab" params={{ siteId: props.siteId, tab: props.tab }} className="ocs-tile">
      <div className="ocs-tile__label">{props.label}</div>
      <div className="ocs-tile__value">{props.value}</div>
      <div className="ocs-tile__note">{props.note}</div>
    </Link>
  );
}

export function SiteOverview(props: { site: SiteSummary; feed: FeedItem[]; now?: Date }) {
  const { t } = useI18n();
  const [devices, setDevices] = useState<SiteDevice[] | undefined>(undefined);
  const [actions, setActions] = useState<OpenAction[]>([]);
  const [life, setLife] = useState<SiteLifecycle | undefined>(undefined);
  const [cases, setCases] = useState<CaseRow[]>([]);
  const [planned, setPlanned] = useState<number | null | undefined>(undefined);
  useEffect(() => {
    loadCases().then(
      (all) => {
        setCases(openCasesOf(all, props.site.id));
      },
      () => {
        setCases([]);
      },
    );
    loadProposal(props.site.id).then(
      (p) => {
        setPlanned(p ? (p.active?.sensors ?? null) : undefined);
      },
      () => {
        setPlanned(undefined);
      },
    );
    loadLifecycle(props.site.id).then(setLife, () => {
      setLife(undefined);
    });
    loadSiteDevices(props.site.id).then(setDevices, () => {
      setDevices(undefined);
    });
    loadSiteActions(props.site.id).then(setActions, () => {
      setActions([]);
    });
  }, [props.site.id]);

  const now = (props.now ?? new Date()).getTime();
  const offline = devices?.filter((d) => d.platformStatus === 'offline') ?? [];
  const overDay = offline.filter((d) => d.offlineSince !== null && now - Date.parse(d.offlineSince) > DAY);
  const withIssues = devices?.filter((d) => d.firmwareIssues.length > 0).length ?? 0;
  const visit = props.feed.find((f) => f.kind === 'visit');
  const coverage = typeof visit?.detail.coverage === 'string' ? visit.detail.coverage : null;
  const id = props.site.id;
  /** E3: the last step recorded (base step or gate) and the gate to pass next. */
  const stepName = (key: string) => {
    const base = STEP_LABELS[key];
    return life?.gates.find((g) => g.key === key)?.name ?? (base ? t(base) : key);
  };
  const nextGate = life?.gates.find((g) => g.status === 'current');
  return (
    <div className="ocs-tiles">
      <Tile
        siteId={id}
        tab="lifecycle"
        label={t('site.tile.stage')}
        value={life ? (life.stage ? stepName(life.stage) : t('site.tile.notStarted')) : '—'}
        note={
          life ? (
            <>
              {nextGate ? t('site.tile.nextGate', { gate: nextGate.name }) : t('site.tile.noGate')}
              {life.plannedInstallationDate
                ? ` · ${t('site.tile.installOn', { date: life.plannedInstallationDate })}`
                : null}
              {life.readinessAtRisk ? (
                <>
                  {' '}
                  · {t('lifecycle.readinessAtRisk')} <StatusChip tone="escalated" />
                </>
              ) : null}
            </>
          ) : (
            t('site.tile.noAccess')
          )
        }
      />
      <Tile
        siteId={id}
        tab="technical"
        label={t('site.tile.devices')}
        value={devices ? String(devices.length) : '—'}
        note={
          devices ? (
            <>
              {t('site.tile.devicesNote', { offline: String(offline.length) })}
              {withIssues > 0 ? <> · {t('site.tile.firmwareIssues', { count: String(withIssues) })}</> : null}
              {overDay.length > 0 ? (
                <>
                  {' '}
                  · {t('site.tile.overDay', { count: String(overDay.length) })}{' '}
                  <StatusChip tone="escalated" />
                </>
              ) : null}
            </>
          ) : (
            t('site.tile.noAccess')
          )
        }
      />
      {devices?.some((d) => d.switchName) ? (
        <Tile
          siteId={id}
          tab="technical"
          label={t('site.tile.network')}
          value={String(switchesWithOffline(devices))}
          note={t('site.tile.networkNote')}
        />
      ) : null}
      <Tile
        siteId={id}
        tab="open"
        label={t('site.tile.actions')}
        value={String(actions.length)}
        note={t('site.tile.actionsNote', { overdue: String(actions.filter((a) => a.overdue).length) })}
      />
      {planned !== undefined ? (
        <Tile
          siteId={id}
          tab="technical"
          label={t('site.tile.plan')}
          value={planned === null ? '—' : String(planned)}
          note={t(planned === null ? 'site.tile.planNone' : 'site.tile.planNote')}
        />
      ) : null}
      <Tile
        siteId={id}
        tab="open"
        label={t('site.tile.cases')}
        value={String(cases.length)}
        note={t('site.tile.casesNote', { p0: String(cases.filter((c) => c.priority === 'P0').length) })}
      />
      <Tile
        siteId={id}
        tab="discussion"
        label={t('site.tile.lastVisit')}
        value={visit ? visit.at.slice(0, 10) : '—'}
        note={coverage ? t('site.coverage', { coverage }) : t('site.tile.noVisit')}
      />
      <Tile
        siteId={id}
        tab="settings"
        label={t('site.tile.alerts')}
        value={props.site.deviceAlertsEnabled ? t('site.tile.on') : t('site.tile.off')}
        note={props.site.platformRef ? t('site.tile.linked') : t('site.tile.notLinked')}
      />
    </div>
  );
}
