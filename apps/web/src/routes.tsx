// Routes. Every screen inside the shell needs a signed-in user with MFA set up; the sign-in screens do not.
import { parsePlainSearch, stringifyPlainSearch } from './plain-search.ts';
import {
  createRootRoute,
  createRoute,
  createRouter,
  Link,
  Navigate,
  Outlet,
  redirect,
  useRouterState,
  type RouteComponent,
} from '@tanstack/react-router';
import { AppShell, type LinkRenderer, type NavItem } from '@ocs/ui';
import { BASE_PATH } from './base-path.ts';
import { loadSession, type Me } from './api.ts';
import { AcceptInvitationPage } from './pages/accept-invitation.tsx';
import { AccessClosedPage, PartnerCabinet } from './pages/partner-cabinet.tsx';
import { HomePage, NotYetPage } from './pages/home.tsx';
import { MarketPage } from './pages/market.tsx';
import { LoginPage } from './pages/login.tsx';
import { OAuthConsentPage } from './pages/oauth-consent.tsx';
import { SetupMfaPage } from './pages/setup-mfa.tsx';
import { ActionsPage } from './pages/actions.tsx';
import { DeviceLogPage } from './pages/device-log.tsx';
import { SitePage } from './pages/site.tsx';
import { LEGACY_TABS, SITE_TABS, type SiteTab } from './pages/site-overview.tsx';
import { AdminPage } from './pages/admin.tsx';
import { IntakeRegisterPage } from './pages/intake-register.tsx';
import { AgentsPage } from './pages/agents.tsx';
import { CommercialPage } from './pages/commercial.tsx';
import { ProjectsPage } from './pages/projects.tsx';
import { InstallationSchedulePage } from './pages/installation-schedule.tsx';
import { DeviceCheckPage } from './pages/device-check.tsx';
import { TeamFiguresPage } from './pages/team-figures.tsx';
import { WeeklyReportPage } from './pages/weekly-report.tsx';
import { CountryCompliancePage } from './pages/country-compliance.tsx';
import { ClientQuotationDocumentPage } from './pages/client-quotation-document.tsx';
import { ClientQuotationsPage } from './pages/client-quotations.tsx';
import { InstallerPageScreen } from './pages/installer-page.tsx';
import { InstallationCostsPage } from './pages/installation-costs.tsx';
import { HandoverDocumentPage } from './pages/handover-document.tsx';
import { AccuracyReportPage } from './pages/accuracy-report.tsx';
import { SubmissionDocumentPage } from './pages/submission-document.tsx';
import { TicketsPage } from './pages/tickets.tsx';
import { CaseMailPage } from './pages/case-mail.tsx';
import { CasesPage } from './pages/cases.tsx';
import { GuidePage } from './pages/guide.tsx';
import { KnowledgePage } from './pages/knowledge.tsx';
import { WikiArticlePage, WikiPage } from './pages/wiki.tsx';
import { LiveChangesPage } from './pages/live-changes.tsx';
import { InstallersPage } from './pages/installers.tsx';
import { ShipmentsPage } from './pages/shipments.tsx';
import { BlockersPage } from './pages/blockers.tsx';
import { ClientOverviewPage } from './pages/client-overview.tsx';
import { CompanyFeedPage } from './pages/company-feed.tsx';
import { ProposalsPage } from './pages/proposals.tsx';
import { UserMenu } from './user-menu.tsx';
import { useNavCounts } from './nav-counts.ts';
import { GlobalSearch } from './global-search.tsx';
// gen:screen-imports

/** Navigation (interface revision, Vlad 21 Dec): one item per area, no copies, no empty screens. Projects holds the
 *  client summary and the tracker (was Portfolio, Projects, Sites); Commercial and Reports hold their screens as tabs
 *  (SectionTabs); Quotation settings is on Admin; AI agents, passkey and sign out are under the person's name. Old
 *  addresses still work. Client portal, Partner app and Knowledge return with their epics. */
// Today = Home, Actions and Blockers as tabs (Vlad, 22 Dec).
const NAV: readonly (Omit<NavItem, 'active'> & { also?: readonly string[] })[] = [
  { label: 'nav.today', href: '/', also: ['/actions', '/blockers'] },
  { label: 'nav.projects', href: '/projects', also: ['/portfolio', '/sites'] },
  { label: 'schedule.title', href: '/installation-schedule' },
  { label: 'nav.proposals', href: '/proposals' },
  { label: 'nav.cases', href: '/cases', also: ['/case-mail', '/tickets', '/live-changes', '/team-figures'] },
  {
    label: 'nav.commercial',
    href: '/commercial',
    also: [
      '/client-quotations',
      '/country-compliance',
      '/installation-costs',
      '/shipments',
      '/device-check',
      '/installers',
      '/installer-stock',
      '/installer-terms',
    ],
  },
  {
    label: 'nav.reports',
    href: '/weekly-report',
    also: ['/client-overview', '/company-feed', '/intake-register'],
  },
  { label: 'nav.knowledge', href: '/knowledge', also: ['/capabilities'] },
  { label: 'nav.guide', href: '/guide' },
  { label: 'nav.admin', href: '/admin', also: ['/quotation-settings'] },
];

/** D-96: who writes the wiki; the server checks again. */
const mayWrite = (roles: readonly string[]) => ['director', 'pm', 'rnd'].some((r) => roles.includes(r));

/** Old addresses of the store lists (bookmarks, links in mail) open Projects. */
function ToProjects() {
  return <Navigate to="/projects" replace />;
}

/** Screens built so far, by path (`pnpm gen:screen` adds entries). Other NAV entries show NotYetPage. */
const SCREENS: Record<string, RouteComponent> = {
  '/portfolio': ToProjects,
  '/actions': ActionsPage,
  '/sites': ToProjects,
  '/admin': AdminPage,
  '/intake-register': IntakeRegisterPage,
  '/agents': AgentsPage,
  '/commercial': CommercialPage,
  '/projects': function ProjectsScreen() {
    return <ProjectsPage roles={useMe().roles} />;
  },
  '/installation-schedule': InstallationSchedulePage,
  '/weekly-report': WeeklyReportPage,
  '/country-compliance': CountryCompliancePage,
  '/client-quotations': ClientQuotationsPage,
  '/installation-costs': InstallationCostsPage,
  '/quotation-settings': () => <Navigate to="/admin" replace />,
  '/cases': CasesPage,
  '/case-mail': CaseMailPage,
  '/tickets': function TicketsScreen() {
    const me = useMe();
    return <TicketsPage userId={me.id} roles={me.roles} />;
  },
  '/knowledge': function WikiScreen() {
    return <WikiPage canWrite={mayWrite(useMe().roles)} />;
  },
  '/capabilities': function KnowledgeScreen() {
    return <KnowledgePage canRecord={useMe().roles.some((r) => r === 'director' || r === 'rnd')} />;
  },
  '/guide': () => <GuidePage />,
  '/live-changes': LiveChangesPage,
  '/team-figures': TeamFiguresPage,
  '/shipments': ShipmentsPage,
  '/device-check': DeviceCheckPage,
  '/installers': InstallersPage,
  // The two pages it was before.
  '/installer-stock': () => <Navigate to="/installers" replace />,
  '/installer-terms': () => <Navigate to="/installers" replace />,
  '/blockers': function Blockers() {
    return <BlockersPage userId={useMe().id} />;
  },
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
    if (session.state === 'closed') throw redirect({ to: '/not-open' });
    return { me: session.me };
  },
});

/** The signed-in user from beforeLoad; typed explicitly because the router's registered type is circular. */
const useMe = (): Me => shellRoute.useRouteContext({ select: (ctx: { me: Me }) => ctx.me });

function Shell() {
  const me = useMe();
  const path = useRouterState({ select: (s) => s.location.pathname });
  const counts = useNavCounts(path, me.id);
  return (
    <AppShell
      nav={NAV.map(({ also, ...n }) => ({
        ...n,
        ...(n.href === '/' ? { count: counts.late, alert: true } : {}),
        ...(n.href === '/proposals' ? { count: counts.proposals } : {}),
        ...(n.href === '/cases' ? { count: counts.cases } : {}),
        active: [n.href, ...(also ?? [])].some((h) => h === path || (h !== '/' && path.startsWith(`${h}/`))),
      }))}
      user={{ name: me.name, roles: me.roles }}
      userMenu={<UserMenu />}
      search={<GlobalSearch />}
      renderLink={routerLink}
    >
      <Outlet />
    </AppShell>
  );
}
/** Who is no staff never enters the shell, whatever the address (PC AC1). */
function Entry() {
  const me = useMe();
  if (me.kind === 'staff') return <Shell />;
  return <PartnerCabinet name={me.name} />;
}
shellRoute.update({ component: Entry });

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

/** D-76: one device of a store, by its serial number: its log with photos, and its accuracy tests. */
const deviceRoute = createRoute({
  getParentRoute: () => shellRoute,
  path: '/sites/$siteId/devices/$sn',
  component: function DeviceScreen() {
    const p = deviceRoute.useParams({ select: (x: { siteId: string; sn: string }) => x });
    const canWrite = useMe().roles.some((r) => r === 'director' || r === 'pm' || r === 'rnd');
    return <DeviceLogPage siteId={p.siteId} sn={p.sn} canWrite={canWrite} />;
  },
});

/** E15 AC3: one client quotation as a document. */
const quotationRoute = createRoute({
  getParentRoute: () => shellRoute,
  path: '/client-quotations/$quotationId',
  component: function QuotationScreen() {
    const id = quotationRoute.useParams({ select: (p: { quotationId: string }) => p.quotationId });
    return <ClientQuotationDocumentPage quotationId={id} />;
  },
});

/** E12 AC2: the installer's site page as a document. */
const installerPageRoute = createRoute({
  getParentRoute: () => shellRoute,
  path: '/installer-page/$siteId',
  component: function InstallerPageRoute() {
    const id = installerPageRoute.useParams({ select: (p: { siteId: string }) => p.siteId });
    return <InstallerPageScreen siteId={id} />;
  },
});

const handoverDocumentRoute = createRoute({
  getParentRoute: () => shellRoute,
  path: '/handover-document/$siteId',
  component: function HandoverDocumentScreen() {
    return <HandoverDocumentPage {...handoverDocumentRoute.useParams()} />;
  },
});
const accuracyReportRoute = createRoute({
  getParentRoute: () => shellRoute,
  path: '/accuracy-report/$siteId',
  component: function HandoverDocumentScreen() {
    return <AccuracyReportPage {...accuracyReportRoute.useParams()} />;
  },
});

const submissionRoute = createRoute({
  getParentRoute: () => shellRoute,
  path: '/submissions/$requestId/$revision',
  component: function SubmissionScreen() {
    return <SubmissionDocumentPage {...submissionRoute.useParams()} />;
  },
});

const guideRoute = createRoute({
  getParentRoute: () => shellRoute,
  path: '/guide/$chapter',
  component: function GuideChapter() {
    const chapter = guideRoute.useParams({ select: (p: { chapter: string }) => p.chapter });
    return <GuidePage chapter={chapter} />;
  },
});

const wikiRoute = createRoute({
  getParentRoute: () => shellRoute,
  path: '/knowledge/w/$title',
  component: function WikiArticleScreen() {
    const title = wikiRoute.useParams({ select: (p: { title: string }) => p.title });
    return <WikiArticlePage key={title} title={title} canWrite={mayWrite(useMe().roles)} />;
  },
});

const notYetRoutes = NAV.filter((n) => n.href !== '/' && !(n.href in SCREENS)).map((n) =>
  createRoute({ getParentRoute: () => shellRoute, path: n.href, component: NotYetPage }),
);

const routeTree = rootRoute.addChildren([
  shellRoute.addChildren([
    homeRoute,
    siteRoute,
    siteTabRoute,
    deviceRoute,
    quotationRoute,
    installerPageRoute,

    submissionRoute,
    handoverDocumentRoute,
    accuracyReportRoute,
    guideRoute,
    wikiRoute,
    ...screenRoutes,
    ...notYetRoutes,
  ]),
  createRoute({ getParentRoute: () => rootRoute, path: '/login', component: LoginPage }),
  // D-33: an AI client asks to act for the signed-in person (OAuth consent, apps/mcp).
  createRoute({ getParentRoute: () => rootRoute, path: '/oauth/consent', component: OAuthConsentPage }),
  createRoute({
    getParentRoute: () => rootRoute,
    path: '/accept-invitation',
    component: AcceptInvitationPage,
  }),
  // MI-5: the market's own page, from its link; it never enters the shell.
  createRoute({ getParentRoute: () => rootRoute, path: '/market', component: MarketPage }),
  createRoute({ getParentRoute: () => rootRoute, path: '/setup-mfa', component: SetupMfaPage }),
  createRoute({ getParentRoute: () => rootRoute, path: '/not-open', component: AccessClosedPage }),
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
