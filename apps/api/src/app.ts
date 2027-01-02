// HTTP API (ADR-001 P-03). Thin: session → actor → core command/query → JSON. No business logic here.
import { bodyLimit } from 'hono/body-limit';
import { Hono, type Context } from 'hono';
import type { Actor } from '@ocs/contracts';
import {
  assignRoles,
  createAgentToken,
  inviteUser,
  me,
  myAgentTokens,
  endAccess,
  resetAccess,
  restoreAccess,
  revokeAgentToken,
  setupAgentResource,
  userList,
  invitePartnerUser,
} from '@ocs/core/identity';
import { dingtalkLinks, linkDingtalk } from '@ocs/core/notifications';
import {
  authoriseConditionalStart,
  decideDispute,
  decideIntake,
  raiseDispute,
  handoverCardView,
  handoverNeeded,
  setHandoverNeeded,
  intakeRegister,
  saveHandoverCard,
  submitHandoverCard,
  addRestrictedNote,
  archiveRestrictedNote,
  restrictedNotes,
} from '@ocs/core/intake';
import {
  accuracy,
  archiveFirmwareIssue,
  archiveTest,
  capabilities,
  network,
  saveNetwork,
  setClientNetwork,
  recordCapability,
  withdrawCapability,
  confirmLiveChange,
  executeLiveChange,
  giveChangeNotice,
  liveChanges,
  planLiveChange,
  withdrawLiveChange,
  addDeviceRecord,
  deviceLog,
  recordAccuracyTest,
  importAccuracyTests,
  setPointOut,
  takeBackDeviceRecord,
  recordFirmwareIssue,
  registerDevice,
  setAccuracyThreshold,
  checkDeviceImport,
  importDevices,
  setVersions,
  siteDevices,
  deviceGapsOfStores,
  planZone,
  withdrawZone,
} from '@ocs/core/devices';
import {
  archiveArticle,
  article,
  articles,
  saveArticle,
  wikiPicture,
  wikiPicturePolicy,
} from '@ocs/core/knowledge';
import {
  archiveGateTemplate,
  gateTemplates,
  agreeInstallation,
  completeCalibration,
  openCalibrationAccess,
  calibrationQueue,
  requestCalibration,
  siteCalibration,
  withdrawCalibration,
  installationSchedules,
  publicHolidays,
  archiveInstallationPoint,
  installAtPoint,
  installationPoints,
  installerReadings,
  refuseReading,
  saveInstallationPoint,
  planInstallation,
  programmeTracker,
  recordStoreFact,
  settleStoreFact,
  storeFacts,
  correctStep,
  recordStep,
  saveGateTemplate,
  saveInstallationSchedule,
  siteLifecycle,
  visitNotice,
  weeklyReport,
} from '@ocs/core/lifecycle';
import {
  closeCase,
  setCaseStatus,
  addCaseComment,
  caseDetail,
  caseList,
  teamFigures,
  addWorkItem,
  caseThread,
  caseLetters,
  mailFile,
  mailInbox,
  linkMail,
  dismissMail,
  clientDraft,
  openCase,
  saveCaseFacts,
  setWorkItemEta,
  setWorkItemStatus,
  publishCaseComment,
  setCaseVisibility,
} from '@ocs/core/cases';
import { linkTicket, ticketList, unlinkTicket } from '@ocs/core/tickets';
import {
  checkCodes,
  confirmArrival,
  confirmShipment,
  rejectShipment,
  importDeviceCodes,
  proposeShipment,
  setShipmentDevices,
  setShipmentStores,
  deviceCheck,
  shipmentList,
} from '@ocs/core/shipments';
import {
  approvePoException,
  archiveRecord,
  confirmCountry,
  rejectCountry,
  confirmRecord,
  countryCompliance,
  proposeCountry,
  linkSites,
  unlinkSite,
  poExceptionQuery,
  setWarranty,
  warranty,
  portfolio as commercialPortfolio,
  proposeRecord,
  requestPoException,
  siteCommercial,
  weeklyChanges,
  withdrawPoException,
} from '@ocs/core/commercial';
import {
  createTemplate,
  decideProposal,
  acceptanceCertificateL,
  acceptanceFormS,
  installationChecklist,
  marketInputV2,
  siteCardL,
  siteCardS,
  openProposals,
  openRequest,
  addFormComment,
  requestForm,
  revisionFile,
  marketWorkbook,
  compareWorkbook,
  saveWorkbook,
  reviewRequest,
  decideStore,
  storeProposals,
  saveAnswers,
  setUpField,
  siteForms,
  createMarketLink,
  marketLinks,
  revokeMarketLink,
} from '@ocs/core/forms';
import {
  draftQuotation,
  archiveQuotation,
  markSent,
  quotationDocument,
  quotationList,
  quotationSettings,
  saveConfig,
  savePrice,
  saveProposal,
  saveSitePricing,
  siteProposal,
  storeAmounts,
} from '@ocs/core/quotations';
import {
  checkSupplierInvoice,
  confirmDocument as confirmInstallerDocument,
  rejectDocument as rejectInstallerDocument,
  rejectQuote,
  rejectSupplierInvoice,
  confirmQuote,
  confirmSupplierInvoice,
  createJob,
  marketCosts as installerMarketCosts,
  partners as installerPartners,
  proposeDocument as proposeInstallerDocument,
  proposeQuote,
  recordApproval,
  recordSupplierInvoice,
  requestSupplierPayment,
  setJobStatus,
  siteJobs,
  siteSheet,
  recordStock,
  stock,
  recordTerms,
  archiveChange,
  decideChange,
  recordChange,
  siteChanges,
  terms as installerTerms,
  partnerJobs,
  nameCrew,
  partnerCrew,
  partnerFiles,
  takeBackVisitFile,
  visitFilePolicy,
  partnerPoints,
  partnerStore,
  showStorePage,
  withdrawStorePage,
  recordCrew,
  settleCrewList,
  siteCrews,
  readPoint,
} from '@ocs/core/installers';
import {
  clientList,
  extendSystemAccess,
  recordSystemAccess,
  revokeSystemAccess,
  systemAccessList,
  changeStandard,
  createClient,
  createSite,
  setCalibrationApproval,
  setClientArchived,
  setComplianceScope,
  setDeviceAlerts,
  setSiteStatus,
  siteList,
  assignPartner,
  createPartner,
  setPartnerCountries,
  setPartnerLanguages,
  partnerList,
  createProgramme,
  programmeList,
} from '@ocs/core/org';
import {
  addComment,
  companyFeed,
  decideAiProposal,
  openAiProposals,
  setNextStep,
  assignPm,
  assignPmBulk,
  setExtraPm,
  assignEngineer,
  decide,
  decisions,
  openDecision,
  withdrawDecision,
  openConfirmations,
  search,
  hideFeedItem,
  unhideFeedItem,
  archiveNote,
  projectNotes,
  saveNote,
  commentToAction,
  completeAction,
  createAction,
  openActions,
  projectFeed,
  recordVisit,
  staffList,
  flagLeaver,
  leavers,
  transferOwner,
  withdrawLeaver,
} from '@ocs/core/work';
import { offeredOperations, operationsFor, type Runtime } from '@ocs/core/runtime';
import { oauthProviderAuthServerMetadata } from '@better-auth/oauth-provider';
import { createMcpHttpHandler } from '@ocs/mcp';
import { platformDevices } from './platform-devices.ts';
import type { DingtalkDrive, PlatformStorage, FileScanner, ObjectStore } from '../../worker/src/index.ts';
import { confirmReadings } from './confirm-readings.ts';
import { errorResponse } from './errors.ts';
import { receiveVisitFile } from './market-files.ts';
import type { Mailer } from './mailer.ts';
import { marketRoutes } from './market.ts';
import { receiveFile, receiveWikiPicture, fileResponse } from './files.ts';
import { receiveDhlPush, type DhlHookOptions } from './dhl-hook.ts';
import { readWorkbook, WORKBOOK_BYTES } from './read-workbook.ts';
import { submissionXlsx, workbookXlsx } from './form-file.ts';
import { letterToAction } from './letter-action.ts';
import { draftEml } from './mail-draft.ts';
import { programmeTrackerFile, XLSX_TYPE } from './reports.ts';
import { confirmFile, rejectFile, requestUpload, siteFiles, storedCopy } from '@ocs/core/files';
import { openApiDocument } from './openapi.ts';
import { apiHeaders, limiter, OUTSIDE_WRITES, ownPagesOnly, requestLimits } from './request-limits.ts';
import { createAgentTokenCheck, type IntrospectionClient } from './agent-tokens.ts';

interface Env {
  Variables: { actor: Actor };
}

export interface AppOptions {
  /** D-33: the MCP resource client for token introspection (secret store); without it, userinfo is used. */
  readonly introspection?: IntrospectionClient;
  /** D-46: EU object storage for attached files; without it, uploads answer 503. */
  readonly fileStore?: ObjectStore;
  /** D-97: fetches back a file whose copy left the server. */
  readonly drive?: DingtalkDrive;
  /** 03 §7: the virus scan of files from outside; without it, the market's page takes no files. */
  readonly fileScanner?: FileScanner;
  /** D-77: the platform's shipped devices, read only; without it, the factory list is pasted by hand. */
  readonly platformStorage?: PlatformStorage;
  /** E14: DHL Push webhook; without a token every call is refused (401). */
  readonly dhlHook?: DhlHookOptions;
  /**
   * The URL a person opens, including the public sub-path (OCS_PUBLIC_URL). Links in this file point at pages,
   * not at the auth paths better-auth matches, so they must keep the sub-path even when baseURL is the origin.
   */
  readonly publicUrl?: string;
  /** E7: the address of the case mailbox, in copy on every draft to a client. */
  readonly caseMailbox?: string;
  /** D-73: technical e-mail (registration and access links); without it, the person passes the link on. */
  readonly mailer?: Mailer;
  /** Audit H1: the header with the client address, for the market page's own limits. */
  readonly clientIpHeader?: string | undefined;
}

/** Security review (25 Dec): what an installer's or client's account may call; every other route is for staff. */
const OUTSIDE_ROUTES = ['/api/me', '/api/agents'];
const isOutsideRoute = (path: string) =>
  OUTSIDE_ROUTES.includes(path) || path.startsWith('/api/partner/') || path.startsWith('/api/agents/');

export function createApp(rt: Runtime, options: AppOptions = {}): Hono {
  const app = new Hono();
  // Sub-path deployments: pages live under /ocs, the API and MCP are matched on the origin (see server.ts).
  const publicUrl = (options.publicUrl ?? rt.baseURL).replace(/\/+$/, '');
  app.onError((err, c) => errorResponse(err, c));
  // Security review (25 Dec): secure headers on every answer; no body is read without a size limit.
  app.use('*', apiHeaders());
  app.use('*', requestLimits());
  // D-73: after the command has committed; false when mail is off or refused, and the person passes the link on.
  const mailLink = async (...mail: Parameters<Mailer['sendLink']>) =>
    (await options.mailer?.sendLink(...mail)) ?? false;

  // Health for the deploy script and monitoring: 503 when the database does not answer. /api/auth/ok does not touch
  // the database, so it stayed 200 while nobody could sign in (14 Dec, disk full). No detail: the route is public.
  app.get('/api/health', async (c) => {
    const ok = await rt.databaseReady();
    return c.json({ ok }, ok ? 200 : 503);
  });

  // better-auth: sign-in, sign-out, session, TOTP, passkeys. Direct sign-up is refused (invitation only).
  // Sub-path deployment: the proxy strips the mount (/ocs) but better-auth routes on baseURL's path, which keeps it
  // so that the issuer and OAuth endpoints AI clients see are reachable. Put the mount back; no-op at the root.
  const mount = new URL(rt.baseURL).pathname.replace(/\/+$/, '');
  app.on(['GET', 'POST'], '/api/auth/*', async (c) => {
    // Security review (25 Dec): no AI agent gets a person's access before that person has set up MFA; the web app
    // refuses them the same way (the /api gate below). Without this, a password alone opened MCP and REST.
    if (c.req.method === 'POST' && c.req.path.endsWith('/oauth2/consent')) {
      const session = await rt.auth.api.getSession({ headers: c.req.raw.headers });
      if (session && session.user.twoFactorEnabled !== true) {
        return c.json({ error: 'mfa_required', message: 'Set up two-factor authentication first' }, 403);
      }
    }
    if (!mount) return rt.auth.handler(c.req.raw);
    const url = new URL(c.req.raw.url);
    url.pathname = `${mount}${url.pathname}`;
    return rt.auth.handler(new Request(url, c.req.raw));
  });

  // D-33: MCP for AI clients, OAuth as the person. Discovery first (RFC 9728 / RFC 8414), then the endpoint.
  // baseURL may carry a sub-path (https://host/ocs), so keep it: discovery, the OAuth metadata and the OpenAPI
  // server URL must point at the path the app is actually served from.
  const baseUrl = rt.baseURL.replace(/\/+$/, '');
  const resourceMetadataUrl = `${baseUrl}/.well-known/oauth-protected-resource`;
  const protectedResource = {
    resource: `${baseUrl}/mcp`,
    authorization_servers: [`${baseUrl}/api/auth`],
    bearer_methods_supported: ['header'],
    resource_name: 'OCS',
  };
  app.get('/.well-known/oauth-protected-resource', (c) => c.json(protectedResource));
  const authServerMetadata = oauthProviderAuthServerMetadata(rt.auth);
  app.get('/.well-known/oauth-authorization-server', (c) => authServerMetadata(c.req.raw));
  app.get('/.well-known/oauth-authorization-server/api/auth', (c) => authServerMetadata(c.req.raw));
  // RFC 8414 / 9728 path-inserted forms for a sub-path issuer and resource (/.well-known/…/ocs/…). They live at the
  // host root, so they reach OCS only if the root site forwards them; clients also try the forms above.
  if (mount) {
    app.get(`/.well-known/oauth-authorization-server${mount}/api/auth`, (c) => authServerMetadata(c.req.raw));
    app.get(`/.well-known/oauth-protected-resource${mount}/mcp`, (c) => c.json(protectedResource));
  }
  const agentToken = createAgentTokenCheck(rt, options.introspection);
  const mcp = createMcpHttpHandler({
    kernel: rt.kernel,
    // Active, not revoked, and (with introspection) issued for /mcp; the OAuth provider decides.
    personOf: (token) => agentToken(token, 'mcp', `${baseUrl}/mcp`),
    loadActor: (userId) => rt.identity.loadActor(userId),
    resourceMetadataUrl,
  });
  app.on(['GET', 'POST', 'DELETE'], '/mcp', (c) => mcp(c.req.raw));

  // E14 AC2: DHL Push webhook — no session, authenticated by the hook token only. Never logs the body.
  const dhl = options.dhlHook ?? { token: '', header: 'X-Ocs-Hook-Token' };
  app.post('/api/hooks/dhl', async (c) => {
    const body = await c.req.json<unknown>().catch(() => null);
    const r = await receiveDhlPush(rt.kernel, dhl, c.req.header(dhl.header), body);
    if (r.status !== 401)
      console.log(JSON.stringify({ hook: 'dhl', status: r.status, applied: r.applied, ignored: r.ignored }));
    return c.json(
      r.status === 200 ? { ok: true } : { error: r.status === 401 ? 'unauthorized' : 'upstream' },
      r.status,
    );
  });

  // D-33: REST + OpenAPI from the same registry, for AI platforms without MCP. The catalogue is public; every
  // call needs the person's OAuth token and runs through the kernel as them (source 'api', via 'api').
  app.get('/api/v1/openapi.json', (c) => c.json(openApiDocument(baseUrl, offeredOperations())));
  app.post('/api/v1/:operation', async (c) => {
    const token = /^Bearer\s+(.+)$/i.exec(c.req.header('authorization') ?? '')?.[1]?.trim();
    const agent = token ? await agentToken(token, 'api') : null;
    const person = agent ? await rt.identity.loadActor(agent.userId) : undefined;
    if (!agent || !person) {
      c.header('www-authenticate', `Bearer resource_metadata="${resourceMetadataUrl}"`);
      return c.json({ error: 'unauthorized' }, 401);
    }
    const actor = { ...person, via: agent.via };
    const op = operationsFor(actor).find((o) => o.name === c.req.param('operation'));
    if (!op) return c.json({ error: 'not_found', message: 'No such operation for this person' }, 404);
    const input = await c.req.json<unknown>().catch(() => ({}));
    const result =
      op.operation.kind === 'query'
        ? await rt.kernel.read(op.operation, actor, input)
        : await rt.kernel.execute(op.operation, actor, input, 'api');
    return c.json(result ?? null);
  });

  // MI-5: the market's page; no route at all until its security review (core/permissions MARKET_ACCESS_ENABLED).
  if (rt.marketAccess) {
    const { mailer, clientIpHeader, fileStore: store, fileScanner: scanner } = options;
    const files = store && scanner ? { store, scanner } : undefined;
    app.route('/api/market', marketRoutes({ kernel: rt.kernel, publicUrl, mailer, files, clientIpHeader }));
  }

  const ownPages = ownPagesOnly(new URL(rt.baseURL).origin);
  app.post('/api/invitations/accept', ownPages, async (c) => {
    const { userId, headers } = await rt.identity.acceptInvitation(await c.req.json(), c.req.raw.headers);
    const res = c.json({ userId }, 201);
    for (const cookie of headers.getSetCookie()) res.headers.append('set-cookie', cookie);
    return res;
  });

  // Everything else needs a signed-in, unarchived user with MFA set up.
  const api = new Hono<Env>();
  const allowed = limiter();
  api.use('*', ownPages);
  api.use('*', async (c, next) => {
    const session = await rt.auth.api.getSession({ headers: c.req.raw.headers });
    if (!session) return c.json({ error: 'unauthenticated' }, 401);
    if (session.user.twoFactorEnabled !== true) {
      return c.json({ error: 'mfa_required', message: 'Set up two-factor authentication first' }, 403);
    }
    const actor = await rt.identity.loadActor(session.user.id);
    if (!actor) return c.json({ error: 'unauthenticated' }, 401);
    // Before a route reads a body, a workbook or a file: a person from outside reaches these pages alone. The commands
    // check their rights again.
    if (actor.kind !== 'staff' && !isOutsideRoute(c.req.path)) return c.json({ error: 'forbidden' }, 403);
    if (actor.kind !== 'staff' && c.req.method !== 'GET' && !allowed(actor.id, OUTSIDE_WRITES))
      return c.json({ error: 'too_many' }, 429);
    c.set('actor', actor);
    await next();
    return undefined;
  });

  api.get('/me', async (c) => c.json(await rt.kernel.read(me, c.get('actor'), {})));

  // PC (D-83): the account of an installer's person; no link is issued while external access is closed.
  api.post('/partners/:partnerId/users', async (c) => {
    if (!rt.partnerAccess) return c.json({ error: 'closed' }, 409);
    const input = { ...(await c.req.json<{ email: string }>()), partnerId: c.req.param('partnerId') };
    const { token, ...sent } = await rt.kernel.execute(invitePartnerUser, c.get('actor'), input, 'web');
    const link = `${publicUrl}/accept-invitation#${token}`;
    const emailed = await mailLink('invitation', input.email, link, sent.expiresAt);
    return c.json({ ...sent, link, emailed }, 201);
  });
  api.get('/partner/jobs', async (c) => c.json(await rt.kernel.read(partnerJobs, c.get('actor'), {})));
  api.get('/partner/jobs/:jobId/points', async (c) =>
    c.json(await rt.kernel.read(partnerPoints, c.get('actor'), c.req.param())),
  );
  // E12 AC2: the site page of the store, as a PM showed it.
  api.get('/partner/jobs/:jobId/store', async (c) =>
    c.json(await rt.kernel.read(partnerStore, c.get('actor'), c.req.param())),
  );
  // PC AC2 (D-50): the people the installer sends; a director or PM confirms them.
  api.get('/partner/jobs/:jobId/crew', async (c) =>
    c.json(await rt.kernel.read(partnerCrew, c.get('actor'), c.req.param())),
  );
  api.post('/partner/jobs/:jobId/crew', async (c) => {
    const input = { ...(await c.req.json<Record<string, unknown>>()), ...c.req.param() };
    return c.json(await rt.kernel.execute(nameCrew, c.get('actor'), input, 'web'), 201);
  });
  api.get('/sites/:siteId/installer-crews', async (c) =>
    c.json(await rt.kernel.read(siteCrews, c.get('actor'), c.req.param())),
  );
  // D-101: the PM writes the crew down as the installer gave it.
  api.post('/installer-jobs/:jobId/crew', async (c) => {
    const input = { ...(await c.req.json<Record<string, unknown>>()), ...c.req.param() };
    return c.json(await rt.kernel.execute(recordCrew, c.get('actor'), input, 'web'), 201);
  });
  api.post('/installer-jobs/:jobId/crew/:crewId/settle', async (c) => {
    const input = { ...(await c.req.json<Record<string, unknown>>()), ...c.req.param() };
    return c.json(await rt.kernel.execute(settleCrewList, c.get('actor'), input, 'web'));
  });
  // PC AC4: photos and papers of the visit, scanned for viruses first; without a store and a scanner none are taken.
  const { fileStore: visitStore, fileScanner: visitScanner } = options;
  const visitFiles = visitStore && visitScanner ? { store: visitStore, scanner: visitScanner } : undefined;
  api.get('/partner/jobs/:jobId/files', async (c) =>
    c.json({
      ...(await rt.kernel.read(partnerFiles, c.get('actor'), c.req.param())),
      open: visitFiles !== undefined,
    }),
  );
  api.post(
    '/partner/jobs/:jobId/files',
    bodyLimit({
      maxSize: visitFilePolicy.maxBytes + 64 * 1024,
      onError: (c) => c.json({ error: 'too_big' }, 413),
    }),
    async (c) => {
      if (!visitFiles) return c.json({ error: 'files_off' }, 503);
      const [actor, form] = [c.get('actor'), await c.req.formData()];
      const { status, body } = await receiveVisitFile(
        rt.kernel,
        visitFiles,
        actor,
        c.req.param('jobId'),
        form,
      );
      return c.json(body, status);
    },
  );
  api.post('/partner/jobs/:jobId/files/:fileId/take-back', async (c) =>
    c.json(await rt.kernel.execute(takeBackVisitFile, c.get('actor'), c.req.param(), 'web')),
  );
  // D-81: the label read at a point; the PM confirms it.
  api.post('/partner/jobs/:jobId/points/:pointId/readings', async (c) => {
    const input = { ...(await c.req.json<Record<string, unknown>>()), ...c.req.param() };
    return c.json(await rt.kernel.execute(readPoint, c.get('actor'), input, 'web'), 201);
  });

  api.post('/users/invitations', async (c) => {
    const input = await c.req.json<{ email: string }>();
    const result = await rt.kernel.execute(inviteUser, c.get('actor'), input, 'web');
    // The token travels in the URL fragment, so it never reaches server or proxy logs.
    const link = `${publicUrl}/accept-invitation#${result.token}`;
    const emailed = await mailLink('invitation', input.email, link, result.expiresAt);
    return c.json({ invitationId: result.invitationId, expiresAt: result.expiresAt, link, emailed }, 201);
  });

  // MI-1 (Vlad on #221): a director or the sponsor loads the Market Input template v1 (forms.template.create).
  api.post('/forms/templates/market-input-v1', async (c) =>
    c.json(await rt.kernel.execute(createTemplate, c.get('actor'), marketInputV2, 'web'), 201),
  );
  // D-70: the acceptance checklists, S and L, loaded once like the Market Input template.
  api.post('/forms/templates/acceptance-s', async (c) =>
    c.json(await rt.kernel.execute(createTemplate, c.get('actor'), acceptanceFormS, 'web'), 201),
  );
  // The checklist of an installation day; Vionvision's own, never shown to the market.
  api.post('/forms/templates/installation-checklist', async (c) =>
    c.json(await rt.kernel.execute(createTemplate, c.get('actor'), installationChecklist, 'web'), 201),
  );
  api.post('/forms/templates/acceptance-l', async (c) =>
    c.json(await rt.kernel.execute(createTemplate, c.get('actor'), acceptanceCertificateL, 'web'), 201),
  );
  // SOP-DEL-04 §3: the Site Information Card of a standard and of a large site.
  api.post('/forms/templates/site-card-s', async (c) =>
    c.json(await rt.kernel.execute(createTemplate, c.get('actor'), siteCardS, 'web'), 201),
  );
  api.post('/forms/templates/site-card-l', async (c) =>
    c.json(await rt.kernel.execute(createTemplate, c.get('actor'), siteCardL, 'web'), 201),
  );
  // MI-2 (D-37): a store's Market Input forms for staff — its requests and the templates it can still open; one
  // request with its fields, progress, what is missing and what is TBC; saving answers; opening a request.
  api.get('/sites/:siteId/forms', async (c) =>
    c.json(await rt.kernel.read(siteForms, c.get('actor'), { siteId: c.req.param('siteId') })),
  );
  api.post('/sites/:siteId/forms', async (c) => {
    const input = { ...(await c.req.json<Record<string, unknown>>()), siteId: c.req.param('siteId') };
    return c.json(await rt.kernel.execute(openRequest, c.get('actor'), input, 'web'), 201);
  });
  api.get('/forms/requests/:requestId', async (c) =>
    c.json(await rt.kernel.read(requestForm, c.get('actor'), { requestId: c.req.param('requestId') })),
  );
  // MI-6: one submission, for the page a person prints.
  api.get('/forms/requests/:requestId/revisions/:revision', async (c) =>
    c.json(await rt.kernel.read(revisionFile, c.get('actor'), c.req.param())),
  );
  // MI-6: one submission as an Excel file, for the client's record; a person sends it.
  api.get('/forms/requests/:requestId/revisions/:revision/export.xlsx', async (c) => {
    const submission = await rt.kernel.read(revisionFile, c.get('actor'), c.req.param());
    return c.body(await submissionXlsx(submission), 200, {
      'Content-Type': XLSX_TYPE,
      'Content-Disposition': `attachment; filename="${submission.projectId}-R${String(submission.revision)}.xlsx"`,
    });
  });
  // MI-6: what a whole market has submitted, one row per store.
  api.get('/clients/:clientId/markets/:countryCode/forms.xlsx', async (c) => {
    const book = await rt.kernel.read(marketWorkbook, c.get('actor'), c.req.param());
    const day = new Date().toISOString().slice(0, 10);
    return c.body(await workbookXlsx(book), 200, {
      'Content-Type': XLSX_TYPE,
      'Content-Disposition': `attachment; filename="${book.client}-${book.countryCode}-forms-${day}.xlsx"`,
    });
  });
  // MI-6: a workbook the market returned: what it would change (nothing is stored), then a store's chosen answers.
  api.post(
    '/clients/:clientId/markets/:countryCode/forms/compare',
    bodyLimit({ maxSize: WORKBOOK_BYTES, onError: (c) => c.json({ error: 'too_big' }, 413) }),
    async (c) => {
      const file = (await c.req.formData()).get('file');
      const sheets =
        file instanceof File ? await readWorkbook(new Uint8Array(await file.arrayBuffer())) : undefined;
      if (!sheets) return c.json({ error: 'not_a_workbook' }, 400);
      return c.json(await rt.kernel.read(compareWorkbook, c.get('actor'), { ...c.req.param(), sheets }));
    },
  );
  api.post('/forms/requests/:requestId/workbook', async (c) => {
    const input = { ...(await c.req.json<Record<string, unknown>>()), requestId: c.req.param('requestId') };
    return c.json(await rt.kernel.execute(saveWorkbook, c.get('actor'), input, 'web'));
  });
  // MI-3 (D-56 (2)): an AI agent's open proposed answers on the request, for a person to accept or reject.
  api.get('/forms/requests/:requestId/proposals', async (c) =>
    c.json(await rt.kernel.read(openProposals, c.get('actor'), { requestId: c.req.param('requestId') })),
  );
  // D-56 (2): a person accepts or rejects one of them; a rejection needs a reason (forms.proposal.decide).
  api.post('/forms/proposals/:proposalId/decide', async (c) => {
    const input = { ...(await c.req.json<Record<string, unknown>>()), proposalId: c.req.param('proposalId') };
    return c.json(await rt.kernel.execute(decideProposal, c.get('actor'), input, 'web'));
  });
  // D-37 decision 4, D-70: a director or the sponsor sets a field up for the store or its market (forms.field.setUp).
  api.post('/forms/requests/:requestId/fields', async (c) => {
    const input = { ...(await c.req.json<Record<string, unknown>>()), requestId: c.req.param('requestId') };
    return c.json(await rt.kernel.execute(setUpField, c.get('actor'), input, 'web'));
  });
  api.post('/forms/requests/:requestId/answers', async (c) => {
    const input = { ...(await c.req.json<Record<string, unknown>>()), requestId: c.req.param('requestId') };
    return c.json(await rt.kernel.execute(saveAnswers, c.get('actor'), input, 'web'));
  });
  // MI-6 (D-37 decision 5): accept a submitted form or return it with what to fix; MI-5: a comment to the market.
  api.post('/forms/requests/:requestId/review', async (c) => {
    const input = { ...(await c.req.json<Record<string, unknown>>()), requestId: c.req.param('requestId') };
    return c.json(await rt.kernel.execute(reviewRequest, c.get('actor'), input, 'web'));
  });
  api.post('/forms/requests/:requestId/comments', async (c) => {
    const input = { ...(await c.req.json<Record<string, unknown>>()), requestId: c.req.param('requestId') };
    return c.json(await rt.kernel.execute(addFormComment, c.get('actor'), input, 'web'), 201);
  });
  // MI-5: the stores a market proposed; a person creates one or refuses it.
  api.get('/store-proposals', async (c) => c.json(await rt.kernel.read(storeProposals, c.get('actor'), {})));
  api.post('/store-proposals/:proposalId/decide', async (c) => {
    const input = { ...(await c.req.json<Record<string, unknown>>()), proposalId: c.req.param('proposalId') };
    return c.json(await rt.kernel.execute(decideStore, c.get('actor'), input, 'web'));
  });
  // MI-5 (D-37 decision 1): a market's link. It is returned once, to the person who sends it; none is issued while the
  // market's page is closed (core/permissions MARKET_ACCESS_ENABLED).
  api.get('/clients/:clientId/market-links', async (c) => {
    const links = await rt.kernel.read(marketLinks, c.get('actor'), { clientId: c.req.param('clientId') });
    return c.json({ open: rt.marketAccess, links });
  });
  api.post('/clients/:clientId/market-links', async (c) => {
    if (!rt.marketAccess) return c.json({ error: 'closed' }, 409);
    const input = { ...(await c.req.json<Record<string, unknown>>()), clientId: c.req.param('clientId') };
    const { token, ...link } = await rt.kernel.execute(createMarketLink, c.get('actor'), input, 'web');
    return c.json({ ...link, link: `${publicUrl}/market#${token}` }, 201);
  });
  api.post('/market-links/:linkId/revoke', async (c) => {
    const input = { ...(await c.req.json<Record<string, unknown>>()), linkId: c.req.param('linkId') };
    return c.json(await rt.kernel.execute(revokeMarketLink, c.get('actor'), input, 'web'));
  });
  // E1: what the actor may see of clients and sites (RLS limits the rows).
  api.get('/clients', async (c) => {
    const input = c.req.query('archived') === 'true' ? { archived: true } : {};
    return c.json(await rt.kernel.read(clientList, c.get('actor'), input));
  });
  // D-106: a client leaves the lists with its stores, or comes back.
  api.post('/clients/:clientId/archived', async (c) => {
    const input = { ...(await c.req.json<Record<string, unknown>>()), clientId: c.req.param('clientId') };
    return c.json(await rt.kernel.execute(setClientArchived, c.get('actor'), input, 'web'));
  });
  // E15 AC1 (D-40, D-51): a client's quotation settings per country; directors, the sponsor and finance save them.
  api.get('/clients/:clientId/quotation-settings', async (c) =>
    c.json(await rt.kernel.read(quotationSettings, c.get('actor'), { clientId: c.req.param('clientId') })),
  );
  api.post('/clients/:clientId/quotation-settings', async (c) => {
    const body = await c.req.json<Record<string, unknown>>();
    const input = { ...body, clientId: c.req.param('clientId') };
    return c.json(await rt.kernel.execute(saveConfig, c.get('actor'), input, 'web'), 201);
  });
  // D-40: a sensor model's unit price for the client in one currency (replaces the active price).
  api.post('/clients/:clientId/prices', async (c) => {
    const input = { ...(await c.req.json<Record<string, unknown>>()), clientId: c.req.param('clientId') };
    return c.json(await rt.kernel.execute(savePrice, c.get('actor'), input, 'web'), 201);
  });
  api.get('/sites', async (c) => {
    const clientId = c.req.query('clientId');
    return c.json(await rt.kernel.read(siteList, c.get('actor'), clientId ? { clientId } : {}));
  });

  // E5: open actions, all or the actor's own (?mine=true), optionally of one project (?siteId=).
  api.get('/actions', async (c) => {
    const siteId = c.req.query('siteId');
    const mine = c.req.query('mine') === 'true';
    return c.json(await rt.kernel.read(openActions, c.get('actor'), { ...(siteId ? { siteId } : {}), mine }));
  });

  // E5 AC4: a project's feed, newest first, source on every item (?cursor= the previous page's nextCursor).
  api.get('/sites/:siteId/feed', async (c) => {
    const cursor = c.req.query('cursor');
    return c.json(
      await rt.kernel.read(projectFeed, c.get('actor'), {
        siteId: c.req.param('siteId'),
        ...(cursor ? { cursor } : {}),
      }),
    );
  });

  // D-57 (1): a company's feed — the latest updates of all its projects (?country=XX, ?cursor=).
  api.get('/clients/:clientId/feed', async (c) => {
    const country = c.req.query('country');
    const cursor = c.req.query('cursor');
    return c.json(
      await rt.kernel.read(companyFeed, c.get('actor'), {
        clientId: c.req.param('clientId'),
        ...(country ? { countryCode: country } : {}),
        ...(cursor ? { cursor } : {}),
      }),
    );
  });

  // E5 AC2: comment on a project, @mentioning active staff (the list comes from /staff).
  // E6 / D-53: cases for staff — list, detail, internal thread; open a case, comment, publish, open to the client.
  // E6 AC7, D-65 (2): the platform's tickets in OCS and their links to projects and countries. Nothing goes to the platform.
  api.get('/tickets', async (c) => {
    const flag = (name: string) => (c.req.query(name) === 'true' ? { [name]: true } : {});
    const siteId = c.req.query('siteId');
    const input = { ...flag('unlinked'), ...flag('done'), ...(siteId ? { siteId } : {}) };
    return c.json(await rt.kernel.read(ticketList, c.get('actor'), input));
  });
  api.post('/tickets/:ticketId/links', async (c) => {
    const input = { ...(await c.req.json<Record<string, unknown>>()), ticketId: c.req.param('ticketId') };
    return c.json(await rt.kernel.execute(linkTicket, c.get('actor'), input, 'web'), 201);
  });
  api.post('/ticket-links/:linkId/archive', async (c) => {
    const input = { linkId: c.req.param('linkId') };
    return c.json(await rt.kernel.execute(unlinkTicket, c.get('actor'), input, 'web'));
  });
  // E1: clients and stores added by hand; the store's Project ID comes from OCS (SOP-DEL-02 §5).
  api.post('/clients', async (c) =>
    c.json(await rt.kernel.execute(createClient, c.get('actor'), await c.req.json<unknown>(), 'web'), 201),
  );
  api.get('/clients/:clientId/programmes', async (c) =>
    c.json(await rt.kernel.read(programmeList, c.get('actor'), { clientId: c.req.param('clientId') })),
  );
  api.post('/programmes', async (c) =>
    c.json(await rt.kernel.execute(createProgramme, c.get('actor'), await c.req.json<unknown>(), 'web'), 201),
  );
  api.post('/sites', async (c) =>
    c.json(await rt.kernel.execute(createSite, c.get('actor'), await c.req.json<unknown>(), 'web'), 201),
  );
  api.post('/sites/:siteId/standard', async (c) => {
    const input = { ...(await c.req.json<Record<string, unknown>>()), siteId: c.req.param('siteId') };
    return c.json(await rt.kernel.execute(changeStandard, c.get('actor'), input, 'web'));
  });
  // E1 AC4: partner companies by their real name (staff only) and the letter each client knows them by.
  api.get('/partners', async (c) => c.json(await rt.kernel.read(partnerList, c.get('actor'), {})));
  api.post('/partners', async (c) =>
    c.json(await rt.kernel.execute(createPartner, c.get('actor'), await c.req.json<unknown>(), 'web'), 201),
  );
  api.post('/partners/:partnerId/languages', async (c) => {
    const input = { ...(await c.req.json<Record<string, unknown>>()), partnerId: c.req.param('partnerId') };
    return c.json(await rt.kernel.execute(setPartnerLanguages, c.get('actor'), input, 'web'));
  });
  api.post('/partners/:partnerId/countries', async (c) => {
    const input = { ...(await c.req.json<Record<string, unknown>>()), partnerId: c.req.param('partnerId') };
    return c.json(await rt.kernel.execute(setPartnerCountries, c.get('actor'), input, 'web'));
  });
  api.post('/clients/:clientId/partners', async (c) => {
    const input = { ...(await c.req.json<Record<string, unknown>>()), clientId: c.req.param('clientId') };
    return c.json(await rt.kernel.execute(assignPartner, c.get('actor'), input, 'web'), 201);
  });
  api.get('/team-figures', async (c) =>
    c.json(await rt.kernel.read(teamFigures, c.get('actor'), { weekStart: c.req.query('weekStart') })),
  );
  api.get('/cases', async (c) => c.json(await rt.kernel.read(caseList, c.get('actor'), {})));
  api.post('/cases', async (c) =>
    c.json(
      await rt.kernel.execute(openCase, c.get('actor'), await c.req.json<Record<string, unknown>>(), 'web'),
      201,
    ),
  );
  api.get('/cases/:caseId', async (c) =>
    c.json(await rt.kernel.read(caseDetail, c.get('actor'), { caseId: c.req.param('caseId') })),
  );
  api.get('/cases/:caseId/thread', async (c) =>
    c.json(await rt.kernel.read(caseThread, c.get('actor'), { caseId: c.req.param('caseId') })),
  );
  // E7 AC2–AC3: letters of a case, and letters that wait for a person.
  api.get('/cases/:caseId/mail', async (c) =>
    c.json(await rt.kernel.read(caseLetters, c.get('actor'), { caseId: c.req.param('caseId') })),
  );
  api.get('/case-mail', async (c) => c.json(await rt.kernel.read(mailInbox, c.get('actor'), {})));
  api.get('/case-mail/files/:fileId/content', async (c) =>
    options.fileStore
      ? fileResponse(rt, options.fileStore, c.get('actor'), c.req.param('fileId'), mailFile)
      : c.json({ error: 'file storage is not configured' }, 503),
  );
  api.post('/case-mail/:mailId/link', async (c) => {
    const input = { ...(await c.req.json<Record<string, unknown>>()), mailId: c.req.param('mailId') };
    return c.json(await rt.kernel.execute(linkMail, c.get('actor'), input, 'web'));
  });
  api.post('/case-mail/:mailId/dismiss', async (c) => {
    const input = { ...(await c.req.json<Record<string, unknown>>()), mailId: c.req.param('mailId') };
    return c.json(await rt.kernel.execute(dismissMail, c.get('actor'), input, 'web'));
  });
  api.post('/case-mail/:mailId/action', async (c) => {
    const body = await c.req.json<Record<string, unknown>>();
    return c.json(await letterToAction(rt.kernel, c.get('actor'), c.req.param('mailId'), body), 201);
  });
  // E7 AC4: an update to the client as a file the person's own mail program opens; OCS sends nothing.
  api.get('/cases/:caseId/draft.eml', async (c) => {
    const draft = await rt.kernel.read(clientDraft, c.get('actor'), { caseId: c.req.param('caseId') });
    return c.body(draftEml(draft, options.caseMailbox), 200, {
      'Content-Type': 'message/rfc822',
      'Content-Disposition': `attachment; filename="${draft.number}.eml"`,
    });
  });
  // R57 (SOP-DEL-03 §3): the letter to the store before the installation, the same way.
  api.get('/sites/:siteId/visit-notice.eml', async (c) => {
    const letter = await rt.kernel.read(visitNotice, c.get('actor'), { siteId: c.req.param('siteId') });
    return c.body(draftEml(letter), 200, {
      'Content-Type': 'message/rfc822',
      'Content-Disposition': `attachment; filename="visit-${letter.projectId}.eml"`,
    });
  });
  api.post('/cases/:caseId/comments', async (c) => {
    const input = { ...(await c.req.json<Record<string, unknown>>()), caseId: c.req.param('caseId') };
    return c.json(await rt.kernel.execute(addCaseComment, c.get('actor'), input, 'web'), 201);
  });
  api.post('/cases/:caseId/visibility', async (c) => {
    const input = { ...(await c.req.json<Record<string, unknown>>()), caseId: c.req.param('caseId') };
    return c.json(await rt.kernel.execute(setCaseVisibility, c.get('actor'), input, 'web'));
  });
  api.post('/cases/:caseId/status', async (c) => {
    const input = { ...(await c.req.json<Record<string, unknown>>()), caseId: c.req.param('caseId') };
    return c.json(await rt.kernel.execute(setCaseStatus, c.get('actor'), input, 'web'));
  });
  // E6 AC2, AC6: the facts R&D needs, then the team tasks with their status and ETA.
  api.post('/cases/:caseId/facts', async (c) => {
    const input = { ...(await c.req.json<Record<string, unknown>>()), caseId: c.req.param('caseId') };
    return c.json(await rt.kernel.execute(saveCaseFacts, c.get('actor'), input, 'web'));
  });
  api.post('/cases/:caseId/work-items', async (c) => {
    const input = { ...(await c.req.json<Record<string, unknown>>()), caseId: c.req.param('caseId') };
    return c.json(await rt.kernel.execute(addWorkItem, c.get('actor'), input, 'web'), 201);
  });
  api.post('/work-items/:workItemId/status', async (c) => {
    const input = { ...(await c.req.json<Record<string, unknown>>()), workItemId: c.req.param('workItemId') };
    return c.json(await rt.kernel.execute(setWorkItemStatus, c.get('actor'), input, 'web'));
  });
  api.post('/work-items/:workItemId/eta', async (c) => {
    const input = { ...(await c.req.json<Record<string, unknown>>()), workItemId: c.req.param('workItemId') };
    return c.json(await rt.kernel.execute(setWorkItemEta, c.get('actor'), input, 'web'));
  });
  api.post('/cases/:caseId/close', async (c) => {
    const input = { ...(await c.req.json<Record<string, unknown>>()), caseId: c.req.param('caseId') };
    return c.json(await rt.kernel.execute(closeCase, c.get('actor'), input, 'web'));
  });
  api.post('/case-comments/:commentId/publish', async (c) =>
    c.json(
      await rt.kernel.execute(
        publishCaseComment,
        c.get('actor'),
        { commentId: c.req.param('commentId') },
        'web',
      ),
    ),
  );
  // E14 (D-34 N3): shipments — list, propose, confirm (a person), confirm arrival (a person).
  // E4 AC3: where the device list, the platform and the arrived shipments do not agree.
  api.get('/device-check', async (c) => c.json(await rt.kernel.read(deviceCheck, c.get('actor'), {})));
  api.get('/shipments', async (c) => c.json(await rt.kernel.read(shipmentList, c.get('actor'), {})));
  api.post('/shipments', async (c) =>
    c.json(
      await rt.kernel.execute(
        proposeShipment,
        c.get('actor'),
        await c.req.json<Record<string, unknown>>(),
        'web',
      ),
      201,
    ),
  );
  // D-77: the factory list, what a scanned code is, and the devices of a shipment not confirmed yet.
  api.post('/device-codes', async (c) =>
    c.json(await rt.kernel.execute(importDeviceCodes, c.get('actor'), await c.req.json(), 'web')),
  );
  api.get('/device-codes/platform', async (c) => {
    const range = { from: c.req.query('from'), to: c.req.query('to') };
    const r = await platformDevices(rt.kernel, options.platformStorage, c.get('actor'), range);
    return c.json(r.body, r.status);
  });
  api.post('/device-codes/check', async (c) =>
    c.json(await rt.kernel.read(checkCodes, c.get('actor'), await c.req.json())),
  );
  api.post('/shipments/:shipmentId/devices', async (c) => {
    const input = { ...(await c.req.json<object>()), shipmentId: c.req.param('shipmentId') };
    return c.json(await rt.kernel.execute(setShipmentDevices, c.get('actor'), input, 'web'));
  });
  api.post('/shipments/:shipmentId/stores', async (c) => {
    const input = { ...(await c.req.json<object>()), shipmentId: c.req.param('shipmentId') };
    return c.json(await rt.kernel.execute(setShipmentStores, c.get('actor'), input, 'web'));
  });
  api.post('/shipments/:shipmentId/confirm', async (c) =>
    c.json(
      await rt.kernel.execute(
        confirmShipment,
        c.get('actor'),
        { ...(await c.req.json<Record<string, unknown>>()), shipmentId: c.req.param('shipmentId') },
        'web',
      ),
    ),
  );
  api.post('/shipments/:shipmentId/arrival', async (c) => {
    const input = { ...(await c.req.json<Record<string, unknown>>()), shipmentId: c.req.param('shipmentId') };
    return c.json(await rt.kernel.execute(confirmArrival, c.get('actor'), input, 'web'));
  });
  // D-34 C8 / E13 AC3: people who leave, and the one step that hands over what they own.
  api.get('/leavers', async (c) => c.json(await rt.kernel.read(leavers, c.get('actor'), {})));
  api.post('/leavers', async (c) =>
    c.json(await rt.kernel.execute(flagLeaver, c.get('actor'), await c.req.json<unknown>(), 'web'), 201),
  );
  api.post('/leavers/:userId/withdraw', async (c) =>
    c.json(await rt.kernel.execute(withdrawLeaver, c.get('actor'), { userId: c.req.param('userId') }, 'web')),
  );
  api.post('/leavers/:fromUserId/transfer', async (c) =>
    c.json(await rt.kernel.execute(transferOwner, c.get('actor'), c.req.param(), 'web')),
  );
  api.get('/staff', async (c) => c.json(await rt.kernel.read(staffList, c.get('actor'), {})));
  api.post('/sites/:siteId/comments', async (c) => {
    const body = await c.req.json<Record<string, unknown>>();
    const input = { ...body, siteId: c.req.param('siteId') };
    return c.json(await rt.kernel.execute(addComment, c.get('actor'), input, 'web'), 201);
  });
  // D-57 (3): hide a client-visible feed item from the client, or show it again.
  api.post('/sites/:siteId/feed/hide', async (c) => {
    const input = { ...(await c.req.json<Record<string, unknown>>()), siteId: c.req.param('siteId') };
    return c.json(await rt.kernel.execute(hideFeedItem, c.get('actor'), input, 'web'), 201);
  });
  api.post('/sites/:siteId/feed/unhide', async (c) => {
    const input = { ...(await c.req.json<Record<string, unknown>>()), siteId: c.req.param('siteId') };
    return c.json(await rt.kernel.execute(unhideFeedItem, c.get('actor'), input, 'web'));
  });
  // D-57 (2): the notes block of a project — current information, every save kept and shown in the feed.
  api.get('/sites/:siteId/notes', async (c) =>
    c.json(await rt.kernel.read(projectNotes, c.get('actor'), { siteId: c.req.param('siteId') })),
  );
  api.post('/sites/:siteId/notes', async (c) => {
    const input = { ...(await c.req.json<Record<string, unknown>>()), siteId: c.req.param('siteId') };
    return c.json(await rt.kernel.execute(saveNote, c.get('actor'), input, 'web'), 201);
  });
  api.post('/notes/:noteId/archive', async (c) =>
    c.json(await rt.kernel.execute(archiveNote, c.get('actor'), { noteId: c.req.param('noteId') }, 'web')),
  );

  // E13 (D-34 N2): commercial records of a site — PO, DPIA, invoice, price list; original currency + EUR.
  api.get('/commercial', async (c) => c.json(await rt.kernel.read(commercialPortfolio, c.get('actor'), {})));
  // I3 (D-58): a letter of commitment instead of the client PO, accepted by the sponsor.
  api.get('/sites/:siteId/po-letter', async (c) =>
    c.json(await rt.kernel.read(poExceptionQuery, c.get('actor'), { siteId: c.req.param('siteId') })),
  );
  api.post('/sites/:siteId/po-letter/request', async (c) => {
    const input = { ...(await c.req.json<object>()), siteId: c.req.param('siteId') };
    return c.json(await rt.kernel.execute(requestPoException, c.get('actor'), input, 'web'), 201);
  });
  api.post('/sites/:siteId/po-letter/approve', async (c) =>
    c.json(
      await rt.kernel.execute(approvePoException, c.get('actor'), { siteId: c.req.param('siteId') }, 'web'),
    ),
  );
  api.post('/sites/:siteId/po-letter/withdraw', async (c) => {
    const input = { ...(await c.req.json<object>()), siteId: c.req.param('siteId') };
    return c.json(await rt.kernel.execute(withdrawPoException, c.get('actor'), input, 'web'));
  });
  api.get('/sites/:siteId/commercial', async (c) =>
    c.json(await rt.kernel.read(siteCommercial, c.get('actor'), { siteId: c.req.param('siteId') })),
  );
  api.post('/sites/:siteId/commercial', async (c) => {
    const input = { ...(await c.req.json<Record<string, unknown>>()), siteId: c.req.param('siteId') };
    return c.json(await rt.kernel.execute(proposeRecord, c.get('actor'), input, 'web'), 201);
  });
  // E15 AC2–AC4: client quotations — draft, document, recorded as sent by a person (OCS never sends).
  api.get('/quotations', async (c) => c.json(await rt.kernel.read(quotationList, c.get('actor'), {})));
  api.post('/quotations', async (c) =>
    c.json(
      await rt.kernel.execute(
        draftQuotation,
        c.get('actor'),
        await c.req.json<Record<string, unknown>>(),
        'web',
      ),
      201,
    ),
  );
  api.get('/quotations/:quotationId', async (c) =>
    c.json(
      await rt.kernel.read(quotationDocument, c.get('actor'), { quotationId: c.req.param('quotationId') }),
    ),
  );
  api.post('/quotations/:quotationId/sent', async (c) =>
    c.json(
      await rt.kernel.execute(markSent, c.get('actor'), { quotationId: c.req.param('quotationId') }, 'web'),
    ),
  );
  api.post('/quotations/:quotationId/archive', async (c) => {
    const input = {
      ...(await c.req.json<Record<string, unknown>>()),
      quotationId: c.req.param('quotationId'),
    };
    return c.json(await rt.kernel.execute(archiveQuotation, c.get('actor'), input, 'web'));
  });
  // D-62: calculated amounts and sent quotations of the stores a PO covers.
  api.post('/store-amounts', async (c) =>
    c.json(await rt.kernel.read(storeAmounts, c.get('actor'), await c.req.json<Record<string, unknown>>())),
  );
  // D-63: a store's own pricing (rate, hours, devices), planned or as installed.
  api.post('/sites/:siteId/pricing', async (c) => {
    const input = { ...(await c.req.json<Record<string, unknown>>()), siteId: c.req.param('siteId') };
    return c.json(await rt.kernel.execute(saveSitePricing, c.get('actor'), input, 'web'), 201);
  });
  // P1 (D-43): a store's proposal — devices and reference; saving again makes the next version.
  api.get('/sites/:siteId/proposal', async (c) =>
    c.json(await rt.kernel.read(siteProposal, c.get('actor'), { siteId: c.req.param('siteId') })),
  );
  api.post('/sites/:siteId/proposal', async (c) => {
    const input = { ...(await c.req.json<Record<string, unknown>>()), siteId: c.req.param('siteId') };
    return c.json(await rt.kernel.execute(saveProposal, c.get('actor'), input, 'web'), 201);
  });
  api.post('/commercial/:recordId/confirm', async (c) =>
    c.json(
      await rt.kernel.execute(confirmRecord, c.get('actor'), { recordId: c.req.param('recordId') }, 'web'),
    ),
  );
  // P4 (D-45 (3)(4)): a client's DPIA / LPA per country, and whether it agrees them per store or per country.
  api.get('/clients/:clientId/country-compliance', async (c) =>
    c.json(await rt.kernel.read(countryCompliance, c.get('actor'), { clientId: c.req.param('clientId') })),
  );
  api.post('/clients/:clientId/country-compliance', async (c) => {
    const input = { ...(await c.req.json<Record<string, unknown>>()), clientId: c.req.param('clientId') };
    return c.json(await rt.kernel.execute(proposeCountry, c.get('actor'), input, 'web'), 201);
  });
  api.post('/country-compliance/:recordId/confirm', async (c) =>
    c.json(
      await rt.kernel.execute(confirmCountry, c.get('actor'), { recordId: c.req.param('recordId') }, 'web'),
    ),
  );
  api.post('/clients/:clientId/compliance-scope', async (c) => {
    const input = { ...(await c.req.json<Record<string, unknown>>()), clientId: c.req.param('clientId') };
    return c.json(await rt.kernel.execute(setComplianceScope, c.get('actor'), input, 'web'));
  });
  // D-98: whether the client approves every calibration first.
  api.post('/clients/:clientId/calibration-approval', async (c) => {
    const input = { ...(await c.req.json<Record<string, unknown>>()), clientId: c.req.param('clientId') };
    return c.json(await rt.kernel.execute(setCalibrationApproval, c.get('actor'), input, 'web'));
  });
  // P3 (D-44 (3)): link further stores to a batch PO or invoice; take one off with a reason.
  api.post('/commercial/:recordId/sites', async (c) => {
    const input = { ...(await c.req.json<Record<string, unknown>>()), recordId: c.req.param('recordId') };
    return c.json(await rt.kernel.execute(linkSites, c.get('actor'), input, 'web'));
  });
  api.post('/commercial/:recordId/sites/:siteId/unlink', async (c) => {
    const body = await c.req.json<Record<string, unknown>>();
    const input = { ...body, recordId: c.req.param('recordId'), siteId: c.req.param('siteId') };
    return c.json(await rt.kernel.execute(unlinkSite, c.get('actor'), input, 'web'));
  });
  api.post('/commercial/:recordId/archive', async (c) => {
    const input = { ...(await c.req.json<Record<string, unknown>>()), recordId: c.req.param('recordId') };
    return c.json(await rt.kernel.execute(archiveRecord, c.get('actor'), input, 'web'));
  });

  // A proposal nobody confirmed is refused with a reason and archived (Decisions → Records to confirm).
  api.post('/country-compliance/:recordId/reject', async (c) => {
    const input = { ...(await c.req.json<Record<string, unknown>>()), recordId: c.req.param('recordId') };
    return c.json(await rt.kernel.execute(rejectCountry, c.get('actor'), input, 'web'));
  });
  api.post('/installer-quotes/:quoteId/reject', async (c) => {
    const input = { ...(await c.req.json<Record<string, unknown>>()), quoteId: c.req.param('quoteId') };
    return c.json(await rt.kernel.execute(rejectQuote, c.get('actor'), input, 'web'));
  });
  api.post('/installer-invoices/:invoiceId/reject', async (c) => {
    const input = { ...(await c.req.json<Record<string, unknown>>()), invoiceId: c.req.param('invoiceId') };
    return c.json(await rt.kernel.execute(rejectSupplierInvoice, c.get('actor'), input, 'web'));
  });
  api.post('/installer-documents/:documentId/reject', async (c) => {
    const input = { ...(await c.req.json<Record<string, unknown>>()), documentId: c.req.param('documentId') };
    return c.json(await rt.kernel.execute(rejectInstallerDocument, c.get('actor'), input, 'web'));
  });
  api.post('/shipments/:shipmentId/reject', async (c) => {
    const input = { ...(await c.req.json<Record<string, unknown>>()), shipmentId: c.req.param('shipmentId') };
    return c.json(await rt.kernel.execute(rejectShipment, c.get('actor'), input, 'web'));
  });

  // E12 (D-34 N1): installer jobs and quotes of a site; confirm, CEO approval, status.
  api.get('/installer-partners', async (c) =>
    c.json(await rt.kernel.read(installerPartners, c.get('actor'), {})),
  );
  api.get('/sites/:siteId/installer-jobs', async (c) =>
    c.json(await rt.kernel.read(siteJobs, c.get('actor'), { siteId: c.req.param('siteId') })),
  );
  api.get('/sites/:siteId/installer-page', async (c) =>
    c.json({
      ...(await rt.kernel.read(siteSheet, c.get('actor'), { siteId: c.req.param('siteId') })),
      cabinetOpen: rt.partnerAccess,
    }),
  );
  // Shown in the cabinet, or taken back; nothing is shown while installers have no access (core/permissions).
  api.post('/sites/:siteId/installer-page/show', async (c) =>
    rt.partnerAccess
      ? c.json(await rt.kernel.execute(showStorePage, c.get('actor'), c.req.param(), 'web'), 201)
      : c.json({ error: 'closed' }, 409),
  );
  api.post('/sites/:siteId/installer-page/withdraw', async (c) =>
    c.json(await rt.kernel.execute(withdrawStorePage, c.get('actor'), c.req.param(), 'web')),
  );
  api.post('/sites/:siteId/installer-jobs', async (c) => {
    const input = { ...(await c.req.json<Record<string, unknown>>()), siteId: c.req.param('siteId') };
    return c.json(await rt.kernel.execute(createJob, c.get('actor'), input, 'web'), 201);
  });
  api.post('/installer-jobs/:jobId/quotes', async (c) => {
    const input = { ...(await c.req.json<Record<string, unknown>>()), jobId: c.req.param('jobId') };
    return c.json(await rt.kernel.execute(proposeQuote, c.get('actor'), input, 'web'), 201);
  });
  api.post('/installer-quotes/:quoteId/confirm', async (c) =>
    c.json(await rt.kernel.execute(confirmQuote, c.get('actor'), { quoteId: c.req.param('quoteId') }, 'web')),
  );
  api.post('/installer-jobs/:jobId/approval', async (c) => {
    const input = { ...(await c.req.json<Record<string, unknown>>()), jobId: c.req.param('jobId') };
    return c.json(await rt.kernel.execute(recordApproval, c.get('actor'), input, 'web'), 201);
  });
  api.post('/installer-jobs/:jobId/status', async (c) => {
    const input = { ...(await c.req.json<Record<string, unknown>>()), jobId: c.req.param('jobId') };
    return c.json(await rt.kernel.execute(setJobStatus, c.get('actor'), input, 'web'));
  });
  // E12 AC7 (P-05, P-07, D-56 (1)): an installer invoice of a job — record, confirm an AI proposal, check or dispute
  // against the approved quote and the visit, record the payment request (DingTalk OA reference).
  api.post('/installer-jobs/:jobId/invoices', async (c) => {
    const input = { ...(await c.req.json<Record<string, unknown>>()), jobId: c.req.param('jobId') };
    return c.json(await rt.kernel.execute(recordSupplierInvoice, c.get('actor'), input, 'web'), 201);
  });
  api.post('/installer-invoices/:invoiceId/confirm', async (c) =>
    c.json(
      await rt.kernel.execute(
        confirmSupplierInvoice,
        c.get('actor'),
        { invoiceId: c.req.param('invoiceId') },
        'web',
      ),
    ),
  );
  api.post('/installer-invoices/:invoiceId/check', async (c) => {
    const input = { ...(await c.req.json<Record<string, unknown>>()), invoiceId: c.req.param('invoiceId') };
    return c.json(await rt.kernel.execute(checkSupplierInvoice, c.get('actor'), input, 'web'));
  });
  api.post('/installer-invoices/:invoiceId/payment-request', async (c) => {
    const input = { ...(await c.req.json<Record<string, unknown>>()), invoiceId: c.req.param('invoiceId') };
    return c.json(await rt.kernel.execute(requestSupplierPayment, c.get('actor'), input, 'web'));
  });

  // D-66: installer quotes and invoices per market, split per store; R42.
  api.get('/installation-costs', async (c) =>
    c.json(
      await rt.kernel.read(installerMarketCosts, c.get('actor'), {
        clientId: c.req.query('clientId'),
        countryCode: c.req.query('country'),
      }),
    ),
  );
  api.post('/installer-documents', async (c) =>
    c.json(
      await rt.kernel.execute(
        proposeInstallerDocument,
        c.get('actor'),
        await c.req.json<Record<string, unknown>>(),
        'web',
      ),
      201,
    ),
  );
  api.post('/installer-documents/:documentId/confirm', async (c) =>
    c.json(
      await rt.kernel.execute(
        confirmInstallerDocument,
        c.get('actor'),
        { documentId: c.req.param('documentId') },
        'web',
      ),
    ),
  );

  // D-36: a task in a project for a specific person (owner, due); the owner or a director/PM marks it done.
  api.post('/sites/:siteId/actions', async (c) => {
    const body = await c.req.json<Record<string, unknown>>();
    const input = { ...body, siteId: c.req.param('siteId'), source: { kind: 'manual' } };
    return c.json(await rt.kernel.execute(createAction, c.get('actor'), input, 'web'), 201);
  });
  api.post('/actions/:actionId/complete', async (c) =>
    c.json(
      await rt.kernel.execute(completeAction, c.get('actor'), { actionId: c.req.param('actionId') }, 'web'),
    ),
  );

  // E5 AC2 "turn into action": an action with an owner and a due date, linked to the comment.
  api.post('/comments/:commentId/action', async (c) => {
    const body = await c.req.json<Record<string, unknown>>();
    const input = { ...body, commentId: c.req.param('commentId') };
    return c.json(await rt.kernel.execute(commentToAction, c.get('actor'), input, 'web'), 201);
  });

  // E5 AC3: the same-day visit record with its action items (SOP-DEL-03 §5.1).
  api.post('/sites/:siteId/visits', async (c) => {
    const body = await c.req.json<Record<string, unknown>>();
    const input = { ...body, siteId: c.req.param('siteId') };
    return c.json(await rt.kernel.execute(recordVisit, c.get('actor'), input, 'web'), 201);
  });

  // E4: the project's devices, platform status and the gate each channel counts (site page, Devices).
  api.get('/device-gaps', async (c) => c.json(await rt.kernel.read(deviceGapsOfStores, c.get('actor'), {})));
  api.get('/sites/:siteId/devices', async (c) =>
    c.json(await rt.kernel.read(siteDevices, c.get('actor'), { siteId: c.req.param('siteId') })),
  );

  // I8 (D-58): accuracy tests of a store and what its client accepts.
  api.get('/sites/:siteId/accuracy', async (c) =>
    c.json(await rt.kernel.read(accuracy, c.get('actor'), { siteId: c.req.param('siteId') })),
  );
  api.post('/sites/:siteId/accuracy', async (c) => {
    const input = { ...(await c.req.json<object>()), siteId: c.req.param('siteId') };
    return c.json(await rt.kernel.execute(recordAccuracyTest, c.get('actor'), input, 'web'), 201);
  });
  // D-108: a whole test sheet, and a counting point that cannot be tested yet.
  api.post('/sites/:siteId/accuracy/import', async (c) => {
    const input = { ...(await c.req.json<object>()), siteId: c.req.param('siteId') };
    return c.json(await rt.kernel.execute(importAccuracyTests, c.get('actor'), input, 'web'));
  });
  api.post('/sites/:siteId/accuracy/point-out', async (c) => {
    const input = { ...(await c.req.json<object>()), siteId: c.req.param('siteId') };
    return c.json(await rt.kernel.execute(setPointOut, c.get('actor'), input, 'web'));
  });
  // D-76: the log of one device, by its serial number; photos and files go through /sites/:siteId/files.
  api.get('/sites/:siteId/device-log', async (c) =>
    c.json(
      await rt.kernel.read(deviceLog, c.get('actor'), {
        siteId: c.req.param('siteId'),
        sn: c.req.query('sn') ?? '',
      }),
    ),
  );
  api.post('/sites/:siteId/device-log', async (c) => {
    const input = { ...(await c.req.json<object>()), siteId: c.req.param('siteId') };
    return c.json(await rt.kernel.execute(addDeviceRecord, c.get('actor'), input, 'web'), 201);
  });
  api.post('/device-records/:id/archive', async (c) => {
    const input = { ...(await c.req.json<object>()), recordId: c.req.param('id') };
    return c.json(await rt.kernel.execute(takeBackDeviceRecord, c.get('actor'), input, 'web'));
  });
  api.post('/accuracy-tests/:id/archive', async (c) => {
    const input = { ...(await c.req.json<object>()), testId: c.req.param('id') };
    return c.json(await rt.kernel.execute(archiveTest, c.get('actor'), input, 'web'));
  });
  api.post('/accuracy-thresholds', async (c) =>
    c.json(await rt.kernel.execute(setAccuracyThreshold, c.get('actor'), await c.req.json(), 'web'), 201),
  );

  // R3, R10, R11 (D-34 C2): a store's calibration, one command per step.
  api.get('/calibration', async (c) => c.json(await rt.kernel.read(calibrationQueue, c.get('actor'), {})));
  api.get('/sites/:siteId/calibration', async (c) =>
    c.json(await rt.kernel.read(siteCalibration, c.get('actor'), { siteId: c.req.param('siteId') })),
  );
  const calibrationInput = async (c: Context) => ({
    ...(await c.req.json<object>()),
    siteId: c.req.param('siteId'),
  });
  api.post('/sites/:siteId/calibration/request', async (c) =>
    c.json(await rt.kernel.execute(requestCalibration, c.get('actor'), await calibrationInput(c), 'web')),
  );
  api.post('/sites/:siteId/calibration/access', async (c) =>
    c.json(await rt.kernel.execute(openCalibrationAccess, c.get('actor'), await calibrationInput(c), 'web')),
  );
  api.post('/sites/:siteId/calibration/complete', async (c) =>
    c.json(await rt.kernel.execute(completeCalibration, c.get('actor'), await calibrationInput(c), 'web')),
  );
  api.post('/sites/:siteId/calibration/withdraw', async (c) =>
    c.json(await rt.kernel.execute(withdrawCalibration, c.get('actor'), await calibrationInput(c), 'web')),
  );

  // R49 (D-85): what sources state about a store beside the value OCS uses; a person settles.
  api.get('/sites/:siteId/facts', async (c) =>
    c.json(await rt.kernel.read(storeFacts, c.get('actor'), { siteId: c.req.param('siteId') })),
  );
  const factInput = async (c: Context) => ({
    ...(await c.req.json<object>()),
    siteId: c.req.param('siteId'),
  });
  api.post('/sites/:siteId/facts', async (c) =>
    c.json(await rt.kernel.execute(recordStoreFact, c.get('actor'), await factInput(c), 'web'), 201),
  );
  api.post('/sites/:siteId/facts/settle', async (c) =>
    c.json(await rt.kernel.execute(settleStoreFact, c.get('actor'), await factInput(c), 'web')),
  );

  // Firewall lists (I10, D-87).
  api.get('/network', async (c) => c.json(await rt.kernel.read(network, c.get('actor'), {})));
  api.post('/network', async (c) =>
    c.json(await rt.kernel.execute(saveNetwork, c.get('actor'), await c.req.json(), 'web'), 201),
  );
  api.post('/clients/:clientId/network', async (c) => {
    const input = { ...(await c.req.json<object>()), clientId: c.req.param('clientId') };
    return c.json(await rt.kernel.execute(setClientNetwork, c.get('actor'), input, 'web'), 201);
  });

  // Capability matrix (D-34 C9, R21).
  api.get('/capabilities', async (c) => c.json(await rt.kernel.read(capabilities, c.get('actor'), {})));
  api.post('/capabilities', async (c) =>
    c.json(await rt.kernel.execute(recordCapability, c.get('actor'), await c.req.json(), 'web'), 201),
  );
  api.post('/capabilities/:id/archive', async (c) => {
    const input = { ...(await c.req.json<object>()), capabilityId: c.req.param('id') };
    return c.json(await rt.kernel.execute(withdrawCapability, c.get('actor'), input, 'web'));
  });

  // The wiki (D-96).
  api.get('/wiki', async (c) =>
    c.json(await rt.kernel.read(articles, c.get('actor'), { search: c.req.query('search') })),
  );
  api.get('/wiki/article', async (c) => c.json(await rt.kernel.read(article, c.get('actor'), c.req.query())));
  api.post('/wiki', async (c) =>
    c.json(await rt.kernel.execute(saveArticle, c.get('actor'), await c.req.json(), 'web'), 201),
  );
  api.post('/wiki/:id/archive', async (c) => {
    const input = { ...(await c.req.json<object>()), articleId: c.req.param('id') };
    return c.json(await rt.kernel.execute(archiveArticle, c.get('actor'), input, 'web'));
  });

  api.post(
    '/wiki/pictures',
    bodyLimit({
      maxSize: wikiPicturePolicy.maxBytes + 64 * 1024,
      onError: (c) => c.json({ error: 'too_big' }, 413),
    }),
    async (c) => {
      if (!options.fileStore) return c.json({ error: 'file storage is not configured' }, 503);
      const form = await c.req.formData();
      const out = await receiveWikiPicture(rt, options.fileStore, c.get('actor'), form);
      return c.json(out.body, out.status);
    },
  );
  api.get('/wiki/pictures/:id', async (c) =>
    options.fileStore
      ? fileResponse(rt, options.fileStore, c.get('actor'), c.req.param('id'), wikiPicture)
      : c.json({ error: 'file storage is not configured' }, 503),
  );

  // R22 (Change-management SOP): the change calendar, one command per step.
  api.get('/live-changes', async (c) => c.json(await rt.kernel.read(liveChanges, c.get('actor'), {})));
  api.post('/live-changes/plan', async (c) =>
    c.json(await rt.kernel.execute(planLiveChange, c.get('actor'), await c.req.json(), 'web')),
  );
  api.post('/live-changes/notice', async (c) =>
    c.json(await rt.kernel.execute(giveChangeNotice, c.get('actor'), await c.req.json(), 'web')),
  );
  api.post('/live-changes/made', async (c) =>
    c.json(await rt.kernel.execute(executeLiveChange, c.get('actor'), await c.req.json(), 'web')),
  );
  api.post('/live-changes/outcome', async (c) =>
    c.json(await rt.kernel.execute(confirmLiveChange, c.get('actor'), await c.req.json(), 'web')),
  );
  api.post('/live-changes/withdraw', async (c) =>
    c.json(await rt.kernel.execute(withdrawLiveChange, c.get('actor'), await c.req.json(), 'web')),
  );

  // E4 AC2: a device list, first the dry run, then the import.
  api.post('/sites/:siteId/device-import/check', async (c) => {
    const input = { ...(await c.req.json<object>()), siteId: c.req.param('siteId') };
    return c.json(await rt.kernel.read(checkDeviceImport, c.get('actor'), input));
  });
  api.post('/sites/:siteId/device-import', async (c) => {
    const input = { ...(await c.req.json<object>()), siteId: c.req.param('siteId') };
    return c.json(await rt.kernel.execute(importDevices, c.get('actor'), input, 'web'));
  });

  // E4 AC1 / D-29 fallback: register a device by SN when it is not (yet) on the device platform.
  api.post('/sites/:siteId/devices', async (c) => {
    const body = await c.req.json<Record<string, unknown>>();
    const input = { ...body, siteId: c.req.param('siteId') };
    return c.json(await rt.kernel.execute(registerDevice, c.get('actor'), input, 'web'), 201);
  });

  // D-31: firmware and algorithm version of devices; known firmware problems (R&D reference).
  api.post('/sites/:siteId/devices/versions', async (c) => {
    const body = await c.req.json<Record<string, unknown>>();
    const input = { ...body, siteId: c.req.param('siteId') };
    return c.json(await rt.kernel.execute(setVersions, c.get('actor'), input, 'web'));
  });
  api.post('/firmware-issues', async (c) =>
    c.json(await rt.kernel.execute(recordFirmwareIssue, c.get('actor'), await c.req.json(), 'web'), 201),
  );

  api.post('/firmware-issues/:id/archive', async (c) => {
    const input = { ...(await c.req.json<object>()), issueId: c.req.param('id') };
    return c.json(await rt.kernel.execute(archiveFirmwareIssue, c.get('actor'), input, 'web'));
  });

  api.get('/installation-schedule', async (c) => {
    const actor = c.get('actor');
    const rows = await rt.kernel.read(installationSchedules, actor, { siteId: c.req.query('siteId') });
    return c.json({ rows, canEdit: actor.roles.some((role) => role === 'pm' || role === 'director') });
  });
  api.get('/public-holidays', async (c) =>
    c.json(
      await rt.kernel.read(publicHolidays, c.get('actor'), {
        countryCodes: (c.req.query('countries') ?? '').split(',').filter(Boolean),
        from: c.req.query('from'),
        days: Number(c.req.query('days')),
      }),
    ),
  );
  api.put('/installation-schedule/:siteId', async (c) => {
    const input = { ...(await c.req.json<Record<string, unknown>>()), siteId: c.req.param('siteId') };
    return c.json(await rt.kernel.execute(saveInstallationSchedule, c.get('actor'), input, 'web'));
  });

  api.get('/sites/:siteId/installation-points', async (c) =>
    c.json(await rt.kernel.read(installationPoints, c.get('actor'), { siteId: c.req.param('siteId') })),
  );
  api.put('/sites/:siteId/installation-points', async (c) => {
    const input = { ...(await c.req.json<Record<string, unknown>>()), siteId: c.req.param('siteId') };
    return c.json(await rt.kernel.execute(saveInstallationPoint, c.get('actor'), input, 'web'));
  });

  api.post('/sites/:siteId/installation-points/archive', async (c) => {
    const input = { ...(await c.req.json<Record<string, unknown>>()), siteId: c.req.param('siteId') };
    return c.json(await rt.kernel.execute(archiveInstallationPoint, c.get('actor'), input, 'web'));
  });
  api.post('/sites/:siteId/installation-points/install', async (c) => {
    const input = { ...(await c.req.json<Record<string, unknown>>()), siteId: c.req.param('siteId') };
    return c.json(await rt.kernel.execute(installAtPoint, c.get('actor'), input, 'web'));
  });

  // D-83 (3): what installers read at the points of a store; the PM confirms them together or refuses one.
  api.get('/sites/:siteId/installer-readings', async (c) =>
    c.json(await rt.kernel.read(installerReadings, c.get('actor'), c.req.param())),
  );
  api.post('/sites/:siteId/installer-readings/confirm', async (c) => {
    const { readingIds } = await c.req.json<{ readingIds?: unknown }>();
    return c.json(await confirmReadings(rt, c.get('actor'), c.req.param('siteId'), readingIds));
  });
  api.post('/sites/:siteId/installer-readings/:readingId/refuse', async (c) => {
    const input = { ...(await c.req.json<Record<string, unknown>>()), ...c.req.param() };
    return c.json(await rt.kernel.execute(refuseReading, c.get('actor'), input, 'web'));
  });

  // D-82: stores, areas and gates of a mall, written down before the platform lists them.
  api.post('/sites/:siteId/zones', async (c) => {
    const input = { ...(await c.req.json<Record<string, unknown>>()), siteId: c.req.param('siteId') };
    return c.json(await rt.kernel.execute(planZone, c.get('actor'), input, 'web'), 201);
  });
  api.post('/sites/:siteId/zones/:zoneId/withdraw', async (c) =>
    c.json(await rt.kernel.execute(withdrawZone, c.get('actor'), c.req.param(), 'web')),
  );

  // E3 (SOP-DEL-04): life cycle — steps, gates, planned installation, R9 readiness.
  api.get('/sites/:siteId/lifecycle', async (c) =>
    c.json(await rt.kernel.read(siteLifecycle, c.get('actor'), { siteId: c.req.param('siteId') })),
  );
  // E11 AC3: the programme tracker — every project with stage, dates and gates; optional filters.
  const trackerFilter = (query: (k: string) => string | undefined) =>
    Object.fromEntries(
      (['clientId', 'programmeId', 'countryCode'] as const).flatMap((k) => {
        const v = query(k);
        return v ? [[k, v]] : [];
      }),
    ) as Record<string, string>;
  api.get('/programme-tracker', async (c) =>
    c.json(
      await rt.kernel.read(
        programmeTracker,
        c.get('actor'),
        trackerFilter((k) => c.req.query(k)),
      ),
    ),
  );
  api.get('/programme-tracker/export.csv', async (c) => {
    const today = new Date().toISOString().slice(0, 10);
    const file = await programmeTrackerFile(
      rt,
      c.get('actor'),
      trackerFilter((k) => c.req.query(k)),
      today,
    );
    return c.body(file.body, 200, {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="${file.filename}"`,
    });
  });
  api.get('/programme-tracker/export.xlsx', async (c) => {
    const today = new Date().toISOString().slice(0, 10);
    const filter = trackerFilter((k) => c.req.query(k));
    const file = await programmeTrackerFile(rt, c.get('actor'), filter, today, 'xlsx');
    return c.body(file.body, 200, {
      'Content-Type': XLSX_TYPE,
      'Content-Disposition': `attachment; filename="${file.filename}"`,
    });
  });
  // D-46: attach a file (multipart: file, ownerType, sopFolder, …); confirm it; put it in its DingTalk folder.
  api.post('/sites/:siteId/files', async (c) => {
    if (!options.fileStore) return c.json({ error: 'file storage is not configured' }, 503);
    const out = await receiveFile(
      rt,
      options.fileStore,
      c.get('actor'),
      c.req.param('siteId'),
      await c.req.formData(),
      options.fileScanner,
    );
    return c.json(out.body, out.status);
  });
  api.get('/sites/:siteId/files', async (c) =>
    c.json(await rt.kernel.read(siteFiles, c.get('actor'), { siteId: c.req.param('siteId') })),
  );
  api.get('/files/:fileId/content', async (c) =>
    options.fileStore
      ? fileResponse(rt, options.fileStore, c.get('actor'), c.req.param('fileId'), storedCopy, options.drive)
      : c.json({ error: 'file storage is not configured' }, 503),
  );
  api.post('/files/:fileId/confirm', async (c) =>
    c.json(await rt.kernel.execute(confirmFile, c.get('actor'), { fileId: c.req.param('fileId') }, 'web')),
  );
  api.post('/files/:fileId/reject', async (c) => {
    const input = { ...(await c.req.json<Record<string, unknown>>()), fileId: c.req.param('fileId') };
    return c.json(await rt.kernel.execute(rejectFile, c.get('actor'), input, 'web'));
  });
  api.post('/files/:fileId/upload', async (c) =>
    c.json(
      await rt.kernel.execute(requestUpload, c.get('actor'), { fileId: c.req.param('fileId') }, 'web'),
      202,
    ),
  );
  // E11 AC1: the Friday report per client — project part and commercial part (each with its own permission).
  const week = (c: { req: { query: (k: string) => string | undefined } }) => ({
    clientId: c.req.query('clientId'),
    weekStart: c.req.query('weekStart'),
  });
  api.get('/weekly-report', async (c) => c.json(await rt.kernel.read(weeklyReport, c.get('actor'), week(c))));
  api.get('/weekly-report/commercial', async (c) =>
    c.json(await rt.kernel.read(weeklyChanges, c.get('actor'), week(c))),
  );
  api.post('/sites/:siteId/steps', async (c) => {
    const body = await c.req.json<Record<string, unknown>>();
    return c.json(
      await rt.kernel.execute(recordStep, c.get('actor'), { ...body, siteId: c.req.param('siteId') }, 'web'),
      201,
    );
  });
  api.post('/sites/:siteId/steps/correct', async (c) => {
    const body = await c.req.json<Record<string, unknown>>();
    return c.json(
      await rt.kernel.execute(correctStep, c.get('actor'), { ...body, siteId: c.req.param('siteId') }, 'web'),
      201,
    );
  });
  api.put('/sites/:siteId/installation', async (c) => {
    const body = await c.req.json<Record<string, unknown>>();
    return c.json(
      await rt.kernel.execute(
        planInstallation,
        c.get('actor'),
        { ...body, siteId: c.req.param('siteId') },
        'web',
      ),
    );
  });

  // R8 (D-44 (4)): the planned date is agreed with the market.
  api.post('/sites/:siteId/installation/agree', async (c) => {
    const input = { ...(await c.req.json<Record<string, unknown>>()), siteId: c.req.param('siteId') };
    return c.json(await rt.kernel.execute(agreeInstallation, c.get('actor'), input, 'web'));
  });

  // E2 (SOP-DEL-01): Handover Card, intake review, Conditional Start, Intake Register.
  api.get('/sites/:siteId/handover-card', async (c) =>
    c.json(await rt.kernel.read(handoverCardView, c.get('actor'), { siteId: c.req.param('siteId') })),
  );
  // D-71: whether the store's market uses the handover at all.
  // E2 AC7, D-28: restricted notes, for the project's four readers; PostgreSQL decides who.
  api.get('/sites/:siteId/restricted-notes', async (c) =>
    c.json(await rt.kernel.read(restrictedNotes, c.get('actor'), { siteId: c.req.param('siteId') })),
  );
  api.post('/sites/:siteId/restricted-notes', async (c) => {
    const input = { ...(await c.req.json<Record<string, unknown>>()), siteId: c.req.param('siteId') };
    return c.json(await rt.kernel.execute(addRestrictedNote, c.get('actor'), input, 'web'), 201);
  });
  api.post('/restricted-notes/:noteId/archive', async (c) =>
    c.json(
      await rt.kernel.execute(
        archiveRestrictedNote,
        c.get('actor'),
        { noteId: c.req.param('noteId') },
        'web',
      ),
    ),
  );
  // D-107: the warranty of a store, and the terms of its client.
  api.get('/sites/:siteId/warranty', async (c) =>
    c.json(await rt.kernel.read(warranty, c.get('actor'), { siteId: c.req.param('siteId') })),
  );
  api.post('/clients/:clientId/warranty', async (c) => {
    const input = { ...(await c.req.json<Record<string, unknown>>()), clientId: c.req.param('clientId') };
    return c.json(await rt.kernel.execute(setWarranty, c.get('actor'), input, 'web'));
  });
  api.get('/sites/:siteId/handover-needed', async (c) =>
    c.json(await rt.kernel.read(handoverNeeded, c.get('actor'), { siteId: c.req.param('siteId') })),
  );
  api.post('/clients/:clientId/handover-needed', async (c) => {
    const input = { ...(await c.req.json<Record<string, unknown>>()), clientId: c.req.param('clientId') };
    return c.json(await rt.kernel.execute(setHandoverNeeded, c.get('actor'), input, 'web'));
  });
  api.post('/sites/:siteId/handover-card', async (c) => {
    const input = { ...(await c.req.json<Record<string, unknown>>()), siteId: c.req.param('siteId') };
    return c.json(await rt.kernel.execute(saveHandoverCard, c.get('actor'), input, 'web'), 201);
  });
  api.post('/sites/:siteId/handover-card/submit', async (c) => {
    const input = { ...(await c.req.json<Record<string, unknown>>()), siteId: c.req.param('siteId') };
    return c.json(await rt.kernel.execute(submitHandoverCard, c.get('actor'), input, 'web'), 201);
  });
  api.post('/sites/:siteId/intake-decision', async (c) => {
    const input = { ...(await c.req.json<Record<string, unknown>>()), siteId: c.req.param('siteId') };
    return c.json(await rt.kernel.execute(decideIntake, c.get('actor'), input, 'web'), 201);
  });
  api.post('/sites/:siteId/conditional-start', async (c) => {
    const input = { ...(await c.req.json<Record<string, unknown>>()), siteId: c.req.param('siteId') };
    return c.json(await rt.kernel.execute(authoriseConditionalStart, c.get('actor'), input, 'web'), 201);
  });
  // SOP-DEL-01 §9: disputes of a Returned decision (Sales raises, the sponsor decides).
  api.post('/sites/:siteId/intake-dispute', async (c) => {
    const input = { ...(await c.req.json<Record<string, unknown>>()), siteId: c.req.param('siteId') };
    return c.json(await rt.kernel.execute(raiseDispute, c.get('actor'), input, 'web'), 201);
  });
  api.post('/sites/:siteId/intake-dispute/decide', async (c) => {
    const input = { ...(await c.req.json<Record<string, unknown>>()), siteId: c.req.param('siteId') };
    return c.json(await rt.kernel.execute(decideDispute, c.get('actor'), input, 'web'));
  });
  api.get('/intake-register', async (c) => {
    const month = c.req.query('month');
    return c.json(await rt.kernel.read(intakeRegister, c.get('actor'), month ? { month } : {}));
  });

  // D-33: the AI agents the person connected (OAuth consents), and disconnecting one (tokens revoked at once).
  api.get('/agents', async (c) => {
    const headers = c.req.raw.headers;
    const consents = (await rt.auth.api.getOAuthConsents({ headers })) as {
      clientId: string;
      scopes: string[] | string;
      createdAt?: string | Date;
    }[];
    const agents = await Promise.all(
      consents.map(async (consent) => {
        const client = (await rt.auth.api
          .getOAuthClientPublic({ query: { client_id: consent.clientId }, headers })
          .catch(() => null)) as { client_name?: string } | null;
        return {
          clientId: consent.clientId,
          name: client?.client_name ?? null,
          since: consent.createdAt ? new Date(consent.createdAt).toISOString() : null,
        };
      }),
    );
    return c.json(agents);
  });
  api.post('/agents/:clientId/revoke', async (c) =>
    c.json(await rt.identity.revokeAgent(c.get('actor'), c.req.param('clientId'))),
  );

  // Admin: users with their roles; an admin sets a staff user's roles (granted / revoked, never deleted).
  api.get('/admin/users', async (c) => c.json(await rt.kernel.read(userList, c.get('actor'), {})));
  // D-58 (Vlad, 8 Dec): open AI proposals of a store or of all stores; a person decides each one.
  api.get('/proposals', async (c) => {
    const siteId = c.req.query('siteId');
    const decided = c.req.query('state') === 'decided';
    return c.json(
      await rt.kernel.read(openAiProposals, c.get('actor'), {
        ...(siteId ? { siteId } : {}),
        ...(decided ? { state: 'decided' } : {}),
      }),
    );
  });
  // Issue #295: records waiting for a person to confirm, counted per client and store (Proposals page).
  api.get('/search', async (c) =>
    c.json(await rt.kernel.read(search, c.get('actor'), { q: c.req.query('q') ?? '' })),
  );
  api.get('/confirmations', async (c) => {
    const input = c.req.query('state') === 'decided' ? { state: 'decided' } : {};
    return c.json(await rt.kernel.read(openConfirmations, c.get('actor'), input));
  });
  api.post('/proposals/:proposalId/decide', async (c) => {
    const input = { ...(await c.req.json<Record<string, unknown>>()), proposalId: c.req.param('proposalId') };
    return c.json(await rt.kernel.execute(decideAiProposal, c.get('actor'), input, 'web'));
  });
  api.post('/admin/users/:userId/reset', async (c) => {
    const input = { userId: c.req.param('userId') };
    const result = await rt.kernel.execute(resetAccess, c.get('actor'), input, 'web');
    const link = `${publicUrl}/accept-invitation#${result.token}`;
    const emailed = await mailLink('reset', result.email, link, result.expiresAt);
    return c.json({ expiresAt: result.expiresAt, link, emailed }, 201);
  });
  api.post('/admin/users/:userId/roles', async (c) => {
    const input = { ...(await c.req.json<Record<string, unknown>>()), userId: c.req.param('userId') };
    return c.json(await rt.kernel.execute(assignRoles, c.get('actor'), input, 'web'));
  });

  // ADR-002 §5: an account is never deleted; ending access takes effect with the next request.
  api.post('/admin/users/:userId/access/end', async (c) => {
    const input = { ...(await c.req.json<Record<string, unknown>>()), userId: c.req.param('userId') };
    return c.json(await rt.kernel.execute(endAccess, c.get('actor'), input, 'web'));
  });
  api.post('/admin/users/:userId/access/restore', async (c) => {
    const input = { ...(await c.req.json<Record<string, unknown>>()), userId: c.req.param('userId') };
    return c.json(await rt.kernel.execute(restoreAccess, c.get('actor'), input, 'web'));
  });

  // D-61 tier C: personal agent tokens for agents that cannot sign in with OAuth. The token is in the create
  // response only, once.
  api.get('/agent-tokens', async (c) => c.json(await rt.kernel.read(myAgentTokens, c.get('actor'), {})));
  api.post('/agent-tokens', async (c) =>
    c.json(
      await rt.kernel.execute(createAgentToken, c.get('actor'), await c.req.json<unknown>(), 'web'),
      201,
    ),
  );
  api.post('/agent-tokens/:id/revoke', async (c) =>
    c.json(await rt.kernel.execute(revokeAgentToken, c.get('actor'), { id: c.req.param('id') }, 'web')),
  );

  // D-33: an admin creates the MCP resource client once; the secret is shown once, for the secret store
  // (OCS_MCP_INTROSPECTION_CLIENT_ID / _SECRET), then agent tokens are checked by introspection.
  api.post('/admin/agent-resource-client', async (c) => {
    await rt.kernel.execute(setupAgentResource, c.get('actor'), {}, 'web');
    const created = (await rt.auth.api.adminCreateOAuthClient({
      headers: c.req.raw.headers,
      body: {
        client_name: 'OCS MCP resource (token introspection)',
        // Never used for sign-in: this client only introspects tokens.
        redirect_uris: ['https://ocs.example.invalid/unused'],
        token_endpoint_auth_method: 'client_secret_post',
        grant_types: ['authorization_code'],
      },
    })) as { client_id: string; client_secret?: string };
    return c.json({ clientId: created.client_id, clientSecret: created.client_secret ?? null }, 201);
  });

  // E9 AC1: admins link staff to their DingTalk account for work notices (staff only; never clients or partners).
  api.get('/dingtalk-links', async (c) => c.json(await rt.kernel.read(dingtalkLinks, c.get('actor'), {})));
  api.post('/dingtalk-links', async (c) =>
    c.json(await rt.kernel.execute(linkDingtalk, c.get('actor'), await c.req.json(), 'web')),
  );
  // D-32: gate templates by scope (base, client, client + country); a director or above changes them.
  api.get('/gate-templates', async (c) => c.json(await rt.kernel.read(gateTemplates, c.get('actor'), {})));
  api.post('/gate-templates', async (c) =>
    c.json(await rt.kernel.execute(saveGateTemplate, c.get('actor'), await c.req.json(), 'web'), 201),
  );
  api.post('/gate-templates/:id/archive', async (c) =>
    c.json(await rt.kernel.execute(archiveGateTemplate, c.get('actor'), { id: c.req.param('id') }, 'web')),
  );

  // E4: link the project to its mall on the device platform; the offline alerts checkbox (Vlad, 3 Nov).
  api.put('/sites/:siteId/device-alerts', async (c) => {
    const body = await c.req.json<Record<string, unknown>>();
    const input = { ...body, siteId: c.req.param('siteId') };
    return c.json(await rt.kernel.execute(setDeviceAlerts, c.get('actor'), input, 'web'));
  });

  // Vlad (22 Dec): one PM for all the stores shown on the Projects page.
  api.post('/sites/pm', async (c) =>
    c.json(await rt.kernel.execute(assignPmBulk, c.get('actor'), await c.req.json(), 'web')),
  );
  // D-89: a PM beside the main one, for one store or many.
  api.post('/sites/extra-pm', async (c) =>
    c.json(await rt.kernel.execute(setExtraPm, c.get('actor'), await c.req.json(), 'web')),
  );
  // D-98: the engineer of one store or many.
  api.post('/sites/engineer', async (c) =>
    c.json(await rt.kernel.execute(assignEngineer, c.get('actor'), await c.req.json(), 'web')),
  );
  // I2 (D-58): work an installer bills outside its approved quote.
  api.get('/sites/:siteId/installer-changes', async (c) =>
    c.json(await rt.kernel.read(siteChanges, c.get('actor'), { siteId: c.req.param('siteId') })),
  );
  api.post('/sites/:siteId/installer-changes', async (c) => {
    const input = { ...(await c.req.json<Record<string, unknown>>()), siteId: c.req.param('siteId') };
    return c.json(await rt.kernel.execute(recordChange, c.get('actor'), input, 'web'), 201);
  });
  api.post('/installer-changes/:changeId/decision', async (c) => {
    const input = { ...(await c.req.json<Record<string, unknown>>()), changeId: c.req.param('changeId') };
    return c.json(await rt.kernel.execute(decideChange, c.get('actor'), input, 'web'));
  });
  api.post('/installer-changes/:changeId/archive', async (c) => {
    const input = { ...(await c.req.json<Record<string, unknown>>()), changeId: c.req.param('changeId') };
    return c.json(await rt.kernel.execute(archiveChange, c.get('actor'), input, 'web'));
  });
  // I1 (D-58): the terms agreed with each installer and what is open against them.
  api.get('/installer-terms', async (c) => c.json(await rt.kernel.read(installerTerms, c.get('actor'), {})));
  api.post('/installer-terms', async (c) =>
    c.json(await rt.kernel.execute(recordTerms, c.get('actor'), await c.req.json(), 'web'), 201),
  );
  // I6 (D-58): our roles in the clients' systems.
  api.get('/system-access', async (c) => c.json(await rt.kernel.read(systemAccessList, c.get('actor'), {})));
  api.post('/system-access', async (c) =>
    c.json(await rt.kernel.execute(recordSystemAccess, c.get('actor'), await c.req.json(), 'web'), 201),
  );
  api.post('/system-access/:id/extend', async (c) => {
    const input = { ...(await c.req.json<object>()), accessId: c.req.param('id') };
    return c.json(await rt.kernel.execute(extendSystemAccess, c.get('actor'), input, 'web'));
  });
  api.post('/system-access/:id/revoke', async (c) => {
    const input = { ...(await c.req.json<object>()), accessId: c.req.param('id') };
    return c.json(await rt.kernel.execute(revokeSystemAccess, c.get('actor'), input, 'web'));
  });
  // D-59: the installers' own stock.
  api.get('/installer-stock', async (c) => c.json(await rt.kernel.read(stock, c.get('actor'), {})));
  api.post('/installer-stock', async (c) =>
    c.json(await rt.kernel.execute(recordStock, c.get('actor'), await c.req.json(), 'web'), 201),
  );
  // I12 (D-58): questions somebody has to decide.
  api.get('/decisions', async (c) => c.json(await rt.kernel.read(decisions, c.get('actor'), {})));
  api.post('/decisions', async (c) =>
    c.json(await rt.kernel.execute(openDecision, c.get('actor'), await c.req.json(), 'web'), 201),
  );
  api.post('/decisions/:id/decide', async (c) => {
    const input = { ...(await c.req.json<object>()), decisionId: c.req.param('id') };
    return c.json(await rt.kernel.execute(decide, c.get('actor'), input, 'web'));
  });
  api.post('/decisions/:id/withdraw', async (c) => {
    const input = { ...(await c.req.json<object>()), decisionId: c.req.param('id') };
    return c.json(await rt.kernel.execute(withdrawDecision, c.get('actor'), input, 'web'));
  });
  // D-69 (2): which open action is the store's next step.
  api.post('/actions/:actionId/next-step', async (c) => {
    const input = { actionId: c.req.param('actionId') };
    return c.json(await rt.kernel.execute(setNextStep, c.get('actor'), input, 'web'));
  });
  // D-69 (3): on hold, closed (with a reason) or open again.
  api.put('/sites/:siteId/status', async (c) => {
    const input = { ...(await c.req.json<Record<string, unknown>>()), siteId: c.req.param('siteId') };
    return c.json(await rt.kernel.execute(setSiteStatus, c.get('actor'), input, 'web'));
  });
  // Vlad (22 Dec): the director names the store's PM on its Settings tab.
  api.put('/sites/:siteId/pm', async (c) => {
    const input = { ...(await c.req.json<Record<string, unknown>>()), siteId: c.req.param('siteId') };
    return c.json(await rt.kernel.execute(assignPm, c.get('actor'), input, 'web'));
  });

  app.route('/api', api);
  return app;
}
