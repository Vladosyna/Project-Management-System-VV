// Interface revision (Vlad, 21 Dec): one menu item per area; the screens of an area are tabs on top of each of them.
import { Link, useRouterState } from '@tanstack/react-router';
import { useI18n } from '@ocs/ui';
import type { MessageKey } from '@ocs/i18n';

export interface SectionTab {
  readonly href: string;
  readonly label: MessageKey;
}

/** Today (Vlad, 22 Dec): my work, the team's actions, everything that blocks a project. */
export const TODAY_TABS: readonly SectionTab[] = [
  { href: '/', label: 'today.tab.mine' },
  { href: '/actions', label: 'today.tab.team' },
  { href: '/blockers', label: 'nav.blockers' },
];
export const COMMERCIAL_TABS: readonly SectionTab[] = [
  { href: '/commercial', label: 'section.commercial.overview' },
  { href: '/client-quotations', label: 'clientQuotes.title' },
  { href: '/country-compliance', label: 'section.commercial.country' },
  { href: '/installation-costs', label: 'section.commercial.installation' },
  { href: '/shipments', label: 'nav.shipments' },
  { href: '/device-check', label: 'deviceCheck.title' },
  { href: '/installer-stock', label: 'installerStock.title' },
  { href: '/installer-terms', label: 'installerTerms.title' },
];
/** Our cases, and the tickets of the platform's ticket centre (D-65). */
export const CASE_TABS: readonly SectionTab[] = [
  { href: '/cases', label: 'nav.cases' },
  { href: '/case-mail', label: 'caseMail.title' },
  { href: '/tickets', label: 'nav.tickets' },
  { href: '/live-changes', label: 'liveChanges.title' },
  { href: '/team-figures', label: 'teamFigures.title' },
];
export const REPORT_TABS: readonly SectionTab[] = [
  { href: '/weekly-report', label: 'nav.weeklyReport' },
  { href: '/client-overview', label: 'section.reports.clientOverview' },
  { href: '/company-feed', label: 'nav.companyFeed' },
  { href: '/intake-register', label: 'nav.intakeRegister' },
];

export function SectionTabs(props: {
  tabs: readonly SectionTab[];
  section: 'today' | 'commercial' | 'reports' | 'cases';
}) {
  const { t } = useI18n();
  const path = useRouterState({ select: (s) => s.location.pathname });
  return (
    <nav aria-label={t(`section.${props.section}`)} className="ocs-tabs">
      {props.tabs.map((tab) => (
        <Link
          key={tab.href}
          to={tab.href}
          className="ocs-tabs__tab"
          aria-current={path.endsWith(tab.href) ? 'page' : undefined}
        >
          {t(tab.label)}
        </Link>
      ))}
    </nav>
  );
}
