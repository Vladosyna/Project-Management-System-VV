// Calls to the OCS API. Shapes come from the API; only what the screens need is typed here.
import type { PartnerChoice } from './partners-for-market.ts';
import type { NetworkLine } from './network-lines.ts';
import type { CardType, Code, SavedLists } from './card-content.ts';
import type {
  InstallAtPointInput,
  InstallationPointRevision,
  InstallationWorkbench,
  InstallationPointInput,
  InstallationScheduleInput,
  InstallationScheduleRow,
} from '@ocs/contracts';

export interface Me {
  readonly id: string;
  readonly name: string;
  readonly email: string;
  readonly kind: 'staff' | 'client' | 'partner';
  readonly roles: readonly string[];
  readonly mfaEnabled: boolean;
}

export type Session =
  { state: 'signed-in'; me: Me } | { state: 'signed-out' } | { state: 'mfa-required' } | { state: 'closed' };

export async function loadSession(): Promise<Session> {
  const res = await fetch('/api/me', { credentials: 'same-origin' });
  if (res.status === 401) return { state: 'signed-out' };
  if (res.status === 403) {
    const body = (await res.json()) as { error?: string };
    // Every member of staff may read the own profile: refused, it is an installer or client while their access is closed.
    return body.error === 'mfa_required' ? { state: 'mfa-required' } : { state: 'closed' };
  }
  if (!res.ok) throw new Error(`GET /api/me → ${String(res.status)}`);
  return { state: 'signed-in', me: (await res.json()) as Me };
}

/** Accepts an invitation; the response sets the session cookie. */
export async function acceptInvitation(input: {
  token: string;
  name: string;
  password: string;
}): Promise<boolean> {
  const res = await fetch('/api/invitations/accept', {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(input),
  });
  return res.ok;
}

export interface ClientSummary {
  readonly id: string;
  readonly shortCode: string;
  readonly name: string;
  /** D-98: the client approves every calibration first. */
  readonly calibrationApproval?: boolean;
}

export interface SiteSummary {
  readonly id: string;
  readonly clientId: string;
  readonly projectId: string;
  readonly name: string;
  readonly countryCode: string;
  readonly cityName: string;
  readonly standard: 'L' | 'S';
  /** Staff only (E4): the mall on the device platform and the offline alerts checkbox. */
  readonly platformRef?: string | null;
  readonly deviceAlertsEnabled?: boolean;
  /** Staff only: the project's PM. */
  readonly pmId?: string | null;
  /** D-89: the PMs beside the main one. */
  readonly extraPmIds?: readonly string[];
  /** D-98: looks after the devices and the calibration of the store. */
  readonly engineerId?: string | null;
  /** Staff only (D-69): on hold and closed carry the reason and the day it began. */
  readonly status?: StoreStatus;
  readonly statusReason?: string | null;
  readonly statusSince?: string | null;
}
export type StoreStatus = 'open' | 'on_hold' | 'closed';

async function getJson<T>(path: string): Promise<T> {
  const res = await fetch(path, { credentials: 'same-origin' });
  if (!res.ok) throw new Error(`GET ${path} → ${String(res.status)}`);
  return (await res.json()) as T;
}

/** Clients and their sites, as far as the signed-in user may see them. */
export async function loadPortfolio(): Promise<{ clients: ClientSummary[]; sites: SiteSummary[] }> {
  const [clients, sites] = await Promise.all([
    getJson<ClientSummary[]>('/api/clients'),
    getJson<SiteSummary[]>('/api/sites'),
  ]);
  return { clients, sites };
}

/** `installedOn`: the day the store was installed; its plan is history then. */
export type ScheduledStore = InstallationScheduleRow & { readonly installedOn: string | null };
export function loadInstallationSchedules(siteId?: string) {
  const query = siteId ? `?siteId=${encodeURIComponent(siteId)}` : '';
  return getJson<{ rows: ScheduledStore[]; canEdit: boolean }>(`/api/installation-schedule${query}`);
}

export interface PublicHolidays {
  readonly holidays: readonly { readonly date: string; readonly countryCode: string }[];
  /** Countries OCS has no holiday calendar for. */
  readonly withoutCalendar: readonly string[];
}
export const loadPublicHolidays = (countries: readonly string[], from: string, days: number) =>
  getJson<PublicHolidays>(
    `/api/public-holidays?${new URLSearchParams({ countries: countries.join(','), from, days: String(days) }).toString()}`,
  );

const installationPointsPath = (siteId: string) =>
  `/api/sites/${encodeURIComponent(siteId)}/installation-points`;

export const loadInstallationPoints = (siteId: string) =>
  getOrForbidden<InstallationWorkbench>(installationPointsPath(siteId));

async function writeInstallationPoint(
  input: InstallationPointInput | InstallationPointRevision | InstallAtPointInput,
  action?: 'archive' | 'install',
) {
  const path = installationPointsPath(input.siteId);
  const res = await fetch(action ? `${path}/${action}` : path, {
    method: action ? 'POST' : 'PUT',
    credentials: 'same-origin',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(input),
  });
  if (res.ok) return 'ok';
  if (res.status === 403) return 'forbidden';
  if (res.status === 409) return 'conflict';
  if (res.status === 400 || res.status === 422) return 'invalid';
  return 'failed';
}

export async function saveInstallationSchedule(input: InstallationScheduleInput) {
  const res = await fetch(`/api/installation-schedule/${encodeURIComponent(input.siteId)}`, {
    method: 'PUT',
    credentials: 'same-origin',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(input),
  });
  if (res.ok) return 'ok';
  if (res.status === 403) return 'forbidden';
  if (res.status === 409) return 'conflict';
  if (res.status === 422) return 'card';
  if (res.status === 400 || res.status === 404) return 'invalid';
  return 'failed';
}

export const planZone = (siteId: string, zone: { kind: 'area' | 'gate'; name: string }) =>
  send('POST', `/api/sites/${encodeURIComponent(siteId)}/zones`, zone);
export const withdrawZone = (siteId: string, zoneId: string) =>
  send('POST', `/api/sites/${encodeURIComponent(siteId)}/zones/${encodeURIComponent(zoneId)}/withdraw`, {});
export const saveInstallationPoint = (input: InstallationPointInput) => writeInstallationPoint(input);
export const archiveInstallationPoint = (input: InstallationPointRevision) =>
  writeInstallationPoint(input, 'archive');
export const installDeviceAtPoint = (input: InstallAtPointInput) => writeInstallationPoint(input, 'install');

export interface OpenAction {
  readonly id: string;
  readonly projectId: string | null;
  readonly title: string;
  readonly owner: { readonly userId: string; readonly name: string | null } | { readonly name: string };
  readonly due: string;
  readonly overdue: boolean;
  readonly status: 'open' | 'in_progress';
  /** Chosen as the store's next step (D-69). */
  readonly nextStep: boolean;
  readonly source: { readonly kind: string; readonly ref: string | null };
}

/** Open actions the signed-in user may see; `mine` keeps only their own. */
export async function loadActions(mine: boolean): Promise<OpenAction[]> {
  return getJson<OpenAction[]>(`/api/actions${mine ? '?mine=true' : ''}`);
}

/** Open actions of one project. */
export async function loadSiteActions(siteId: string): Promise<OpenAction[]> {
  return getJson<OpenAction[]>(`/api/actions?siteId=${encodeURIComponent(siteId)}`);
}

type FeedKindA = 'action_created' | 'action_done' | 'alert_raised' | 'alert_cleared' | 'comment' | 'visit';
type FeedKindB = 'step' | 'file_confirmed' | 'file_filed' | 'commercial' | 'installer_job';
// Vlad 1 Dec: cases, shipments, device movements, devices on the platform, installer invoices.
type FeedKindC = 'ticket_linked' | 'case_opened' | 'case_closed' | 'shipment' | 'shipment_delivered';
type FeedKindD =
  'installation_point' | 'device_moved' | 'device_linked' | 'supplier_invoice' | 'note_added' | 'note_edited';
export type FeedKind = FeedKindA | FeedKindB | FeedKindC | FeedKindD;

export interface FeedItem {
  readonly kind: FeedKind;
  readonly id: string;
  readonly at: string;
  readonly actor: { readonly id: string | null; readonly name: string | null };
  readonly text: string;
  readonly source: { readonly kind: string; readonly ref: string | null };
  readonly visibility: 'internal' | 'client';
  readonly link: { readonly type: string; readonly id: string };
  readonly detail: Readonly<Record<string, string | number | boolean | null>>;
  /** D-57 (3): a person hid this client-visible item from the client (staff view only). */
  readonly hiddenFromClient: boolean;
  /** The project the item belongs to; null when the viewer cannot see that store. */
  readonly project: { readonly siteId: string; readonly projectId: string | null };
}

/** D-57 (1): the latest updates of all a company's projects, optionally one country. */
export async function loadCompanyFeed(clientId: string, countryCode?: string): Promise<FeedPage | undefined> {
  const q = countryCode ? `?country=${encodeURIComponent(countryCode)}` : '';
  const res = await fetch(`/api/clients/${encodeURIComponent(clientId)}/feed${q}`, {
    credentials: 'same-origin',
  });
  if (res.status === 403) return undefined;
  if (!res.ok) throw new Error(`GET company feed → ${String(res.status)}`);
  return (await res.json()) as FeedPage;
}

/** D-57 (3): hide a client-visible feed item from the client, or show it again. */
export const setHiddenFromClient = (siteId: string, item: FeedItem, hidden: boolean) =>
  send('POST', `/api/sites/${encodeURIComponent(siteId)}/feed/${hidden ? 'hide' : 'unhide'}`, {
    kind: item.kind,
    itemId: item.id,
  });

export interface FeedPage {
  readonly items: FeedItem[];
  readonly nextCursor: string | null;
}

export async function loadFeed(siteId: string, cursor?: string): Promise<FeedPage> {
  const q = cursor ? `?cursor=${encodeURIComponent(cursor)}` : '';
  return getJson<FeedPage>(`/api/sites/${encodeURIComponent(siteId)}/feed${q}`);
}

/** One project: its row, its client and its feed (newest first). */
export async function loadSite(
  siteId: string,
): Promise<{ site: SiteSummary; client: ClientSummary | undefined; feed: FeedItem[] } | undefined> {
  const [{ clients, sites }, feed] = await Promise.all([loadPortfolio(), loadFeed(siteId)]);
  const site = sites.find((s) => s.id === siteId);
  return site ? { site, client: clients.find((c) => c.id === site.clientId), feed: feed.items } : undefined;
}

export interface StaffMember {
  readonly id: string;
  readonly name: string;
}

export async function loadStaff(): Promise<StaffMember[]> {
  return getJson<StaffMember[]>('/api/staff');
}

/** D-34 C8: a person flagged as leaving and what they still own. */
export interface Leaver {
  readonly userId: string;
  readonly name: string;
  readonly leftOn: string;
  readonly successorId: string | null;
  readonly handoverNote: string | null;
  readonly owns: {
    readonly actions: number;
    readonly sites: number;
    readonly cases: number;
    readonly workItems: number;
  };
}
export const loadLeavers = () => getOrForbidden<Leaver[]>('/api/leavers');
export const flagLeaver = (l: {
  readonly userId: string;
  readonly leftOn: string;
  readonly successorId: string;
  readonly handoverNote: string;
}) =>
  send('POST', '/api/leavers', {
    userId: l.userId,
    leftOn: l.leftOn,
    successorId: l.successorId,
    ...(l.handoverNote.trim() ? { handoverNote: l.handoverNote } : {}),
  });
export const withdrawLeaver = (id: string) =>
  send('POST', `/api/leavers/${encodeURIComponent(id)}/withdraw`, {});
export const transferOwner = (id: string) =>
  send('POST', `/api/leavers/${encodeURIComponent(id)}/transfer`, {});

/** Adds a comment to a project, @mentioning these staff members. 'forbidden' when the user may not comment. */
export async function addComment(
  siteId: string,
  body: string,
  mentions: readonly string[],
): Promise<'ok' | 'forbidden'> {
  const res = await fetch(`/api/sites/${encodeURIComponent(siteId)}/comments`, {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ body, mentions }),
  });
  if (res.status === 403) return 'forbidden';
  if (!res.ok) throw new Error(`POST comment → ${String(res.status)}`);
  return 'ok';
}

export type ActionOwner = { readonly userId: string } | { readonly name: string };

/** Turns a comment into an action. 'forbidden' when the user's role may not. */
export async function commentToAction(
  commentId: string,
  owner: ActionOwner,
  due: string,
): Promise<'ok' | 'forbidden'> {
  const res = await fetch(`/api/comments/${encodeURIComponent(commentId)}/action`, {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ owner, due }),
  });
  if (res.status === 403) return 'forbidden';
  if (!res.ok) throw new Error(`POST action → ${String(res.status)}`);
  return 'ok';
}

export interface VisitInput {
  readonly type: string;
  readonly visitDate: string;
  readonly attendees: readonly { readonly name: string; readonly side: string }[];
  readonly summary: string;
  readonly decided: readonly { readonly text: string; readonly agreedWith: string }[];
  readonly discussed: readonly string[];
  readonly coverage: { readonly done: number; readonly total: number; readonly gap?: string };
  readonly actions: readonly { readonly title: string; readonly owner: ActionOwner; readonly due: string }[];
  readonly escalate: boolean;
  readonly minutesRef?: string;
}

/** Records a site visit with its action items. 'rejected' when the record breaks a rule or the role may not. */
export async function recordVisit(siteId: string, input: VisitInput): Promise<'ok' | 'rejected'> {
  const res = await fetch(`/api/sites/${encodeURIComponent(siteId)}/visits`, {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(input),
  });
  if ([400, 403, 422].includes(res.status)) return 'rejected';
  if (!res.ok) throw new Error(`POST visit → ${String(res.status)}`);
  return 'ok';
}

/** E4: link a project to its mall and switch its offline alerts. Conflict: the mall is linked elsewhere. */
export async function saveDeviceAlerts(
  siteId: string,
  platformRef: string | null,
  alertsEnabled: boolean,
): Promise<'ok' | 'forbidden' | 'conflict' | 'needsMall'> {
  const res = await fetch(`/api/sites/${encodeURIComponent(siteId)}/device-alerts`, {
    method: 'PUT',
    credentials: 'same-origin',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ platformRef, alertsEnabled }),
  });
  if (res.status === 403) return 'forbidden';
  if (res.status === 409) return 'conflict';
  if (res.status === 422) return 'needsMall';
  if (!res.ok) throw new Error(`PUT device-alerts → ${String(res.status)}`);
  return 'ok';
}

export interface SiteDevice {
  readonly id: string;
  readonly sn: string;
  readonly model: string;
  readonly mac: string | null;
  readonly status: string;
  readonly ip: string | null;
  readonly switchName: string | null;
  readonly switchPort: string | null;
  readonly firmware: string | null;
  readonly algorithmVersion: string | null;
  readonly firmwareIssues: readonly {
    readonly id: string;
    readonly summary: string;
    readonly severity: 'info' | 'degraded' | 'critical';
    readonly source: string | null;
  }[];
  readonly platformStatus: 'online' | 'offline' | 'disabled' | null;
  readonly offlineSince: string | null;
  readonly registered: boolean;
  readonly channels: readonly { readonly no: number; readonly gate: string | null }[];
}

/** E4: a project's devices; undefined when the user may not see them. */
export async function loadSiteDevices(siteId: string): Promise<SiteDevice[] | undefined> {
  const res = await fetch(`/api/sites/${encodeURIComponent(siteId)}/devices`, { credentials: 'same-origin' });
  if (res.status === 403) return undefined;
  if (!res.ok) throw new Error(`GET devices → ${String(res.status)}`);
  return (await res.json()) as SiteDevice[];
}

type WriteOutcome = 'ok' | 'forbidden' | 'invalid';

/** D-58: an open AI proposal on a store. */
export interface AiProposal {
  readonly id: string;
  readonly clientId: string | null;
  readonly siteId: string | null;
  readonly projectId: string | null;
  readonly targetCommand: string;
  readonly input: Record<string, unknown>;
  readonly source: { kind: string; ref: string; label: string | null };
  readonly agent: string;
  readonly proposedAt: string;
  readonly status: 'open' | 'accepted' | 'edited' | 'rejected';
  readonly decidedBy: string | null;
  readonly decidedAt: string | null;
  readonly rejectReason: string | null;
}
/** One store's open proposals, or every store's without a siteId. Null when the role may not see proposals (403). */
export async function loadAiProposals(siteId?: string): Promise<AiProposal[] | null> {
  const query = siteId ? `?siteId=${encodeURIComponent(siteId)}` : '';
  const res = await fetch(`/api/proposals${query}`, { credentials: 'same-origin' });
  if (res.status === 403) return null;
  if (!res.ok) throw new Error(`GET proposals → ${String(res.status)}`);
  return (await res.json()) as AiProposal[];
}
/** Decided in the last seven days, the latest first. */
export async function loadDecidedProposals(): Promise<AiProposal[] | undefined> {
  return getOrForbidden<AiProposal[]>('/api/proposals?state=decided');
}
/** Issue #295: records waiting for a person to confirm, per kind, client and store. Null when the role may not (403). */
export interface Confirmation {
  readonly kind: string;
  readonly clientId: string;
  readonly siteId: string | null;
  readonly id: string;
  /** Reference, amount or name to recognise the record by. */
  readonly label: string;
  readonly sourceRef?: string | null;
  /** The document itself, for the kinds that are confirmed in the list. */
  readonly details?: {
    readonly what: string;
    readonly status: string | null;
    readonly reference: string | null;
    readonly on: string | null;
    readonly who: string | null;
    readonly countryCode: string | null;
    readonly money: {
      readonly amount: string;
      readonly currency: string;
      readonly eur: string | null;
    } | null;
    readonly siteIds: readonly string[];
  };
  /** A decided form answer: `label` is the question, `before` is null when it had no answer. */
  readonly change?: {
    readonly labelZh: string;
    readonly type: string;
    readonly before: unknown;
    readonly after: unknown;
  };
  /** R49: a value of a store that sources state otherwise. */
  readonly stated?: {
    readonly fact: StatedFact;
    readonly used: string | null;
    readonly values: readonly string[];
    readonly source: string;
    readonly sensors?: StatedSensors | null;
  };
  readonly decided?: {
    readonly decision: 'confirmed' | 'accepted' | 'rejected' | 'returned';
    readonly by: string;
    readonly at: string;
    readonly reason: string | null;
  };
}
/** Records confirmed or decided in the last seven days, the latest first. */
export async function loadDecidedRecords(): Promise<Confirmation[] | undefined> {
  return getOrForbidden<Confirmation[]>('/api/confirmations?state=decided');
}
/** Where each kind is confirmed (the same endpoints its own page uses); form answers are decided on the Forms tab. */
const CONFIRM_PATH: Record<string, string> = {
  commercial: 'commercial',
  countryCompliance: 'country-compliance',
  installerQuote: 'installer-quotes',
  supplierInvoice: 'installer-invoices',
  installerDocument: 'installer-documents',
  file: 'files',
  shipment: 'shipments',
};
/** A record nobody has confirmed goes to the archive with the reason. */
export const canRejectHere = (kind: string) => kind in CONFIRM_PATH;
export const rejectPending = (kind: string, id: string, reason: string): Promise<WriteOutcome> =>
  kind === 'commercial'
    ? archiveCommercial(id, reason)
    : send('POST', `/api/${CONFIRM_PATH[kind] ?? ''}/${encodeURIComponent(id)}/reject`, { reason });
export const canConfirmHere = (kind: string) => kind in CONFIRM_PATH;
export const confirmPending = (kind: string, id: string) =>
  send('POST', `/api/${CONFIRM_PATH[kind] ?? ''}/${encodeURIComponent(id)}/confirm`, {}, true);
export async function loadConfirmations(): Promise<Confirmation[] | null> {
  const res = await fetch('/api/confirmations', { credentials: 'same-origin' });
  if (res.status === 403) return null;
  if (!res.ok) throw new Error(`GET confirmations → ${String(res.status)}`);
  return (await res.json()) as Confirmation[];
}
export async function decideAiProposal(
  id: string,
  body: Record<string, unknown>,
): Promise<WriteOutcome | 'conflict'> {
  const res = await fetch(`/api/proposals/${encodeURIComponent(id)}/decide`, {
    method: 'POST',
    credentials: 'same-origin',
    // A decision still held for "Undo" is sent when the person leaves the page.
    keepalive: true,
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (res.status === 403) return 'forbidden';
  if (res.status === 409) return 'conflict';
  if (res.status === 400 || res.status === 404) return 'invalid';
  if (!res.ok) throw new Error(`POST decide → ${String(res.status)}`);
  return 'ok';
}

async function send(
  method: string,
  path: string,
  body: unknown,
  /** Held for "Undo", so it may leave while the page closes. */
  keepalive = false,
): Promise<WriteOutcome> {
  const res = await fetch(path, {
    method,
    keepalive,
    credentials: 'same-origin',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  return writeOutcome(res, method, path);
}

function writeOutcome(res: Response, method: string, path: string): WriteOutcome {
  if (res.status === 403) return 'forbidden';
  if (res.status === 400 || res.status === 404) return 'invalid';
  if (!res.ok) throw new Error(`${method} ${path} → ${String(res.status)}`);
  return 'ok';
}

export interface LinkedStore {
  readonly siteId: string;
  readonly projectId: string;
  readonly name: string;
}
export interface CommercialRecord {
  readonly id: string;
  readonly kind: 'client_quote' | 'client_po' | 'dpia' | 'client_invoice' | 'price_list';
  readonly reference: string | null;
  readonly status: string;
  readonly recordDate: string;
  readonly money: { amount: string; currency: string; eur: string; fxRate: string; fxDate: string } | null;
  readonly proposedVia: 'web' | 'ai';
  readonly confirmed: boolean;
  /** D-45: the part of the work a PO or invoice covers. */
  readonly part: 'all' | 'hardware' | 'installation';
  /** P3: further stores a batch PO or invoice covers; and, for a record entered on another store, that store. */
  readonly linkedSites: readonly LinkedStore[];
  readonly linkedFrom: LinkedStore | null;
  /** This store's part of a record over several stores; `eur` null: no sensors and work for this store (D-78). */
  readonly share: { readonly eur: string | null } | null;
}
export const linkStores = (recordId: string, siteIds: string[]) =>
  send('POST', `/api/commercial/${encodeURIComponent(recordId)}/sites`, { siteIds });
export const unlinkStore = (recordId: string, siteId: string, reason: string) =>
  send('POST', `/api/commercial/${encodeURIComponent(recordId)}/sites/${encodeURIComponent(siteId)}/unlink`, {
    reason,
  });

/** E13: a site's commercial records; undefined when the role may not see them. */
export async function loadCommercial(siteId: string): Promise<CommercialRecord[] | undefined> {
  const res = await fetch(`/api/sites/${encodeURIComponent(siteId)}/commercial`, {
    credentials: 'same-origin',
  });
  if (res.status === 403) return undefined;
  if (!res.ok) throw new Error(`GET commercial → ${String(res.status)}`);
  return (await res.json()) as CommercialRecord[];
}

export interface CommercialPortfolioRow {
  readonly siteId: string;
  readonly projectId: string;
  /** D-68: quotations issued to the client. */
  readonly quoteCount: number;
  readonly quoteEur: string;
  readonly poCount: number;
  readonly poEur: string;
  /** A document covers this store but OCS has no sensors and work for it: no share (D-78). */
  readonly noFacts: boolean;
  /** POs entered here that are below our amounts for their stores. */
  readonly poExceeded: readonly { readonly po: string; readonly quoted: string; readonly currency: string }[];
  readonly invoicedEur: string;
  readonly paidEur: string;
  readonly dpia: string | null;
  readonly lpa: string | null;
  readonly priceEur: string | null;
  readonly proposals: number;
}

/** E13 overview: commercial status of every site the user may see; undefined when the role may not. */
export async function loadCommercialPortfolio(): Promise<CommercialPortfolioRow[] | undefined> {
  const res = await fetch('/api/commercial', { credentials: 'same-origin' });
  if (res.status === 403) return undefined;
  if (!res.ok) throw new Error(`GET commercial → ${String(res.status)}`);
  return (await res.json()) as CommercialPortfolioRow[];
}

/** P4 (D-45 (3)): a client's DPIA / LPA per country and whether it agrees them per store or per country. */
export interface CountryCompliance {
  readonly scope: 'site' | 'country';
  readonly records: readonly {
    readonly id: string;
    readonly countryCode: string;
    readonly kind: 'dpia' | 'lpa';
    readonly status: 'pending' | 'approved' | 'rejected';
    readonly reference: string | null;
    readonly recordDate: string;
    readonly confirmed: boolean;
  }[];
}
/** Undefined when the role may not see it (403). */
export async function loadCountryCompliance(clientId: string): Promise<CountryCompliance | undefined> {
  const res = await fetch(`/api/clients/${encodeURIComponent(clientId)}/country-compliance`, {
    credentials: 'same-origin',
  });
  if (res.status === 403) return undefined;
  if (!res.ok) throw new Error(`GET country compliance → ${String(res.status)}`);
  return (await res.json()) as CountryCompliance;
}
export const proposeCountryRecord = (clientId: string, input: Record<string, unknown>) =>
  send('POST', `/api/clients/${encodeURIComponent(clientId)}/country-compliance`, input);
export const confirmCountryRecord = (recordId: string) =>
  send('POST', `/api/country-compliance/${encodeURIComponent(recordId)}/confirm`, {});
export const setComplianceScope = (clientId: string, scope: string) =>
  send('POST', `/api/clients/${encodeURIComponent(clientId)}/compliance-scope`, { scope });

/** D-98: whether this client approves every calibration first. */
/** D-106: the clients in the archive; archiving and restoring take a reason. */
export const loadArchivedClients = () => getJson<ClientSummary[]>('/api/clients?archived=true');
export async function saveClientArchived(
  clientId: string,
  archived: boolean,
  reason: string,
): Promise<WriteOutcome | 'conflict'> {
  const res = await fetch(`/api/clients/${encodeURIComponent(clientId)}/archived`, {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ archived, reason }),
  });
  if (res.status === 409) return 'conflict';
  return writeOutcome(res, 'POST', 'client archive');
}
export const saveCalibrationApproval = (clientId: string, required: boolean) =>
  send('POST', `/api/clients/${encodeURIComponent(clientId)}/calibration-approval`, { required });

/** D-60: one line of a store's installation plan — a catalogue code, or a free-text model before D-60. */
export type PlanLine =
  { readonly code: string; readonly count: number } | { readonly model: string; readonly count: number };
/** P1 (D-43), D-60: a store's installation plan — the active version and the earlier ones. */
interface ProposalVersion {
  readonly version: number;
  readonly proposalRef: string;
  readonly items: readonly PlanLine[];
  readonly sensors: number;
  readonly savedOn: string;
  readonly savedBy: string;
  readonly changes: readonly { item: string; from: number; to: number }[];
}
export interface SiteProposal {
  readonly active: ProposalVersion | null;
  readonly earlier: readonly ProposalVersion[];
  readonly catalogue: readonly {
    code: string;
    kind: 'sensor' | 'edge' | 'accessory';
    model: string | null;
  }[];
}
/** Undefined when the role may not see it (403). */
export async function loadProposal(siteId: string): Promise<SiteProposal | undefined> {
  const res = await fetch(`/api/sites/${encodeURIComponent(siteId)}/proposal`, {
    credentials: 'same-origin',
  });
  if (res.status === 403) return undefined;
  if (!res.ok) throw new Error(`GET proposal → ${String(res.status)}`);
  return (await res.json()) as SiteProposal;
}
export async function saveProposal(
  siteId: string,
  input: Record<string, unknown>,
): Promise<WriteOutcome | number[]> {
  const path = `/api/sites/${encodeURIComponent(siteId)}/proposal`;
  const res = await fetch(path, {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(input),
  });
  if (res.status === 422) {
    const body = (await res.json()) as { pointNos?: number[] };
    if (body.pointNos?.length) return body.pointNos;
  }
  return writeOutcome(res, 'POST', path);
}

export async function addCommercial(siteId: string, input: Record<string, unknown>): Promise<WriteOutcome> {
  const path = `/api/sites/${encodeURIComponent(siteId)}/commercial`;
  const res = await fetch(path, {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(input),
  });
  // 409: this quotation number is already recorded for the client (D-68).
  return res.status === 409 ? 'invalid' : writeOutcome(res, 'POST', path);
}

export function confirmCommercial(recordId: string): Promise<WriteOutcome> {
  return send('POST', `/api/commercial/${encodeURIComponent(recordId)}/confirm`, {});
}

export function archiveCommercial(recordId: string, reason: string): Promise<WriteOutcome> {
  return send('POST', `/api/commercial/${encodeURIComponent(recordId)}/archive`, { reason });
}

export interface InstallerQuote {
  readonly id: string;
  readonly installer: string;
  readonly amount: string;
  readonly currency: string;
  readonly eur: string;
  readonly validUntil: string | null;
  readonly confirmed: boolean;
  /** R29 (D-44): per sensor against the average of comparable quotes; null until confirmed, percentages null below 3. */
  readonly vsAverage: { readonly labourPercent: number | null; readonly totalPercent: number | null } | null;
}
export interface InstallerJob {
  readonly id: string;
  readonly installer: string | null;
  readonly scope: 'partial' | 'full';
  readonly sensorCount: number;
  readonly sowVersion: string | null;
  readonly scheduledOn: string | null;
  readonly status: string;
  readonly quotes: readonly InstallerQuote[];
  readonly invoices: readonly InstallerInvoice[];
}
/** E12 AC7: an installer invoice of a job, with its check and payment request. */
export interface InstallerInvoice {
  readonly id: string;
  readonly installer: string;
  readonly reference: string;
  readonly invoiceDate: string;
  readonly amount: string;
  readonly currency: string;
  readonly eur: string;
  readonly status: 'received' | 'checked' | 'disputed' | 'payment_requested';
  readonly note: string | null;
  readonly paymentRef: string | null;
  readonly sourceRef: string | null;
  readonly confirmed: boolean;
}
/** E12 AC7: check an invoice; a refusal carries the reasons (amounts against the approved quote, the visit). */
export async function checkInstallerInvoice(
  invoiceId: string,
  body: { outcome: 'checked' | 'disputed'; note?: string },
): Promise<{ outcome: 'ok' | 'forbidden' | 'invalid' | 'rule' | 'conflict'; reason?: string }> {
  const res = await fetch(`/api/installer-invoices/${encodeURIComponent(invoiceId)}/check`, {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (res.status === 422)
    return { outcome: 'rule', reason: ((await res.json()) as { message: string }).message };
  if (res.status === 403) return { outcome: 'forbidden' };
  if (res.status === 409) return { outcome: 'conflict' };
  if (res.status === 400 || res.status === 404) return { outcome: 'invalid' };
  if (!res.ok) throw new Error(`POST check → ${String(res.status)}`);
  return { outcome: 'ok' };
}

/** E12: a site's installer jobs with their quotes, cheapest first in EUR; undefined when the role may not see them. */
export async function loadInstallerJobs(siteId: string): Promise<InstallerJob[] | undefined> {
  const res = await fetch(`/api/sites/${encodeURIComponent(siteId)}/installer-jobs`, {
    credentials: 'same-origin',
  });
  if (res.status === 403) return undefined;
  if (!res.ok) throw new Error(`GET installer-jobs → ${String(res.status)}`);
  return (await res.json()) as InstallerJob[];
}

/** E12 AC2: the site page of the installer's scope of work. */
export interface InstallerPage {
  readonly clientId: string;
  readonly projectId: string;
  readonly storeName: string;
  readonly cityName: string;
  readonly countryCode: string;
  readonly plannedInstallationDate: string | null;
  readonly jobs: readonly {
    readonly scope: 'partial' | 'full';
    readonly sensorCount: number;
    readonly sowVersion: string | null;
  }[];
  readonly devices: readonly { readonly item: string; readonly count: number }[];
  readonly facts: readonly { readonly label: string; readonly answer: string | null }[];
  readonly readiness: readonly { readonly label: string; readonly answer: string | null }[];
  readonly missing: readonly string[];
  /** I10: what the store's firewall must open; null when no list is chosen for the client and country. */
  readonly firewall: readonly NetworkLine[] | null;
  /** The copy its installer sees in the cabinet; `changed` once the page says something else. */
  readonly shown: { readonly at: string; readonly changed: boolean } | null;
  readonly cabinetOpen: boolean;
}
export async function loadInstallerPage(siteId: string): Promise<InstallerPage | undefined> {
  const res = await fetch(`/api/sites/${encodeURIComponent(siteId)}/installer-page`, {
    credentials: 'same-origin',
  });
  if (res.status === 403) return undefined;
  if (!res.ok) throw new Error(`GET installer-page → ${String(res.status)}`);
  return (await res.json()) as InstallerPage;
}

/** E12: installer companies to choose from (internal names, staff only). */
export function loadInstallerPartners(): Promise<PartnerChoice[]> {
  return getJson('/api/installer-partners');
}

/** E12 writes: 'rule' = refused by a supplier rule (P-12) or the status order (422), 'conflict' = already done. */
/** PC AC1: the signed-in installer's own jobs; undefined while external access is closed. */
export interface PartnerJob {
  readonly id: string;
  readonly projectId: string;
  readonly store: string;
  readonly city: string;
  readonly countryCode: string;
  readonly scope: 'partial' | 'full';
  readonly sensorCount: number;
  readonly sowVersion: string | null;
  readonly sowSentOn: string | null;
  readonly scheduledOn: string | null;
  readonly status: string;
}
export const loadPartnerJobs = () =>
  getOrForbidden<{ readonly jobs: readonly PartnerJob[] }>('/api/partner/jobs');

/** PC (D-83): the points of one own job and what became of the last reading there. */
export interface PartnerPoint {
  readonly id: string;
  readonly pointNo: number;
  readonly model: string;
  readonly location: string | null;
  readonly zone: string | null;
  readonly reading: {
    readonly code: string;
    readonly state: 'waiting' | 'confirmed' | 'refused';
    readonly reason: string | null;
  } | null;
}
export interface PartnerStorePage extends Pick<InstallerPage, 'devices' | 'facts' | 'readiness'> {
  readonly firewall: readonly Pick<NetworkLine, 'hosts' | 'ip' | 'ports'>[];
  readonly shownAt: string;
}
export const loadPartnerStore = (jobId: string) =>
  getOrForbidden<{ readonly page: PartnerStorePage | null }>(
    `/api/partner/jobs/${encodeURIComponent(jobId)}/store`,
  );
const partnerPointsPath = (jobId: string) => `/api/partner/jobs/${encodeURIComponent(jobId)}/points`;
export const loadPartnerPoints = (jobId: string) =>
  getOrForbidden<{ readonly points: readonly PartnerPoint[] }>(partnerPointsPath(jobId));
export const sendReading = (jobId: string, pointId: string, code: string) =>
  send('POST', `${partnerPointsPath(jobId)}/${encodeURIComponent(pointId)}/readings`, { code });

/** D-83 (3): what installers read at the points of a store, for the PM. */
export interface InstallerReading {
  readonly id: string;
  readonly pointNo: number;
  readonly model: string;
  readonly location: string | null;
  readonly code: string;
  readonly note: string | null;
  readonly readAt: string;
}
export interface ConfirmedReadings {
  readonly confirmed: number;
  readonly refused: readonly { readonly readingId: string; readonly message: string }[];
}
const readingsPath = (siteId: string) => `/api/sites/${encodeURIComponent(siteId)}/installer-readings`;
export const loadInstallerReadings = (siteId: string) =>
  getOrForbidden<{ readonly readings: readonly InstallerReading[] }>(readingsPath(siteId));
export async function confirmReadings(siteId: string, readingIds: readonly string[]) {
  const res = await fetch(`${readingsPath(siteId)}/confirm`, {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ readingIds }),
  });
  if (res.status === 403) return 'forbidden' as const;
  return res.ok ? ((await res.json()) as ConfirmedReadings) : ('failed' as const);
}
export async function refuseReading(siteId: string, readingId: string, reason: string) {
  const path = `${readingsPath(siteId)}/${encodeURIComponent(readingId)}/refuse`;
  const outcome = await send('POST', path, { reason });
  return outcome === 'ok' ? 'refused' : outcome === 'forbidden' ? 'forbidden' : 'failed';
}

/** PC AC2 (D-50): the people an installer sends to a job. */
export interface CrewMember {
  readonly firstName: string;
  readonly lastName: string;
  readonly phone: string;
  readonly vehicle: string | null;
  /** D-101: the number, for the letter to the store; a list from before it has none. */
  readonly passport?: string | null;
}
export interface Crew {
  readonly id: string;
  readonly members: readonly CrewMember[];
  readonly state: 'waiting' | 'confirmed' | 'refused';
  readonly reason: string | null;
}
export interface SiteCrew extends Crew {
  readonly jobId: string;
  readonly installer: string;
  readonly scheduledOn: string | null;
}
const partnerCrewPath = (jobId: string) => `/api/partner/jobs/${encodeURIComponent(jobId)}/crew`;
export const loadPartnerCrew = (jobId: string) =>
  getOrForbidden<{ readonly crew: Crew | null }>(partnerCrewPath(jobId));
export const sendCrew = (jobId: string, members: readonly CrewMember[]) =>
  send('POST', partnerCrewPath(jobId), { members });
export const loadSiteCrews = (siteId: string) =>
  getOrForbidden<{
    readonly crews: readonly SiteCrew[];
    readonly coming: readonly Pick<SiteCrew, 'jobId' | 'installer' | 'scheduledOn'>[];
  }>(`/api/sites/${encodeURIComponent(siteId)}/installer-crews`);
export const recordCrew = (jobId: string, members: readonly CrewMember[]) =>
  send('POST', `/api/installer-jobs/${encodeURIComponent(jobId)}/crew`, { members });
export const settleCrew = (
  jobId: string,
  crewId: string,
  input: { outcome: 'confirmed' | 'refused'; reason?: string },
) =>
  send(
    'POST',
    `/api/installer-jobs/${encodeURIComponent(jobId)}/crew/${encodeURIComponent(crewId)}/settle`,
    input,
  );

/** PC AC4: what the installer sent for one own job; `open` is false while the server takes no files. */
export interface PartnerFiles {
  readonly files: readonly { readonly id: string; readonly name: string; readonly confirmed: boolean }[];
  readonly open: boolean;
}
const partnerFilesPath = (jobId: string) => `/api/partner/jobs/${encodeURIComponent(jobId)}/files`;
export const loadPartnerFiles = (jobId: string) => getOrForbidden<PartnerFiles>(partnerFilesPath(jobId));
const VISIT_FILE_OUTCOME = {
  201: 'ok',
  409: 'again',
  413: 'too_big',
  415: 'type',
  422: 'virus',
  503: 'off',
} as const;
export type VisitFileOutcome = (typeof VISIT_FILE_OUTCOME)[keyof typeof VISIT_FILE_OUTCOME] | 'failed';
export async function sendVisitFile(jobId: string, file: File): Promise<VisitFileOutcome> {
  const body = new FormData();
  body.set('file', file);
  const res = await fetch(partnerFilesPath(jobId), { method: 'POST', credentials: 'same-origin', body });
  return res.status in VISIT_FILE_OUTCOME
    ? VISIT_FILE_OUTCOME[res.status as keyof typeof VISIT_FILE_OUTCOME]
    : 'failed';
}
export const takeBackVisitFile = (jobId: string, fileId: string) =>
  send('POST', `${partnerFilesPath(jobId)}/${encodeURIComponent(fileId)}/take-back`, {});

/** PC AC1: 'closed' while external access waits for its security review. */
export async function invitePartnerUser(
  partnerId: string,
  email: string,
): Promise<{ link: string; emailed: boolean } | 'closed' | 'forbidden' | 'invalid' | 'conflict'> {
  const res = await fetch(`/api/partners/${encodeURIComponent(partnerId)}/users`, {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email }),
  });
  if (res.status === 403) return 'forbidden';
  if (res.status === 409)
    return ((await res.json()) as { error?: string }).error === 'closed' ? 'closed' : 'conflict';
  if (res.status === 400 || res.status === 404) return 'invalid';
  if (!res.ok) throw new Error(`POST partner user → ${String(res.status)}`);
  return (await res.json()) as { link: string; emailed: boolean };
}

export async function installerWrite(
  path: string,
  body: Record<string, unknown>,
): Promise<'ok' | 'forbidden' | 'invalid' | 'rule' | 'conflict'> {
  const res = await fetch(`/api/${path}`, {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (res.status === 403) return 'forbidden';
  if (res.status === 422) return 'rule';
  if (res.status === 409) return 'conflict';
  if (res.status === 400 || res.status === 404) return 'invalid';
  if (!res.ok) throw new Error(`POST ${path} → ${String(res.status)}`);
  return 'ok';
}

/** D-36: a task in a project for one staff member, with a due date. */
export function createSiteAction(
  siteId: string,
  input: { title: string; owner: { userId: string }; due: string; nextStep?: boolean },
): Promise<WriteOutcome> {
  return send('POST', `/api/sites/${encodeURIComponent(siteId)}/actions`, input);
}

/** D-69: this open action becomes the store's next step. */
export function chooseNextStep(actionId: string): Promise<WriteOutcome> {
  return send('POST', `/api/actions/${encodeURIComponent(actionId)}/next-step`, {});
}

/** D-36: mark an action done — its owner, or a director or PM. */
export function completeActionOf(actionId: string): Promise<WriteOutcome> {
  return send('POST', `/api/actions/${encodeURIComponent(actionId)}/complete`, {});
}

/** D-31: firmware and/or algorithm version on devices of a project. */
export function saveVersions(
  siteId: string,
  input: { deviceIds: readonly string[]; firmware?: string; algorithmVersion?: string },
): Promise<WriteOutcome> {
  return send('POST', `/api/sites/${encodeURIComponent(siteId)}/devices/versions`, input);
}

/** D-31: a known problem of one firmware of one model (R&D). */
export function saveFirmwareIssue(input: {
  model: string;
  /** One version, or the start of the SNs of a batch (I9); at least one of them. */
  firmware?: string;
  snPrefix?: string;
  summary: string;
  severity: 'info' | 'degraded' | 'critical';
  source?: string;
}): Promise<WriteOutcome> {
  return send('POST', '/api/firmware-issues', input);
}
export const archiveFirmwareIssue = (id: string, reason: string) =>
  send('POST', `/api/firmware-issues/${encodeURIComponent(id)}/archive`, { reason });

/** E4 AC1 / D-29: register a device by SN (fallback to the platform sync). R6 refuses a duplicate SN (422). */
export async function registerSiteDevice(
  siteId: string,
  input: { sn: string; model: string },
): Promise<WriteOutcome | 'duplicate'> {
  const res = await fetch(`/api/sites/${encodeURIComponent(siteId)}/devices`, {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(input),
  });
  if (res.status === 403) return 'forbidden';
  if (res.status === 422) return 'duplicate';
  if (res.status === 400 || res.status === 404) return 'invalid';
  if (!res.ok) throw new Error(`POST device → ${String(res.status)}`);
  return 'ok';
}

/** D-70: where the proof of a step is. */
export type EvidenceKind = 'email' | 'file' | 'record';

/** D-70: how far a store's checklist is; the open items are missing or block. */
export interface StepChecklist {
  readonly total: number;
  readonly settled: number;
  readonly open: readonly { readonly key: string; readonly labelEn: string; readonly labelZh: string }[];
}

export interface SiteLifecycle {
  readonly checklists: Record<'readiness_confirmed' | 'go_no_go' | 'accepted', StepChecklist | null> & {
    /** Which forms hold the site data, and what the client has not answered. */
    readonly card_complete: (StepChecklist & { readonly forms: readonly string[] }) | null;
  };
  readonly stage: string | null;
  readonly steps: readonly {
    readonly id: string;
    readonly step: string;
    readonly doneOn: string;
    readonly evidence: string | null;
    readonly evidenceKind: EvidenceKind | null;
    readonly note: string | null;
  }[];
  readonly baseSteps: readonly string[];
  readonly optionalSteps: readonly string[];
  readonly template: { readonly id: string; readonly name: string } | null;
  readonly gates: readonly {
    readonly key: string;
    readonly name: string;
    readonly status: 'passed' | 'current' | 'not_started';
    readonly doneOn: string | null;
    /** R48: no confirmed PO; only a director closes the gate, with a reason. */
    readonly needsPo?: boolean;
    /** What to record to pass it: the gate itself, or the base step that says the same. */
    readonly step: string;
  }[];
  readonly plannedInstallationDate: string | null;
  readonly workingDaysToInstallation: number | null;
  /** Linked cameras while the installation, whose day has come, is not recorded; 0 = nothing to record. */
  readonly camerasToRecord?: number;
  readonly readinessAtRisk: boolean;
  /** R8: when the planned date was agreed with the market; null = not agreed. */
  readonly installationAgreedOn: string | null;
}

export async function loadLifecycle(siteId: string): Promise<SiteLifecycle | undefined> {
  const res = await fetch(`/api/sites/${encodeURIComponent(siteId)}/lifecycle`, {
    credentials: 'same-origin',
  });
  if (res.status === 403) return undefined;
  if (!res.ok) throw new Error(`GET lifecycle → ${String(res.status)}`);
  return (await res.json()) as SiteLifecycle;
}

/** 'rule': refused by SOP-DEL-04 / E3 (order, evidence, card first); 'conflict': already recorded. */
export async function writeLifecycle(
  method: 'POST' | 'PUT',
  siteId: string,
  path: 'steps' | 'steps/correct' | 'installation' | 'installation/agree',
  body: Record<string, string | boolean>,
): Promise<'ok' | 'forbidden' | 'rule' | 'conflict' | 'invalid'> {
  const res = await fetch(`/api/sites/${encodeURIComponent(siteId)}/${path}`, {
    method,
    credentials: 'same-origin',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (res.status === 403) return 'forbidden';
  if (res.status === 422) return 'rule';
  if (res.status === 409) return 'conflict';
  if (res.status === 400 || res.status === 404) return 'invalid';
  if (!res.ok) throw new Error(`${method} ${path} → ${String(res.status)}`);
  return 'ok';
}

export interface ProgrammeTrackerRow {
  readonly siteId: string;
  readonly projectId: string;
  readonly name: string;
  readonly clientId: string;
  readonly programmeId: string | null;
  readonly countryCode: string;
  readonly cityName: string;
  readonly standard: 'L' | 'S';
  readonly stage: string | null;
  readonly gates: readonly SiteLifecycle['gates'][number][];
  readonly plannedInstallationDate: string | null;
  readonly workingDaysToInstallation: number | null;
  readonly camerasToRecord?: number;
  readonly readinessAtRisk: boolean;
  readonly status: StoreStatus;
  /** R49: a source states another installation date and nobody settled it yet. */
  readonly dateToConfirm?: boolean;
  /** The date each step was done, by step (SOP-DEL-04 §1). */
  readonly stepDates?: Readonly<Record<string, string>>;
}

/**
 * E11 AC3: the programme tracker, every project the user may see; undefined when the role may not. The API filters
 * (review of #133), so the screen and its CSV export always show the same rows.
 */
export async function loadProgrammeTracker(
  filter: { clientId?: string; countryCode?: string } = {},
): Promise<ProgrammeTrackerRow[] | undefined> {
  const query = new URLSearchParams(filter);
  const res = await fetch(`/api/programme-tracker?${query.toString()}`, { credentials: 'same-origin' });
  if (res.status === 403) return undefined;
  if (!res.ok) throw new Error(`GET programme-tracker → ${String(res.status)}`);
  return (await res.json()) as ProgrammeTrackerRow[];
}

export interface GateTemplate {
  readonly id: string;
  readonly clientId: string | null;
  readonly programmeId: string | null;
  readonly countryCode: string | null;
  readonly name: string;
  readonly gates: readonly { readonly key: string; readonly name: string; readonly readinessDays?: number }[];
  readonly since: string;
}

/** D-32: active gate templates; undefined when the role may not see them. */
export async function loadGateTemplates(): Promise<GateTemplate[] | undefined> {
  const res = await fetch('/api/gate-templates', { credentials: 'same-origin' });
  if (res.status === 403) return undefined;
  if (!res.ok) throw new Error(`GET gate-templates → ${String(res.status)}`);
  return (await res.json()) as GateTemplate[];
}

/** D-32: save the gates of a scope (replaces its active template) — director or above. */
export function saveGateTemplateOf(input: {
  clientId: string | null;
  countryCode: string | null;
  name: string;
  gates: readonly { key: string; name: string; readinessDays?: number }[];
}): Promise<WriteOutcome> {
  return send('POST', '/api/gate-templates', input);
}

export function archiveGateTemplateOf(id: string): Promise<WriteOutcome> {
  return send('POST', `/api/gate-templates/${encodeURIComponent(id)}/archive`, {});
}

export type CardStatus = 'draft' | 'submitted' | 'accepted' | 'accepted_with_conditions' | 'returned';
export interface HandoverCardView {
  readonly id: string;
  readonly version: number;
  readonly status: CardStatus;
  readonly package: 'full' | 'light';
  readonly content: SavedLists & {
    identification?: {
      projectName?: string;
      projectType?: CardType;
      clientLegalEntity?: string;
      siteAddresses?: string;
      salesOwnerId?: string;
    };
  };
  readonly items: readonly {
    readonly code: Code;
    readonly status: 'provided' | 'na';
    readonly value: string | null;
    readonly fileRef: string | null;
    readonly naReason: string | null;
  }[];
  readonly gaps: readonly { readonly code: string; readonly blocking: boolean }[];
  readonly decision: {
    readonly decision: string;
    readonly reasons: string | null;
    readonly conditions: readonly { itemCode: string; text: string; deadline: string; status: string }[];
  } | null;
  readonly conditionalStart: { missingItems: string[]; deadline: string; writtenRef: string } | null;
  /** SOP-DEL-01 §9: the latest dispute of a return on this project; outcome null while open. */
  readonly dispute: {
    readonly reason: string;
    readonly dueOn: string;
    readonly outcome: 'upheld' | 'overturned' | null;
    readonly note: string | null;
  } | null;
}

/** E2: the project's latest Handover Card; null before one exists; undefined when the role may not see it. */
export async function loadHandoverCard(siteId: string): Promise<HandoverCardView | null | undefined> {
  const res = await fetch(`/api/sites/${encodeURIComponent(siteId)}/handover-card`, {
    credentials: 'same-origin',
  });
  if (res.status === 403) return undefined;
  if (!res.ok) throw new Error(`GET handover-card → ${String(res.status)}`);
  return (await res.json()) as HandoverCardView | null;
}

/** D-71: a store's market and, when the handover is switched off there, why and since when. */
export interface HandoverNeeded {
  readonly clientId: string;
  readonly countryCode: string;
  /** `wholeClient` (D-105): off in every country of the client. */
  readonly off: { readonly reason: string; readonly since: string; readonly wholeClient: boolean } | null;
}

export async function loadHandoverNeeded(siteId: string): Promise<HandoverNeeded | undefined> {
  const res = await fetch(`/api/sites/${encodeURIComponent(siteId)}/handover-needed`, {
    credentials: 'same-origin',
  });
  if (res.status === 403) return undefined;
  if (!res.ok) throw new Error(`GET handover-needed → ${String(res.status)}`);
  return (await res.json()) as HandoverNeeded;
}

export async function setHandoverNeeded(
  market: { readonly clientId: string; readonly countryCode: string | null },
  needed: boolean,
  reason: string,
): Promise<boolean> {
  const res = await fetch(`/api/clients/${encodeURIComponent(market.clientId)}/handover-needed`, {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ countryCode: market.countryCode, needed, reason }),
  });
  return res.ok;
}

/** D-107: whether a store is in warranty, until when and by which terms. */
export interface Warranty {
  readonly clientId: string;
  readonly countryCode: string;
  readonly state: 'no_terms' | 'not_started' | 'running' | 'ended';
  readonly from: string | null;
  readonly until: string | null;
  readonly terms: {
    readonly months: number;
    readonly startsAt: 'delivered' | 'installed' | 'accepted';
    readonly reference: string;
    readonly wholeClient: boolean;
  } | null;
}
/** Undefined when the role may not see it. */
export async function loadWarranty(siteId: string): Promise<Warranty | undefined> {
  const res = await fetch(`/api/sites/${encodeURIComponent(siteId)}/warranty`, {
    credentials: 'same-origin',
  });
  if (res.status === 403) return undefined;
  if (!res.ok) throw new Error(`GET warranty → ${String(res.status)}`);
  return (await res.json()) as Warranty;
}
export async function saveWarranty(
  clientId: string,
  terms: { countryCode: string | null; months: number; startsAt: string; reference: string },
): Promise<WriteOutcome | 'conflict'> {
  const res = await fetch(`/api/clients/${encodeURIComponent(clientId)}/warranty`, {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(terms),
  });
  if (res.status === 409) return 'conflict';
  return writeOutcome(res, 'POST', 'warranty');
}

/** E2 writes on a project: 'rule' = refused by the SOP (422), 'conflict' = under review (409). */
export async function intakeWrite(
  siteId: string,
  path:
    | 'handover-card'
    | 'handover-card/submit'
    | 'intake-decision'
    | 'conditional-start'
    | 'intake-dispute'
    | 'intake-dispute/decide',
  body: Record<string, unknown>,
): Promise<'ok' | 'forbidden' | 'invalid' | 'rule' | 'conflict'> {
  const res = await fetch(`/api/sites/${encodeURIComponent(siteId)}/${path}`, {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (res.status === 403) return 'forbidden';
  if (res.status === 422) return 'rule';
  if (res.status === 409) return 'conflict';
  if (res.status === 400 || res.status === 404) return 'invalid';
  if (!res.ok) throw new Error(`POST ${path} → ${String(res.status)}`);
  return 'ok';
}

export interface IntakeRegisterRow {
  readonly projectId: string;
  readonly version: number;
  readonly submittedOn: string;
  readonly decision: 'pending' | 'accepted' | 'accepted_with_conditions' | 'returned';
  readonly decidedOn: string | null;
  readonly returns: number;
  readonly daysToAcceptance: number | null;
}

/** E2 AC6: the Intake Register, optionally one month of submissions; undefined when the role may not see it. */
export async function loadIntakeRegister(month: string): Promise<IntakeRegisterRow[] | undefined> {
  const res = await fetch(`/api/intake-register${month ? `?month=${encodeURIComponent(month)}` : ''}`, {
    credentials: 'same-origin',
  });
  if (res.status === 403) return undefined;
  if (!res.ok) throw new Error(`GET intake-register → ${String(res.status)}`);
  return (await res.json()) as IntakeRegisterRow[];
}

export interface ConnectedAgent {
  readonly clientId: string;
  readonly name: string | null;
  readonly since: string | null;
}

/** D-33: the AI agents the signed-in person connected to OCS. */
export function loadAgents(): Promise<ConnectedAgent[]> {
  return getJson<ConnectedAgent[]>('/api/agents');
}

/** D-33: disconnect an agent — its tokens stop working at once. */
export function revokeAgentAccess(clientId: string): Promise<WriteOutcome> {
  return send('POST', `/api/agents/${encodeURIComponent(clientId)}/revoke`, {});
}

/** D-46: one file of a project, as the Files tab shows it. */
export interface SiteFile {
  readonly id: string;
  readonly name: string;
  readonly ownerType: string;
  /** The record it belongs to, e.g. the PO; null: only the kind was given. */
  readonly ownerId: string | null;
  readonly sopFolder: string;
  readonly version: number;
  readonly sizeBytes: number | null;
  readonly uploadedVia: string;
  readonly createdOn: string;
  readonly confirmed: boolean;
  /** A copy is kept in OCS and opens there. */
  readonly stored: boolean;
  readonly dingtalkUrl: string | null;
  readonly upload: 'none' | 'pending' | 'uploaded' | 'failed';
}

/** D-46: a project's files; undefined when the role may not see them. */
export async function loadFiles(siteId: string): Promise<SiteFile[] | undefined> {
  const res = await fetch(`/api/sites/${encodeURIComponent(siteId)}/files`, { credentials: 'same-origin' });
  if (res.status === 403) return undefined;
  if (!res.ok) throw new Error(`GET files → ${String(res.status)}`);
  return (await res.json()) as SiteFile[];
}

/** D-46 (1): attach a file (multipart). */
export async function attachFile(siteId: string, form: FormData): Promise<WriteOutcome> {
  const res = await fetch(`/api/sites/${encodeURIComponent(siteId)}/files`, {
    method: 'POST',
    credentials: 'same-origin',
    body: form,
  });
  if (res.status === 403) return 'forbidden';
  if (res.status === 400 || res.status === 404 || res.status === 409 || res.status === 422) return 'invalid';
  if (!res.ok) throw new Error(`POST files → ${String(res.status)}`);
  return 'ok';
}

export const confirmFile = (fileId: string) =>
  send('POST', `/api/files/${encodeURIComponent(fileId)}/confirm`, {});
/** D-46 (2): "Put in folder" — the worker uploads it to its DingTalk project folder. */
export const putInFolder = (fileId: string) =>
  send('POST', `/api/files/${encodeURIComponent(fileId)}/upload`, {});
/** E11 AC1: one client's week (Monday date) — projects with steps recorded and planned dates set or moved. */
export interface WeeklyProject {
  readonly siteId: string;
  readonly projectId: string;
  readonly name: string;
  readonly steps: readonly { step: string; doneOn: string; recordedOn: string; enteredLater: boolean }[];
  readonly dates: readonly {
    from: string | null;
    to: string | null;
    changedOn: string;
    enteredLater: boolean;
  }[];
}
export interface WeeklyCommercialChange {
  readonly change: 'added' | 'confirmed' | 'archived';
  readonly on: string;
  readonly siteId: string;
  readonly projectId: string;
  readonly kind: string;
  readonly part: string;
  readonly reference: string | null;
  readonly status: string;
  readonly eur: string | null;
  readonly enteredLater: boolean;
  readonly confirmed: boolean;
}

/** Undefined when the role may not see that part (403). */
async function weekly<T>(path: string, clientId: string, weekStart: string): Promise<T | undefined> {
  const query = new URLSearchParams({ clientId, weekStart });
  const res = await fetch(`/api/${path}?${query.toString()}`, { credentials: 'same-origin' });
  if (res.status === 403) return undefined;
  if (!res.ok) throw new Error(`GET ${path} → ${String(res.status)}`);
  return (await res.json()) as T;
}
export const loadWeeklyProjects = (clientId: string, weekStart: string) =>
  weekly<{ weekEnd: string; projects: WeeklyProject[] }>('weekly-report', clientId, weekStart);
export const loadWeeklyCommercial = (clientId: string, weekStart: string) =>
  weekly<{ changes: WeeklyCommercialChange[] }>('weekly-report/commercial', clientId, weekStart);

export interface TeamFigures {
  readonly teams: readonly {
    readonly team: 'ALG' | 'PLT' | 'FW' | 'DEL' | 'TST';
    readonly added: number;
    readonly etaSet: number;
    readonly daysToEta: number | null;
    readonly etaLate: number;
    readonly slips: number;
    readonly done: number;
    readonly donePromised: number;
    readonly onTime: number;
  }[];
  readonly cases: {
    readonly opened: number;
    readonly complete: number;
    readonly answered: number;
    readonly daysToAnswer: number | null;
    readonly resolved: number;
    readonly reopened: number;
  };
}
/** case-rules "Metrics": one week per team. Undefined when the role may not see it. */
export async function loadTeamFigures(weekStart: string): Promise<TeamFigures | undefined> {
  const res = await fetch(`/api/team-figures?weekStart=${weekStart}`, { credentials: 'same-origin' });
  if (res.status === 403) return undefined;
  if (!res.ok) throw new Error(`GET team-figures → ${String(res.status)}`);
  return (await res.json()) as TeamFigures;
}

/** E4 AC3: stores where the device list, the platform and the arrived shipments do not agree. */
export interface DeviceCheck {
  /** D-81: arrived with a shipment for several stores, not at one of them yet. */
  readonly waiting: readonly { readonly code: string; readonly awb: string; readonly clientCode: string }[];
  readonly checked: number;
  readonly withPlatform: number;
  readonly stores: readonly {
    readonly siteId: string;
    readonly projectId: string;
    readonly name: string;
    readonly clientCode: string;
    readonly findings: readonly {
      readonly kind:
        'not_registered' | 'not_on_platform' | 'arrived_not_listed' | 'listed_elsewhere' | 'no_serial';
      readonly code: string;
      readonly model: string | null;
      readonly awb: string | null;
      readonly otherStore: string | null;
    }[];
  }[];
}
/** `undefined`: the role may not see it. */
export async function loadDeviceCheck(): Promise<DeviceCheck | undefined> {
  const res = await fetch('/api/device-check', { credentials: 'same-origin' });
  if (res.status === 403) return undefined;
  if (!res.ok) throw new Error(`GET device-check → ${String(res.status)}`);
  return (await res.json()) as DeviceCheck;
}

/** E15 AC1 (D-40): a client's active quotation settings per country and model prices. */
export interface QuotationConfig {
  readonly countryCode: string;
  readonly currency: string;
  readonly hourlyRate: string;
  readonly taxMode: 'reverse_charge' | 'ddp_local_vat';
  readonly vatRate: string | null;
  readonly seller: Record<string, string>;
  readonly buyer: Record<string, string>;
  readonly bank: Record<string, string>;
  readonly terms: string[];
  readonly numberPrefix: string;
  /** D-63: the client's installation time standard. */
  readonly hoursPerSensorPartial: string;
  readonly hoursPerSensorFull: string;
  readonly hoursPerStore: string;
  readonly countedModels: readonly string[];
  readonly savedOn: string;
}
export interface ModelPrice {
  readonly model: string;
  readonly unitPrice: string;
  readonly currency: string;
  readonly savedOn: string;
}
/** Undefined when the role may not see them (403). */
export async function loadQuotationSettings(
  clientId: string,
): Promise<{ configs: QuotationConfig[]; prices: ModelPrice[] } | undefined> {
  const res = await fetch(`/api/clients/${encodeURIComponent(clientId)}/quotation-settings`, {
    credentials: 'same-origin',
  });
  if (res.status === 403) return undefined;
  if (!res.ok) throw new Error(`GET quotation settings → ${String(res.status)}`);
  return (await res.json()) as { configs: QuotationConfig[]; prices: ModelPrice[] };
}
export const saveModelPrice = (clientId: string, body: Record<string, unknown>) =>
  send('POST', `/api/clients/${encodeURIComponent(clientId)}/prices`, body);
export const saveQuotationConfig = (clientId: string, body: Record<string, unknown>) =>
  send('POST', `/api/clients/${encodeURIComponent(clientId)}/quotation-settings`, body);

/** E6 / D-53: cases for staff. */
export interface CaseRow {
  readonly id: string;
  readonly number: string;
  readonly clientCode: string;
  readonly title: string;
  readonly priority: string;
  readonly status: string;
  readonly visibility: 'internal' | 'client';
  readonly ownerId: string;
  readonly clientTitle: string | null;
  readonly committedClientDate: string | null;
  readonly siteId: string | null;
  /** On whom a waiting case waits. */
  readonly waitingOn: 'client' | 'partner' | 'other_team' | null;
  /** Teams with an open blocking work item. */
  readonly teams: readonly string[];
  readonly eta: string | null;
}
/** E6 AC2: one team's task under a case. */
export interface WorkItem {
  readonly id: string;
  readonly number: string;
  readonly team: 'ALG' | 'PLT' | 'FW' | 'DEL' | 'TST';
  readonly title: string;
  readonly ownerId: string | null;
  readonly status: string;
  readonly blocking: boolean;
  readonly eta: string | null;
  readonly rejectReason: string | null;
  readonly nextStatuses: readonly string[];
}
export interface CaseDetail extends Omit<CaseRow, 'clientCode' | 'teams'> {
  readonly clientId: string;
  readonly workItems: readonly WorkItem[];
  readonly missingFacts: readonly string[];
  readonly devices: readonly string[];
  readonly nextStatuses: readonly string[];
}
export interface CaseComment {
  readonly id: string;
  readonly authorKind: 'staff' | 'client' | 'ticket_sync';
  readonly team: string | null;
  readonly body: string;
  readonly audience: 'internal' | 'client';
  readonly at: string;
}
async function getOrForbidden<T>(path: string): Promise<T | undefined> {
  const res = await fetch(path, { credentials: 'same-origin' });
  if (res.status === 403) return undefined;
  if (!res.ok) throw new Error(`GET ${path} → ${String(res.status)}`);
  return (await res.json()) as T;
}
/** E6 AC7 (D-65): a ticket of the platform's ticket centre as OCS last read it, and where people or OCS linked it. */
export interface PlatformTicket {
  readonly id: string;
  readonly number: string;
  readonly title: string;
  readonly description: string | null;
  readonly priority: string | null;
  readonly status: string;
  readonly accountName: string | null;
  readonly storeName: string | null;
  readonly storeCode: string | null;
  readonly deviceSn: string | null;
  readonly handlerName: string | null;
  readonly createdAt: string;
  readonly clientId: string | null;
  readonly candidateClientIds: readonly string[];
  readonly links: readonly {
    readonly id: string;
    readonly countryCode: string;
    readonly siteId: string | null;
    readonly projectId: string | null;
    readonly automatic: boolean;
    readonly linkedAt: string;
  }[];
}
export interface TicketList {
  readonly sync: { readonly lastOkAt: string | null };
  readonly more: boolean;
  readonly tickets: readonly PlatformTicket[];
}
export const loadTickets = (siteId?: string) =>
  getJson<TicketList>(`/api/tickets${siteId ? `?siteId=${encodeURIComponent(siteId)}` : ''}`);
export const linkTicket = (
  id: string,
  to: { siteId: string } | { clientId: string; countryCode: string },
): Promise<WriteOutcome> => send('POST', `/api/tickets/${encodeURIComponent(id)}/links`, to);
export const unlinkTicket = (linkId: string): Promise<WriteOutcome> =>
  send('POST', `/api/ticket-links/${encodeURIComponent(linkId)}/archive`, {});

export const loadCases = () => getOrForbidden<CaseRow[]>('/api/cases');
export const loadCase = (id: string) => getOrForbidden<CaseDetail>(`/api/cases/${encodeURIComponent(id)}`);
/** E7: a letter of the case mailbox, as plain text. */
export interface CaseLetter {
  readonly id: string;
  readonly direction: 'in' | 'out';
  readonly subject: string;
  readonly body: string;
  readonly fromAddress: string;
  readonly fromName: string | null;
  readonly attachmentNames: readonly string[];
  /** D-95: those kept in OCS; of any other only the name. */
  readonly files: readonly { readonly id: string; readonly position: number }[];
  readonly sentAt: string;
  readonly receivedAt: string;
}
/** R23: `late` once it has waited over a working day. */
export type InboxLetter = CaseLetter & { readonly late: boolean };
export const loadCaseLetters = (id: string) =>
  getOrForbidden<CaseLetter[]>(`/api/cases/${encodeURIComponent(id)}/mail`);
export const loadMailInbox = () => getOrForbidden<InboxLetter[]>('/api/case-mail');
export const loadCaseThread = (id: string) =>
  getOrForbidden<CaseComment[]>(`/api/cases/${encodeURIComponent(id)}/thread`);
export const addCaseComment = (id: string, input: { team: string; body: string }) =>
  send('POST', `/api/cases/${encodeURIComponent(id)}/comments`, input);
/** Adds the comment and shows it to the client; 'internal' = it was added, but this role may not show it. */
export async function addShownComment(
  id: string,
  input: { team: string; body: string },
): Promise<WriteOutcome | 'internal'> {
  const res = await fetch(`/api/cases/${encodeURIComponent(id)}/comments`, {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(input),
  });
  const added = writeOutcome(res, 'POST', 'case comments');
  if (added !== 'ok') return added;
  const { id: commentId } = (await res.json()) as { id: string };
  const shown = await publishCaseComment(commentId).catch(() => 'failed' as const);
  return shown === 'ok' ? 'ok' : 'internal';
}
export const openCaseToClient = (id: string, clientTitle: string) =>
  send('POST', `/api/cases/${encodeURIComponent(id)}/visibility`, { visibility: 'client', clientTitle });
/** Status or close: 'rule' = refused by the case rules (e.g. a work item is still open). */
export const saveCaseStep = (id: string, step: 'status' | 'close', body: Record<string, unknown>) =>
  installerWrite(`cases/${encodeURIComponent(id)}/${step}`, body);
export const publishCaseComment = (commentId: string) =>
  send('POST', `/api/case-comments/${encodeURIComponent(commentId)}/publish`, {});
export async function openCase(input: Record<string, unknown>): Promise<{ id: string } | WriteOutcome> {
  const res = await fetch('/api/cases', {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(input),
  });
  const outcome = writeOutcome(res, 'POST', '/api/cases');
  return outcome === 'ok' ? ((await res.json()) as { id: string }) : outcome;
}

/** MI-1, D-70: load a form template Vionvision ships; 'conflict' when it is loaded already. */
export async function loadShippedTemplate(
  name:
    | 'market-input-v1'
    | 'site-card-s'
    | 'site-card-l'
    | 'acceptance-s'
    | 'acceptance-l'
    | 'installation-checklist',
): Promise<'ok' | 'forbidden' | 'conflict'> {
  const res = await fetch(`/api/forms/templates/${name}`, {
    method: 'POST',
    credentials: 'same-origin',
  });
  if (res.status === 403) return 'forbidden';
  if (res.status === 409) return 'conflict';
  if (!res.ok) throw new Error(`POST market input template → ${String(res.status)}`);
  return 'ok';
}
/** E14: shipments for staff. */
export interface ShipmentRow {
  readonly id: string;
  readonly clientCode: string;
  readonly countryCode: string;
  readonly carrier: string;
  readonly awb: string;
  readonly purpose: 'installation' | 'spares' | 'replacement';
  readonly status: 'planned' | 'in_transit' | 'customs_hold' | 'delivered' | 'returned' | 'lost';
  readonly eta: string | null;
  readonly deliveredOn: string | null;
  readonly customsIssue: string | null;
  /** When the carrier's tracking last moved it; null while the status is not from the carrier. */
  readonly trackedAt: string | null;
  readonly declared: { readonly amount: string; readonly currency: string } | null;
  readonly consignee: string;
  readonly confirmed: boolean;
  readonly proposedVia: 'web' | 'ai';
  readonly stores: readonly string[];
  readonly devices: number;
  readonly siteIds: readonly string[];
  /** D-81: every device, with the store (Project ID) it is at or packed for; null while nobody knows. */
  readonly packing: readonly { readonly code: string; readonly at: string | null }[];
  readonly notLinked: number;
  readonly withoutMac: number;
}
/** D-77: what a scanned or typed code is by the factory list. */
export interface ReadCode {
  readonly code: string;
  readonly deviceId: string | null;
  readonly sn: string | null;
  readonly model: string | null;
  readonly mac: string | null;
}
export interface FactoryListResult {
  readonly added: number;
  readonly unchanged: number;
  readonly macsAdded: number;
  readonly linked: number;
  readonly conflicts: readonly { readonly deviceId: string; readonly sn: string; readonly reason: string }[];
}
async function sendCodes<T>(path: string, codes: readonly unknown[], more: object = {}) {
  const res = await fetch(path, {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ codes, ...more }),
  });
  if (res.status === 403) return 'forbidden' as const;
  if (res.status === 400 || res.status === 422) return 'invalid' as const;
  if (!res.ok) throw new Error(`POST ${path} → ${String(res.status)}`);
  return (await res.json()) as T;
}
export const checkCodes = (codes: readonly string[]) =>
  sendCodes<ReadCode[]>('/api/device-codes/check', codes);
export const importFactoryList = (codes: readonly object[]) =>
  sendCodes<FactoryListResult>('/api/device-codes', codes, { source: 'factory_list' });
/** D-77: the devices the platform shipped between two days; nothing is saved by this. */
export async function loadPlatformDevices(from: string, to: string) {
  const query = new URLSearchParams({ from, to }).toString();
  const res = await fetch(`/api/device-codes/platform?${query}`, { credentials: 'same-origin' });
  if (res.status === 403) return 'forbidden' as const;
  if (res.status === 400) return 'days' as const;
  if (res.status === 503) return 'off' as const;
  if (!res.ok) return 'failed' as const;
  return ((await res.json()) as { devices: PlatformDevice[] }).devices;
}
export interface PlatformDevice {
  readonly sn: string;
  readonly deviceId: string;
  readonly model: string | null;
  readonly mac: string | null;
}
export const setShipmentDevices = (id: string, input: Record<string, unknown>) =>
  send('POST', `/api/shipments/${encodeURIComponent(id)}/devices`, input);
export const setShipmentStores = (id: string, siteIds: readonly string[]) =>
  send('POST', `/api/shipments/${encodeURIComponent(id)}/stores`, { siteIds });
export async function loadShipments(): Promise<ShipmentRow[] | undefined> {
  const res = await fetch('/api/shipments', { credentials: 'same-origin' });
  if (res.status === 403) return undefined;
  if (!res.ok) throw new Error(`GET shipments → ${String(res.status)}`);
  return (await res.json()) as ShipmentRow[];
}
export const proposeShipment = (input: Record<string, unknown>) => send('POST', '/api/shipments', input);
export const confirmShipment = (id: string, declared?: { amount: string; currency: string }) =>
  send('POST', `/api/shipments/${encodeURIComponent(id)}/confirm`, declared ? { declared } : {});
export const confirmShipmentArrival = (id: string, deliveredOn: string) =>
  send('POST', `/api/shipments/${encodeURIComponent(id)}/arrival`, { deliveredOn });

/** D-57 (2): a project note with its history (staff only; a client gets none). */
export interface ProjectNote {
  readonly id: string;
  readonly body: string;
  readonly visibility: 'internal' | 'client';
  readonly updatedAt: string;
  readonly history: readonly { body: string; visibility: 'internal' | 'client'; at: string }[];
}

export async function loadNotes(siteId: string): Promise<ProjectNote[] | undefined> {
  const res = await fetch(`/api/sites/${encodeURIComponent(siteId)}/notes`, { credentials: 'same-origin' });
  if (res.status === 403) return undefined;
  if (!res.ok) throw new Error(`GET notes → ${String(res.status)}`);
  return (await res.json()) as ProjectNote[];
}
/** Adds a note, or edits one when `noteId` is given. */
export const saveNote = (
  siteId: string,
  input: { noteId?: string; body: string; visibility: 'internal' | 'client' },
) => send('POST', `/api/sites/${encodeURIComponent(siteId)}/notes`, input);
export const archiveNote = (noteId: string) =>
  send('POST', `/api/notes/${encodeURIComponent(noteId)}/archive`, {});

/** MI-2 (D-37): a store's Market Input requests and the templates it can still open. */
export interface SiteForms {
  readonly requests: readonly {
    id: string;
    templateName: string;
    version: number;
    status: string;
    dueOn: string | null;
  }[];
  readonly templates: readonly { id: string; name: string; version: number }[];
}
/** A file the market sent for a question (MI-5); it counts once a person confirmed it (D-46). */
export interface FieldFile {
  readonly id: string;
  readonly name: string;
  readonly sizeBytes: number;
  readonly confirmed: boolean;
}
/** A comment under a question, the market's or Vionvision's (MI-5); `by` is the market's person, for staff. */
export interface FieldComment {
  readonly id: string;
  readonly side: 'market' | 'vionvision';
  readonly body: string;
  readonly at: string;
  readonly by?: string | null;
}
export interface MarketField {
  readonly key: string;
  readonly section: string;
  readonly labelEn: string;
  readonly labelZh: string;
  readonly type: string;
  readonly requirement: string;
  readonly options: readonly string[] | null;
  readonly guidanceEn: string | null;
  readonly guidanceZh: string | null;
  readonly applies: boolean;
  readonly required: boolean;
  readonly pending: boolean;
  readonly answer: { value: unknown; via: string; at: string } | null;
  readonly files: readonly FieldFile[];
  readonly comments: readonly FieldComment[];
  readonly answeredBy: string;
}
/** MI-1 (forms.request.read): one request with its fields, progress, the missing required fields and the TBC ones. */
export interface MarketForm {
  readonly id: string;
  readonly siteId: string;
  readonly status: string;
  readonly dueOn: string | null;
  /** Submitted and not returned: a change needs a reason and is recorded as a revision (MI-6). */
  readonly submitted: boolean;
  /** R43: what changed since the form was accepted and touches a decision already taken. */
  readonly recheck: readonly { key: string; topic: 'date' | 'readiness' | 'visit' | 'network' }[];
  readonly revisions: readonly {
    readonly revision: number;
    readonly at: string;
    readonly via: string;
    readonly by: string | null;
    readonly changes: readonly {
      key: string;
      old: unknown;
      new: unknown;
      reason: string | null;
      /** A file added or taken back, instead of a value. */
      file?: { name: string; added: boolean };
    }[];
  }[];
  readonly template: { name: string; version: number };
  readonly progress: { answered: number; required: number; tbc: number };
  readonly missing: readonly string[];
  readonly tbc: readonly string[];
  /** Fields switched off for this store or its whole market (D-37 decision 4). */
  readonly off: readonly {
    readonly key: string;
    readonly labelEn: string;
    readonly labelZh: string;
    readonly scope: 'store' | 'market' | 'client';
    readonly reason: string;
  }[];
  readonly fields: readonly MarketField[];
}
export type FieldSetting = 'off' | 'on' | 'required' | 'optional';
export const setUpMarketField = (
  requestId: string,
  input: {
    siteId: string;
    field: string;
    appliesTo: 'store' | 'market' | 'client';
    setting: FieldSetting;
    reason: string;
  },
) => send('POST', `/api/forms/requests/${encodeURIComponent(requestId)}/fields`, input);
export const loadSiteForms = (siteId: string) =>
  getOrForbidden<SiteForms>(`/api/sites/${encodeURIComponent(siteId)}/forms`);
export const loadMarketForm = (requestId: string) =>
  getOrForbidden<MarketForm>(`/api/forms/requests/${encodeURIComponent(requestId)}`);
export const openMarketForm = (siteId: string, input: { templateId: string; dueOn?: string }) =>
  send('POST', `/api/sites/${encodeURIComponent(siteId)}/forms`, input);
/** MI-3 (D-56 (2), forms.openProposals.read): an AI agent's open suggested answer, next to the current one. */
export interface MarketProposal {
  readonly id: string;
  readonly field: string;
  readonly labelEn: string;
  readonly labelZh: string;
  readonly type: string;
  readonly value: unknown;
  readonly current: unknown;
  readonly agent: string;
  readonly sourceMessage: string;
  readonly proposedAt: string;
}
export const loadMarketProposals = (requestId: string) =>
  getOrForbidden<MarketProposal[]>(`/api/forms/requests/${encodeURIComponent(requestId)}/proposals`);
export const decideMarketProposal = (
  proposalId: string,
  input: { decision: 'accepted' | 'rejected'; reason?: string },
) => send('POST', `/api/forms/proposals/${encodeURIComponent(proposalId)}/decide`, input);

/** D-61: a personal agent token as listed — never the token itself. */
export interface AgentTokenInfo {
  readonly id: string;
  readonly name: string;
  readonly hint: string;
  readonly expiresAt: string;
  readonly lastUsedAt: string | null;
  readonly active: boolean;
}

export function loadAgentTokens(): Promise<AgentTokenInfo[]> {
  return getJson<AgentTokenInfo[]>('/api/agent-tokens');
}

/** D-61: creates a token; the returned `token` is shown once and never again. */
export async function createAgentToken(name: string, days: number): Promise<{ token: string } | 'invalid'> {
  const res = await fetch('/api/agent-tokens', {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ name, days }),
  });
  if (res.status === 400 || res.status === 403) return 'invalid';
  if (!res.ok) throw new Error(`POST /api/agent-tokens → ${String(res.status)}`);
  return (await res.json()) as { token: string };
}

export function revokeAgentToken(id: string): Promise<WriteOutcome> {
  return send('POST', `/api/agent-tokens/${encodeURIComponent(id)}/revoke`, {});
}

/** Admin: a user with their active roles. */
export interface UserWithRoles {
  readonly id: string;
  readonly name: string;
  readonly email: string;
  readonly kind: 'staff' | 'client' | 'partner';
  readonly roles: string[];
  readonly archived: boolean;
  readonly mfaEnabled: boolean;
  /** The installer company of a partner user (D-83). */
  readonly company: string | null;
}

export function loadUsers(): Promise<UserWithRoles[]> {
  return getJson<UserWithRoles[]>('/api/admin/users');
}

/** A link shown once; `emailed` when OCS also sent it to the person (D-73). */
export interface IssuedLink {
  readonly link: string;
  readonly emailed: boolean;
}

/** Issues a one-time access reset link for a staff user (admin); the link is shown once. */
export async function resetUserAccess(userId: string): Promise<IssuedLink | null> {
  const res = await fetch(`/api/admin/users/${encodeURIComponent(userId)}/reset`, {
    method: 'POST',
    credentials: 'same-origin',
  });
  return res.ok ? ((await res.json()) as IssuedLink) : null;
}

/** ADR-002 §5: ends a person's access at once, or gives it back; the reason is kept in the audit. */
export async function setUserAccess(userId: string, what: 'end' | 'restore', reason: string) {
  const res = await fetch(`/api/admin/users/${encodeURIComponent(userId)}/access/${what}`, {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ reason }),
  });
  return res.ok;
}

/** Sets a staff user's roles; 'invalid' also when it would leave OCS without an admin. */
export async function saveUserRoles(userId: string, roles: readonly string[]): Promise<WriteOutcome> {
  const res = await fetch(`/api/admin/users/${encodeURIComponent(userId)}/roles`, {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ roles }),
  });
  if (res.status === 403) return 'forbidden';
  if (res.status === 400 || res.status === 409) return 'invalid';
  if (!res.ok) throw new Error(`POST roles → ${String(res.status)}`);
  return 'ok';
}

export const saveMarketAnswer = (requestId: string, field: string, value: unknown, reason?: string) =>
  send('POST', `/api/forms/requests/${encodeURIComponent(requestId)}/answers`, {
    answers: [{ field, value }],
    ...(reason ? { reason } : {}),
  });
/** MI-6: accept a submitted form, or return it with what to fix; `send` throws when it was decided already. */
export const reviewForm = (
  requestId: string,
  decision: 'reviewed' | 'returned',
  toFix: readonly { field: string; body: string }[],
) => send('POST', `/api/forms/requests/${encodeURIComponent(requestId)}/review`, { decision, toFix });
export const commentToMarket = (requestId: string, field: string, body: string) =>
  send('POST', `/api/forms/requests/${encodeURIComponent(requestId)}/comments`, { field, body });

/** D-62 / D-63: a store's calculated amount (price list × plan or its own pricing) and the sent quotations covering it. */
export interface StoreAmount {
  readonly siteId: string;
  readonly calculated: {
    readonly amount: string;
    readonly currency: string;
    readonly sensors: number;
    readonly scope: 'partial' | 'full';
    readonly basis: 'standard' | 'planned' | 'actual';
    readonly pricingReason: string | null;
    readonly missingPrices: readonly string[];
  } | null;
  readonly missing: 'settings' | 'plan' | null;
  readonly quotations: readonly {
    number: string;
    part: string;
    currency: string;
    total: string;
    /** It also covers stores outside this list. */
    wider: boolean;
  }[];
}
/** Undefined when the role may not see them (403). */
export async function loadStoreAmounts(
  siteIds: readonly string[],
  part: 'all' | 'hardware' | 'installation',
): Promise<StoreAmount[] | undefined> {
  const res = await fetch('/api/store-amounts', {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ siteIds, part }),
  });
  if (res.status === 403) return undefined;
  if (!res.ok) throw new Error(`POST store-amounts → ${String(res.status)}`);
  return (await res.json()) as StoreAmount[];
}
export const saveSitePricing = (siteId: string, body: Record<string, unknown>) =>
  send('POST', `/api/sites/${encodeURIComponent(siteId)}/pricing`, body);

/** D-66: one market's installer quotes and invoices and, per store, the quoted and invoiced share in EUR with R42. */
export interface MarketCosts {
  readonly documents: readonly {
    readonly id: string;
    readonly kind: 'quote' | 'invoice';
    readonly reference: string;
    readonly documentDate: string;
    readonly partnerId: string;
    readonly amount: string;
    readonly currency: string;
    readonly eurAmount: string;
    readonly confirmed: boolean;
    readonly stores: number;
    /** Recorded on the store's installer job before D-66. */
    readonly fromJob: boolean;
  }[];
  readonly stores: readonly {
    readonly siteId: string;
    readonly projectId: string;
    readonly quotedEur: string | null;
    readonly invoicedEur: string | null;
    readonly differenceEur: string | null;
    readonly outcome: 'done' | 'skipped' | 'partial' | null;
    readonly aboveQuote: boolean;
    readonly plannedInstallationDate: string | null;
    /** I2: where the installer's quote and our plan disagree. */
    readonly planGap: 'quoted_not_planned' | 'quoted_not_open' | 'planned_not_quoted' | null;
  }[];
}

/** D-66: undefined when the role may not see installation costs. */
export async function loadMarketCosts(
  clientId: string,
  countryCode: string,
): Promise<MarketCosts | undefined> {
  const q = new URLSearchParams({ clientId, country: countryCode });
  const res = await fetch(`/api/installation-costs?${q.toString()}`, { credentials: 'same-origin' });
  if (res.status === 403) return undefined;
  if (!res.ok) throw new Error(`GET installation-costs → ${String(res.status)}`);
  return (await res.json()) as MarketCosts;
}

/** Vlad (22 Dec): the director names a store's project manager; null removes it. */
export async function saveSiteStatus(
  siteId: string,
  body: { status: StoreStatus; reason?: string },
): Promise<WriteOutcome | 'conflict'> {
  const res = await fetch(`/api/sites/${encodeURIComponent(siteId)}/status`, {
    method: 'PUT',
    credentials: 'same-origin',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (res.status === 409) return 'conflict';
  return writeOutcome(res, 'PUT', 'site status');
}
export async function savePm(siteId: string, pmId: string | null): Promise<WriteOutcome> {
  const res = await fetch(`/api/sites/${encodeURIComponent(siteId)}/pm`, {
    method: 'PUT',
    credentials: 'same-origin',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ pmId }),
  });
  if (res.status === 403) return 'forbidden';
  if (res.status === 400) return 'invalid';
  if (!res.ok) throw new Error(`PUT pm → ${String(res.status)}`);
  return 'ok';
}

/** Vlad (22 Dec): invite a staff member; the link is shown once; OCS e-mails it when mail is set up (D-73). */
export async function inviteStaff(
  email: string,
  roles: readonly string[],
): Promise<IssuedLink | WriteOutcome> {
  const res = await fetch('/api/users/invitations', {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email, roles }),
  });
  if (res.status === 403) return 'forbidden';
  if (res.status === 400 || res.status === 409) return 'invalid';
  if (!res.ok) throw new Error(`POST invitation → ${String(res.status)}`);
  return (await res.json()) as IssuedLink;
}

/** Top-bar search on the server: device SN / MAC and PO / invoice references (Vlad, 22 Dec). */
export interface ServerSearchHit {
  readonly kind: 'device' | 'commercial';
  readonly siteId: string;
  readonly label: string;
}
export async function searchServer(q: string): Promise<ServerSearchHit[]> {
  const res = await fetch(`/api/search?q=${encodeURIComponent(q)}`, { credentials: 'same-origin' });
  if (!res.ok) throw new Error(`GET search → ${String(res.status)}`);
  return (await res.json()) as ServerSearchHit[];
}

/** Vlad (22 Dec): one PM for many stores; stores that have a PM are skipped unless `replace`. Null: refused. */
export async function savePmBulk(
  siteIds: readonly string[],
  pmId: string,
  replace: boolean,
): Promise<{ assigned: number; skipped: number } | null> {
  const res = await fetch('/api/sites/pm', {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ siteIds, pmId, replace }),
  });
  return res.ok ? ((await res.json()) as { assigned: number; skipped: number }) : null;
}

/** D-98: the engineer of these stores; stores that have another one are skipped unless `replace`. Null: refused. */
export async function saveEngineer(
  siteIds: readonly string[],
  engineerId: string | null,
  replace: boolean,
): Promise<{ assigned: number; skipped: number } | null> {
  const res = await fetch('/api/sites/engineer', {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ siteIds, engineerId, replace }),
  });
  return res.ok ? ((await res.json()) as { assigned: number; skipped: number }) : null;
}

/** D-89: a PM beside the main one, on or off these stores. Null: refused. */
export async function saveExtraPm(
  siteIds: readonly string[],
  userId: string,
  on: boolean,
): Promise<{ changed: number; skipped: number } | null> {
  const res = await fetch('/api/sites/extra-pm', {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ siteIds, userId, on }),
  });
  return res.ok ? ((await res.json()) as { changed: number; skipped: number }) : null;
}

/** I12 (D-58): a question somebody has to decide. */
export interface DecisionQuestion {
  readonly id: string;
  readonly question: string;
  readonly context: string | null;
  readonly options: readonly string[];
  readonly clientCode: string | null;
  readonly siteId: string | null;
  readonly projectId: string | null;
  readonly decider: { readonly userId: string; readonly name: string | null };
  readonly forMe: boolean;
  readonly askedBy: { readonly userId: string; readonly name: string | null };
  readonly due: string;
  readonly overdue: boolean;
  readonly status: 'open' | 'decided' | 'withdrawn';
  readonly answer: string | null;
  readonly reason: string | null;
  readonly closedOn: string | null;
}
export const loadQuestions = () => getJson<DecisionQuestion[]>('/api/decisions');
export const askQuestion = (input: Record<string, unknown>) => send('POST', '/api/decisions', input);
export const answerQuestion = (id: string, answer: string, reason: string) =>
  send('POST', `/api/decisions/${encodeURIComponent(id)}/decide`, { answer, reason });
export const withdrawQuestion = (id: string, reason: string) =>
  send('POST', `/api/decisions/${encodeURIComponent(id)}/withdraw`, { reason });

/** D-59: the installers' own stock. */
export interface InstallerStock {
  readonly items: readonly string[];
  readonly balances: readonly {
    readonly partnerId: string;
    readonly partner: string;
    readonly itemCode: string;
    readonly onHand: number;
    readonly inTransit: number;
  }[];
  readonly recent: readonly {
    readonly id: string;
    readonly partner: string;
    readonly itemCode: string;
    readonly kind: string;
    readonly quantity: number;
    readonly projectId: string | null;
    readonly reason: string | null;
    readonly recordedAt: string;
  }[];
}
export async function loadInstallerStock(): Promise<InstallerStock | 'forbidden'> {
  const res = await fetch('/api/installer-stock', { credentials: 'same-origin' });
  if (res.status === 403) return 'forbidden';
  if (!res.ok) throw new Error(`GET installer-stock → ${String(res.status)}`);
  return (await res.json()) as InstallerStock;
}

/** I6: a role one of us holds in a client's system. */
export interface SystemAccess {
  readonly id: string;
  readonly clientCode: string;
  readonly system: string;
  readonly role: string;
  readonly holder: string | null;
  readonly expiresOn: string | null;
  readonly state: 'holder_left' | 'expired' | 'expiring' | 'held' | 'revoked';
}
export async function loadSystemAccess(): Promise<SystemAccess[] | 'forbidden'> {
  const res = await fetch('/api/system-access', { credentials: 'same-origin' });
  if (res.status === 403) return 'forbidden';
  if (!res.ok) throw new Error(`GET system-access → ${String(res.status)}`);
  return (await res.json()) as SystemAccess[];
}
export const recordSystemAccess = (input: Record<string, unknown>) =>
  send('POST', '/api/system-access', input);
export const changeSystemAccess = (id: string, what: 'extend' | 'revoke', input: Record<string, unknown>) =>
  send('POST', `/api/system-access/${encodeURIComponent(id)}/${what}`, input);

type AccuracyMetric = 'traffic' | 'people_in' | 'people_out' | 'gender' | 'age' | 'queue' | 'engagement';
/** I8: a store's accuracy tests and what its client accepts. */
export interface SiteAccuracy {
  readonly clientId: string;
  readonly thresholds: readonly {
    readonly metric: AccuracyMetric;
    readonly minPercent: number;
    readonly sourceRef: string | null;
  }[];
  readonly tests: readonly {
    readonly id: string;
    /** Empty when the sheet named only the counting point. */
    readonly sn: string | null;
    readonly place: string | null;
    readonly level: 'L1' | 'L2' | 'LD' | null;
    readonly lowTraffic: boolean;
    readonly classes:
      readonly { readonly name: string; readonly system: number; readonly manual: number }[] | null;
    readonly note: string | null;
    readonly metric: AccuracyMetric;
    readonly windowFrom: string;
    readonly windowTo: string;
    readonly systemCount: number;
    readonly manualCount: number;
    readonly percent: number;
    readonly verdict: 'passed' | 'failed' | null;
  }[];
  /** D-108: the result of each counting point: its last test, or the tests a person summed. */
  readonly results: readonly {
    readonly name: string;
    readonly sn: string | null;
    readonly level: 'L1' | 'L2' | 'LD' | null;
    readonly metric: AccuracyMetric;
    readonly systemCount: number;
    readonly manualCount: number;
    readonly classes:
      readonly { readonly name: string; readonly system: number; readonly manual: number }[] | null;
    readonly lowTraffic: boolean;
    readonly windows: readonly { readonly from: string; readonly to: string }[];
    readonly attempts: number;
    readonly percent: number;
    readonly verdict: 'passed' | 'failed' | null;
  }[];
  /** The results summed per level. */
  readonly totals: readonly {
    readonly level: 'L1' | 'L2' | 'LD' | null;
    readonly metric: AccuracyMetric;
    readonly points: number;
    readonly systemCount: number;
    readonly manualCount: number;
    readonly percent: number;
    readonly minPercent: number | null;
    readonly verdict: 'passed' | 'failed' | null;
  }[];
  /** Points whose last test is below what the client accepts. */
  readonly retest: readonly {
    readonly place: string;
    readonly metric: AccuracyMetric;
    readonly percent: number;
  }[];
  readonly notInOperation: readonly {
    readonly id: string;
    readonly place: string;
    readonly reason: string;
  }[];
}
export async function loadAccuracy(siteId: string): Promise<SiteAccuracy | 'forbidden'> {
  const res = await fetch(`/api/sites/${encodeURIComponent(siteId)}/accuracy`, {
    credentials: 'same-origin',
  });
  if (res.status === 403) return 'forbidden';
  if (!res.ok) throw new Error(`GET accuracy → ${String(res.status)}`);
  return (await res.json()) as SiteAccuracy;
}
/** D-76: the log of one device: entries with their photos and files, and its accuracy tests. */
export interface DeviceLog {
  readonly projectId: string;
  readonly sn: string;
  readonly records: readonly {
    readonly id: string;
    readonly projectId: string;
    readonly kind: 'calibration' | 'accuracy' | 'observation';
    readonly happenedAt: string;
    readonly note: string;
    readonly recordedBy: string | null;
    readonly files: readonly { readonly id: string; readonly name: string; readonly mimeType: string }[];
  }[];
  readonly tests: SiteAccuracy['tests'];
}
const deviceLogPath = (siteId: string) => `/api/sites/${encodeURIComponent(siteId)}/device-log`;
export async function loadDeviceLog(
  siteId: string,
  sn: string,
): Promise<DeviceLog | 'forbidden' | 'missing'> {
  const res = await fetch(`${deviceLogPath(siteId)}?sn=${encodeURIComponent(sn)}`, {
    credentials: 'same-origin',
  });
  if (res.status === 403) return 'forbidden';
  if (res.status === 404) return 'missing';
  if (!res.ok) throw new Error(`GET device log → ${String(res.status)}`);
  return (await res.json()) as DeviceLog;
}
export const addDeviceRecord = (siteId: string, input: Record<string, unknown>) =>
  send('POST', deviceLogPath(siteId), input);
export const takeBackDeviceRecord = (id: string, reason: string) =>
  send('POST', `/api/device-records/${encodeURIComponent(id)}/archive`, { reason });
/** D-108: a whole test sheet; says how many were new. */
export async function importAccuracyTests(siteId: string, input: object) {
  const res = await fetch(`/api/sites/${encodeURIComponent(siteId)}/accuracy/import`, {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(input),
  });
  if (res.status === 403) return 'forbidden' as const;
  if (res.status === 400 || res.status === 404) return 'invalid' as const;
  if (!res.ok) throw new Error(`POST accuracy import → ${String(res.status)}`);
  return (await res.json()) as { readonly recorded: number; readonly known: number };
}
/** D-108: a counting point that cannot be tested yet; null when it is back. */
export const setPointOut = (siteId: string, place: string, reason: string | null) =>
  send('POST', `/api/sites/${encodeURIComponent(siteId)}/accuracy/point-out`, { place, reason });
export const archiveAccuracyTest = (id: string, reason: string) =>
  send('POST', `/api/accuracy-tests/${encodeURIComponent(id)}/archive`, { reason });
export const setAccuracyThreshold = (input: Record<string, unknown>) =>
  send('POST', '/api/accuracy-thresholds', input);

/** R3, R10, R11: a store's calibrations. */
interface CalibrationRow {
  readonly id: string;
  readonly requestedOn: string;
  readonly requestRef: string;
  readonly accessFrom: string | null;
  readonly accessUntil: string | null;
  readonly doneOn: string | null;
  readonly result: string | null;
  /** D-98: the shop or area of a large site, and whether others still have to follow. */
  readonly part: string | null;
  readonly moreToCome: boolean;
}
export interface SiteCalibration {
  readonly dpiaApproved: boolean;
  /** D-98: the client approves first; a large site goes part by part. */
  readonly approvalNeeded: boolean;
  readonly byParts: boolean;
  readonly partsUnderWay: readonly CalibrationRow[];
  readonly running: CalibrationRow | null;
  readonly done: readonly CalibrationRow[];
}
export async function loadCalibration(siteId: string): Promise<SiteCalibration | 'forbidden'> {
  const res = await fetch(`/api/sites/${encodeURIComponent(siteId)}/calibration`, {
    credentials: 'same-origin',
  });
  if (res.status === 403) return 'forbidden';
  if (!res.ok) throw new Error(`GET calibration → ${String(res.status)}`);
  return (await res.json()) as SiteCalibration;
}
export const writeCalibration = (
  siteId: string,
  step: 'request' | 'access' | 'complete' | 'withdraw',
  input: Record<string, unknown>,
) => send('POST', `/api/sites/${encodeURIComponent(siteId)}/calibration/${step}`, input);

/** R22: a change to live devices at one store; stores changed together share groupId. */
export interface LiveChange {
  readonly id: string;
  readonly groupId: string;
  readonly siteId: string;
  readonly projectId: string;
  readonly kind: 'firmware' | 'configuration' | 'remote_command' | 'physical';
  readonly description: string;
  readonly plannedOn: string;
  readonly owner: string | null;
  readonly signOffRef: string;
  readonly rollbackPlan: string;
  readonly noticeKind: 'notice' | 'approval' | 'contract' | null;
  readonly noticeOn: string | null;
  readonly noticeRef: string | null;
  readonly executedOn: string | null;
  readonly outcome: 'succeeded' | 'failed' | 'rolled_back' | null;
  readonly outcomeRef: string | null;
  readonly next: 'notice' | 'make' | 'confirm' | 'none';
}
export async function loadLiveChanges(): Promise<LiveChange[] | 'forbidden'> {
  const res = await fetch('/api/live-changes', { credentials: 'same-origin' });
  if (res.status === 403) return 'forbidden';
  if (!res.ok) throw new Error(`GET live-changes → ${String(res.status)}`);
  return (await res.json()) as LiveChange[];
}

/** I10 (D-87): the firewall lists and which one a client's stores in a country use. */
export interface Network {
  readonly lists: readonly {
    readonly platform: 'mall' | 'store' | 'footfall';
    readonly region: string;
    readonly lines: readonly NetworkLine[];
  }[];
  readonly clients: readonly {
    readonly clientId: string;
    readonly countryCode: string;
    readonly platform: 'mall' | 'store' | 'footfall';
    readonly region: string;
  }[];
}
export async function loadNetwork(): Promise<Network | 'forbidden'> {
  const res = await fetch('/api/network', { credentials: 'same-origin' });
  if (res.status === 403) return 'forbidden';
  if (!res.ok) throw new Error(`GET network → ${String(res.status)}`);
  return (await res.json()) as Network;
}

/** D-34 C9: the answer in force to "can we?", with the ones it replaced. */
export interface Capability {
  readonly id: string;
  readonly feature: string;
  readonly model: string;
  readonly firmware: string | null;
  readonly algorithmVersion: string | null;
  readonly countryCode: string | null;
  readonly status: 'available' | 'beta' | 'roadmap' | 'not_possible';
  readonly note: string | null;
  readonly evidence: string;
  readonly ownerId: string;
  readonly owner: string | null;
  readonly answeredOn: string;
  readonly changeReason: string | null;
  readonly earlier: readonly { readonly status: Capability['status']; readonly answeredOn: string }[];
}
export async function loadCapabilities(): Promise<Capability[] | 'forbidden'> {
  const res = await fetch('/api/capabilities', { credentials: 'same-origin' });
  if (res.status === 403) return 'forbidden';
  if (!res.ok) throw new Error(`GET capabilities → ${String(res.status)}`);
  return (await res.json()) as Capability[];
}

/** I1: the terms agreed with an installer and what is open against them. */
export interface InstallerTerms {
  readonly partnerId: string;
  readonly partner: string;
  readonly terms: {
    readonly currency: string;
    readonly creditLimit: string | null;
    readonly paymentDays: number | null;
    readonly advancePercent: string | null;
    readonly cancellationRule: string | null;
    readonly standbyRule: string | null;
    readonly validFrom: string;
    readonly sourceRef: string | null;
  } | null;
  readonly open: {
    readonly amount: string;
    readonly overLimit: boolean;
    readonly otherCurrency: readonly string[];
    readonly overdue: readonly string[];
  } | null;
}
export async function loadInstallerTerms(): Promise<InstallerTerms[] | 'forbidden'> {
  const res = await fetch('/api/installer-terms', { credentials: 'same-origin' });
  if (res.status === 403) return 'forbidden';
  if (!res.ok) throw new Error(`GET installer-terms → ${String(res.status)}`);
  return (await res.json()) as InstallerTerms[];
}

/** I2: work an installer bills outside its approved quote, and who pays. */
export interface InstallerChange {
  readonly id: string;
  readonly installer: string;
  readonly kind: 'extra_day' | 'extra_visit' | 'cancellation' | 'scope' | 'other';
  readonly description: string;
  readonly amount: string;
  readonly currency: string;
  readonly eur: string;
  readonly reason: string;
  readonly byAi: boolean;
  readonly status: 'open' | 'approved' | 'refused';
  readonly payer: 'vionvision' | 'client' | 'installer' | null;
  readonly decisionRef: string | null;
}
export interface InstallerChanges {
  readonly changes: readonly InstallerChange[];
  readonly approvedEur: Readonly<Record<'vionvision' | 'client' | 'installer', string>>;
}
export const loadInstallerChanges = (siteId: string) =>
  getJson<InstallerChanges>(`/api/sites/${encodeURIComponent(siteId)}/installer-changes`);

/** I3: the letter of commitment a store goes on with until its client PO is due. */
export interface PoLetter {
  readonly letterRef: string;
  readonly poDue: string;
  readonly approvedAt: string | null;
}
export async function loadPoLetter(siteId: string): Promise<PoLetter | 'none' | 'forbidden'> {
  const res = await fetch(`/api/sites/${encodeURIComponent(siteId)}/po-letter`, {
    credentials: 'same-origin',
  });
  if (res.status === 403) return 'forbidden';
  if (!res.ok) throw new Error(`GET po-letter → ${String(res.status)}`);
  return ((await res.json()) as PoLetter | null) ?? 'none';
}
export const changePoLetter = (
  siteId: string,
  what: 'request' | 'approve' | 'withdraw',
  input: Record<string, string>,
) => installerWrite(`sites/${encodeURIComponent(siteId)}/po-letter/${what}`, input);

/** E2 AC7, D-28: undefined for everybody but the project's Sales owner, PM, a director and the sponsor. */
export interface RestrictedNote {
  readonly id: string;
  readonly itemCode: 'F1' | 'F2' | 'F3' | 'F4' | 'F5' | null;
  readonly body: string;
  readonly author: string | null;
  readonly createdAt: string;
}
export const loadRestrictedNotes = (siteId: string) =>
  getOrForbidden<RestrictedNote[]>(`/api/sites/${encodeURIComponent(siteId)}/restricted-notes`);

/** E1: adds a client or a store and returns its id; 'conflict' = the code or the store is there already. */
export async function createRecord(
  path: 'clients' | 'programmes' | 'sites',
  body: Record<string, string>,
): Promise<{ readonly id: string } | 'forbidden' | 'invalid' | 'conflict'> {
  const res = await fetch(`/api/${path}`, {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (res.status === 403) return 'forbidden';
  if (res.status === 409) return 'conflict';
  if (res.status === 400 || res.status === 404 || res.status === 422) return 'invalid';
  if (!res.ok) throw new Error(`POST ${path} → ${String(res.status)}`);
  return (await res.json()) as { id: string };
}

/** E1 AC4: a partner company as staff see it; clients know only the letter. */
export interface Partner {
  readonly id: string;
  readonly realName: string;
  readonly countryCode: string;
  /** D-58 I5: ISO 639-1; null = not asked yet. */
  readonly languages: readonly string[] | null;
  /** Where it works beside its own country. */
  readonly workCountries: readonly string[];
  readonly labels: readonly { readonly clientId: string; readonly label: string }[];
}
export const loadPartners = () => getOrForbidden<Partner[]>('/api/partners');

/** SOP-DEL-02 §3: a client's programmes; none for most clients. */
export const loadProgrammes = (clientId: string) =>
  getJson<{ readonly id: string; readonly name: string }[]>(
    `/api/clients/${encodeURIComponent(clientId)}/programmes`,
  );
/** E4 AC2: what one row of a device list does. */
export interface ImportedRow {
  readonly sn: string;
  readonly outcome: 'new' | 'changed' | 'unchanged' | 'refused';
  readonly changes: readonly { readonly field: string; readonly from: string | null; readonly to: string }[];
  readonly reason: string | null;
}
export async function checkDeviceList(
  siteId: string,
  rows: readonly object[],
): Promise<ImportedRow[] | 'forbidden' | 'invalid'> {
  const res = await fetch(`/api/sites/${encodeURIComponent(siteId)}/device-import/check`, {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ rows }),
  });
  if (res.status === 403) return 'forbidden';
  if (res.status === 422 || res.status === 400) return 'invalid';
  if (!res.ok) throw new Error(`POST device-import/check → ${String(res.status)}`);
  return (await res.json()) as ImportedRow[];
}
export const importDeviceList = (siteId: string, rows: readonly object[], source: string) =>
  send('POST', `/api/sites/${encodeURIComponent(siteId)}/device-import`, { rows, source });

/** MI-6: one submission of a store's form, for the client's record. */
export interface Submission {
  readonly projectId: string;
  readonly store: string;
  readonly city: string;
  readonly form: string;
  readonly revision: number;
  readonly at: string;
  readonly by: string;
  readonly answers: readonly {
    readonly section: string;
    readonly question: string;
    readonly answer: string;
  }[];
  readonly changes: readonly {
    readonly question: string;
    readonly before: string;
    readonly after: string;
    readonly reason: string;
  }[];
}
export const loadSubmission = (requestId: string, revision: string) =>
  getJson<Submission>(
    `/api/forms/requests/${encodeURIComponent(requestId)}/revisions/${encodeURIComponent(revision)}`,
  );

/** R49 (D-85): a value of a store, what OCS uses and what sources state. */
export type StatedFact = 'sensor_count' | 'installation_date';
/** Type: a catalogue code, or a model where the source names no colour. */
export type StatedSensors = readonly { readonly type: string; readonly count: number }[];
export type FactSource = 'email' | 'file' | 'record' | 'person';
export interface StoreFact {
  readonly fact: StatedFact;
  readonly used: string | null;
  /** confirm: a source states another value. change: settled on another value, OCS still uses the old one. */
  readonly state: 'agreed' | 'confirm' | 'change';
  readonly statements: readonly {
    readonly id: string;
    readonly value: string;
    readonly sensors: StatedSensors | null;
    readonly sourceKind: FactSource;
    readonly sourceRef: string;
    readonly statedOn: string;
    readonly byAgent: boolean;
    readonly settledValue: string | null;
    readonly settledAt: string | null;
  }[];
}
/** undefined when the role may not see them. */
export async function loadStoreFacts(siteId: string): Promise<StoreFact[] | undefined> {
  const res = await fetch(`/api/sites/${encodeURIComponent(siteId)}/facts`, { credentials: 'same-origin' });
  if (res.status === 403) return undefined;
  if (!res.ok) throw new Error(`GET facts → ${String(res.status)}`);
  return (await res.json()) as StoreFact[];
}
export const recordStoreFact = (
  siteId: string,
  input: { fact: StatedFact; value: string; sourceKind: FactSource; sourceRef: string; statedOn: string },
) => send('POST', `/api/sites/${encodeURIComponent(siteId)}/facts`, input);
export const settleStoreFact = (siteId: string, input: { fact: StatedFact; value: string; reason: string }) =>
  send('POST', `/api/sites/${encodeURIComponent(siteId)}/facts/settle`, input);

/** A store waiting for its calibration (R3, R10, R11, R50). */
export interface CalibrationQueueRow {
  readonly standard: 'L' | 'S';
  /** D-98: the parts of a large site with a calibration under way, and how many are done. */
  readonly partsUnderWay: readonly string[];
  readonly partsDone: number;
  readonly siteId: string;
  readonly projectId: string;
  readonly name: string;
  readonly countryCode: string;
  readonly installedOn: string | null;
  /** R58: the platform calls the store pending opening, its cameras are up. */
  readonly openingSoon: boolean;
  readonly dpiaOn: string | null;
  readonly requestedOn: string | null;
  readonly accessFrom: string | null;
  readonly accessUntil: string | null;
  readonly state:
    'ready' | 'waiting_dpia' | 'to_request' | 'requested' | 'access_planned' | 'access_open' | 'access_ended';
}
/** D-98: an open store with cameras offline, or known only to the platform or only to OCS. */
export interface DeviceGapsRow {
  readonly siteId: string;
  readonly cameras: number;
  readonly offline: number;
  readonly offlineSince: string | null;
  readonly notInOcs: number;
  readonly notOnPlatform: number;
  /** The last reading of the platform. */
  readonly readAt: string;
}
/** `undefined`: the role may not see it. */
export async function loadDeviceGaps(): Promise<DeviceGapsRow[] | undefined> {
  const res = await fetch('/api/device-gaps', { credentials: 'same-origin' });
  if (res.status === 403) return undefined;
  if (!res.ok) throw new Error(`GET device gaps → ${String(res.status)}`);
  return (await res.json()) as DeviceGapsRow[];
}

/** `undefined`: the role may not see it. */
export async function loadCalibrationQueue(): Promise<CalibrationQueueRow[] | undefined> {
  const res = await fetch('/api/calibration', { credentials: 'same-origin' });
  if (res.status === 403) return undefined;
  if (!res.ok) throw new Error(`GET calibration → ${String(res.status)}`);
  return (await res.json()) as CalibrationQueueRow[];
}
