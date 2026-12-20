// Routes. Every screen inside the shell needs a signed-in user with MFA set up; the sign-in screens do not.
import { parsePlainSearch, stringifyPlainSearch } from './plain-search.ts';
import {
  createRootRoute,
  createRoute,
  createRouter,
  Link,
  Outlet,
  redirect,
  useRouterState,
  type RouteComponent,
} from '@tanstack/react-router';
import { AppShell, type LinkRenderer, type NavItem } from '@ocs/ui';
import { BASE_PATH } from './base-path.ts';
import { loadSession, type Me } from './api.ts';
import { AcceptInvitationPage } from './pages/accept-invitation.tsx';
import { HomePage, NotYetPage } from './pages/home.tsx';
import { LoginPage } from './pages/login.tsx';
import { OAuthConsentPage } from './pages/oauth-consent.tsx';
import { SetupMfaPage } from './pages/setup-mfa.tsx';
import { PortfolioPage } from './pages/portfolio.tsx';
import { ActionsPage } from './pages/actions.tsx';
import { SitePage } from './pages/site.tsx';
import { LEGACY_TABS, SITE_TABS, type SiteTab } from './pages/site-overview.tsx';
import { SitesPage } from './pages/sites.tsx';
import { AdminPage } from './pages/admin.tsx';
import { IntakeRegisterPage } from './pages/intake-register.tsx';
import { AgentsPage } from './pages/agents.tsx';
import { CommercialPage } from './pages/commercial.tsx';
import { ProjectsPage } from './pages/projects.tsx';
import { InstallationSchedulePage } from './pages/installation-schedule.tsx';
import { WeeklyReportPage } from './pages/weekly-report.tsx';
import { CountryCompliancePage } from './pages/country-compliance.tsx';
import { InstallationCostsPage } from './pages/installation-costs.tsx';
import { QuotationSettingsPage } from './pages/quotation-settings.tsx';
import { CasesPage } from './pages/cases.tsx';
import { ShipmentsPage } from './pages/shipments.tsx';
import { BlockersPage } from './pages/blockers.tsx';
import { ClientOverviewPage } from './pages/client-overview.tsx';
import { CompanyFeedPage } from './pages/company-feed.tsx';
import { ProposalsPage } from './pages/proposals.tsx';
// gen:screen-imports

/** Navigation, grouped by purpose (Vlad, 7 Dec): Home on top, then Projects, Daily work, Commercial & logistics,
 *  Clients & partners, Knowledge & settings. Company feed: D-57 (1); weekly report: E11 AC1; intake register: E2 AC6;
 *  blockers: Vlad 30 Nov; shipments: E14; quotation settings: E15 AC1; AI agents: D-33. */
const NAV: readonly Omit<NavItem, 'active'>[] = [
  { label: 'nav.home', href: '/' },
  { label: 'nav.portfolio', href: '/portfolio', group: 'nav.group.projects' },
  { label: 'nav.projects', href: '/projects', group: 'nav.group.projects' },
  { label: 'schedule.title', href: '/installation-schedule', group: 'nav.group.projects' },
  { label: 'nav.sites', href: '/sites', group: 'nav.group.projects' },
  { label: 'nav.intakeRegister', href: '/intake-register', group: 'nav.group.projects' },
  { label: 'nav.weeklyReport', href: '/weekly-report', group: 'nav.group.projects' },
  { label: 'nav.actions', href: '/actions', group: 'nav.group.work' },
  { label: 'nav.blockers', href: '/blockers', group: 'nav.group.work' },
  { label: 'nav.proposals', href: '/proposals', group: 'nav.group.work' },
  { label: 'nav.cases', href: '/cases', group: 'nav.group.work' },
  { label: 'nav.companyFeed', href: '/company-feed', group: 'nav.group.work' },
  { label: 'nav.commercial', href: '/commercial', group: 'nav.group.commercial' },
  { label: 'nav.quotationSettings', href: '/quotation-settings', group: 'nav.group.commercial' },
  { label: 'nav.shipments', href: '/shipments', group: 'nav.group.commercial' },
  { label: 'nav.clientPortal', href: '/client-portal', group: 'nav.group.external' },
  { label: 'nav.partnerApp', href: '/partner-app', group: 'nav.group.external' },
  { label: 'nav.knowledge', href: '/knowledge', group: 'nav.group.system' },
  { label: 'nav.agents', href: '/agents', group: 'nav.group.system' },
  { label: 'nav.admin', href: '/admin', group: 'nav.group.system' },
];

/** Screens built so far, by path (`pnpm gen:screen` adds entries). Other NAV entries show NotYetPage. */
const SCREENS: Record<string, RouteComponent> = {
  '/portfolio': PortfolioPage,
  '/actions': ActionsPage,
  '/sites': SitesPage,
  '/admin': AdminPage,
  '/intake-register': IntakeRegisterPage,
  '/agents': AgentsPage,
  '/commercial': CommercialPage,
  '/projects': ProjectsPage,
  '/installation-schedule': InstallationSchedulePage,
  '/weekly-report': WeeklyReportPage,
  '/country-compliance': CountryCompliancePage,
  '/installation-costs': InstallationCostsPage,
  '/quotation-settings': QuotationSettingsPage,
  '/cases': CasesPage,
  '/shipments': ShipmentsPage,
  '/blockers': BlockersPage,
  '/client-overview': ClientOverviewPage,
  '/company-feed': CompanyFeedPage,
  '/proposals': ProposalsPage,
  // gen:screens
};

const routerLink: LinkRenderer = ({ href, className, current, children }) => (
  <Link to={href} className={className} aria-current={current ? 'page' : undefined}>
    {children}
  </Link>
);

const rootRoute = createRootRoute({ component: Outlet });

const shellRoute = createRoute({
  getParentRoute: () => rootRoute,
  id: 'shell',
  beforeLoad: async () => {
    const session = await loadSession();
    if (session.state === 'signed-out') throw redirect({ to: '/login' });
    if (session.state === 'mfa-required') throw redirect({ to: '/setup-mfa' });
    return { me: session.me };
  },
});

/** The signed-in user from beforeLoad; typed explicitly because the router's registered type is circular. */
const useMe = (): Me => shellRoute.useRouteContext({ select: (ctx: { me: Me }) => ctx.me });

function Shell() {
  const me = useMe();
  const path = useRouterState({ select: (s) => s.location.pathname });
  return (
    <AppShell
      nav={NAV.map((n) => ({
        ...n,
        active: n.href === path || (n.href !== '/' && path.startsWith(`${n.href}/`)),
      }))}
      user={{ name: me.name, roles: me.roles }}
      renderLink={routerLink}
    >
      <Outlet />
    </AppShell>
  );
}
shellRoute.update({ component: Shell });

function Home() {
  const me = useMe();
  return <HomePage me={me} />;
}
const homeRoute = createRoute({ getParentRoute: () => shellRoute, path: '/', component: Home });

const screenRoutes = Object.entries(SCREENS).map(([path, component]) =>
  createRoute({ getParentRoute: () => shellRoute, path, component }),
);

/** One project/site (E1, E5): the Site mockup. Not a NAV entry; opened from the Sites list. */
const siteRoute = createRoute({
  getParentRoute: () => shellRoute,
  path: '/sites/$siteId',
  component: function Site() {
    // Typed via select: the router's registered type is circular here (as for useMe above).
    const siteId = siteRoute.useParams({ select: (p: { siteId: string }) => p.siteId });
    return <SitePage siteId={siteId} roles={useMe().roles} />;
  },
});

/** One tab of a project/site: devices, actions, timeline, settings (Vlad, 13 Nov: overview, then drill down). */
const siteTabRoute = createRoute({
  getParentRoute: () => shellRoute,
  path: '/sites/$siteId/$tab',
  component: function SiteTabPage() {
    const p = siteTabRoute.useParams({ select: (x: { siteId: string; tab: string }) => x });
    const tab = (SITE_TABS as readonly string[]).includes(p.tab)
      ? (p.tab as SiteTab)
      : (LEGACY_TABS[p.tab] ?? 'overview');
    return <SitePage siteId={p.siteId} tab={tab} roles={useMe().roles} />;
  },
});

const notYetRoutes = NAV.filter((n) => n.href !== '/' && !(n.href in SCREENS)).map((n) =>
  createRoute({ getParentRoute: () => shellRoute, path: n.href, component: NotYetPage }),
);

const routeTree = rootRoute.addChildren([
  shellRoute.addChildren([homeRoute, siteRoute, siteTabRoute, ...screenRoutes, ...notYetRoutes]),
  createRoute({ getParentRoute: () => rootRoute, path: '/login', component: LoginPage }),
  // D-33: an AI client asks to act for the signed-in person (OAuth consent, apps/mcp).
  createRoute({ getParentRoute: () => rootRoute, path: '/oauth/consent', component: OAuthConsentPage }),
  createRoute({
    getParentRoute: () => rootRoute,
    path: '/accept-invitation',
    component: AcceptInvitationPage,
  }),
  createRoute({ getParentRoute: () => rootRoute, path: '/setup-mfa', component: SetupMfaPage }),
]);

export const router = createRouter({
  routeTree,
  // Sub-path deployment: every route lives under the build's base path (empty at the root).
  ...(BASE_PATH === '' ? {} : { basepath: BASE_PATH }),
  parseSearch: parsePlainSearch,
  stringifySearch: stringifyPlainSearch,
});

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router;
  }
}
