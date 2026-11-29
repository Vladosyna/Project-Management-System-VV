# Platform ticket system ↔ OCS — sync API contract (proposal v0.1)

Status: **proposal from OCS to the platform team**, 29 Nov 2026, basis D-52. To be agreed with the platform lead; change requests welcome as comments on the PR or in this file.
Owner OCS side: Vlad (business), OCS engineering (adapter). Owner ticket side: platform team.

## 1. Purpose

The ticket system stays where the platform team tracks its work. OCS is where delivery tracks the client's problem together with its stores, devices and commercial context. This API keeps the two in step:

- every existing ticket appears in OCS as a case (one-time backfill, then live);
- a case created in OCS appears as a ticket;
- every later change flows to the side that does not own the field (§4).

One problem = one OCS case = one ticket (1 : 1). Further R&D tasks inside a ticket stay in the ticket system; OCS shows them read-only if the API exposes them (§5.6).

## 2. Principles

| # | Principle |
|---|---|
| P1 | **Two channels.** OCS calls the ticket API (REST, JSON). The ticket system tells OCS about changes by **webhook**; OCS also polls a change feed as a fallback, so no event is lost if a webhook fails. |
| P2 | **Idempotent.** Every write carries an `Idempotency-Key`; every change carries `ticketId` + `version`. Receiving the same change twice has no effect. |
| P3 | **Optimistic concurrency.** Every ticket has an integer `version` that increases on every change. Updates send `If-Match: <version>`; a stale version returns `409` with the current ticket. |
| P4 | **Field ownership** (§4). Each side writes only the fields it owns. A value for a field the sender does not own is ignored (and logged), never applied. |
| P5 | **Minimum data.** Only what R&D needs to work goes to the ticket system. Never sent: client contact names, e-mails, phone numbers; commercial data (POs, prices, invoices); partner (installer) names; internal delivery comments (CLAUDE.md §3 rules 5 and 7). |
| P6 | **Nothing to clients.** Neither system sends anything to a client because of a sync event. Client updates are drafts written by people (D-05). |
| P7 | **Ids, not names.** Clients and stores are referenced by stable codes (`clientCode`, `projectId` e.g. `CLIENTA-ES-MAD-001`) and devices by serial number. People are referenced by e-mail of the staff account (staff only). |

## 3. Security

- HTTPS only, TLS 1.2+.
- **OCS → ticket API**: `Authorization: Bearer <token>`. Issued by the platform team to the OCS service account. Rotatable, scoped to the sync endpoints, stored in the OCS secret store — never in code, chat or documents.
- **Ticket system → OCS webhook**: `X-Signature: sha256=<HMAC-SHA256(body, shared secret)>` and `X-Timestamp` (Unix seconds). OCS rejects a bad signature or a timestamp older than 5 min. The shared secret is exchanged out of band and kept in both secret stores.
- IP allow-list on both sides is welcome, not required.
- Rate limit the ticket API may enforce: at least 10 requests/s for the OCS account; `429` with `Retry-After`.

## 4. Field ownership

| Field | Owner | Notes |
|---|---|---|
| `title` (technical) | ticket system | R&D wording |
| `clientTitle` | OCS | client-facing title; sent for information |
| `description` | creator | the side that created the case writes it; later edits by that side only |
| `type` | OCS | bug, data, feature, configuration, hardware, network, infrastructure, question |
| `priority` | OCS | P0, P1, P2 |
| `clientCode`, `projectId`, `devices[]` (serial numbers) | OCS | |
| `firmwareVersion`, `algorithmVersion`, `timeWindow` | OCS at triage; ticket system may add | union, both may append |
| `accountableOwner` (delivery) | OCS | staff e-mail |
| `rdTeam` (`ALG`, `PLT`, `FW`, `TST`), `rdAssignee` | ticket system | |
| `rdStatus` | ticket system | see §6 |
| `rdEta` + `rdEtaReason` | ticket system | a change without a reason is rejected (case-rules ETA rule) |
| `committedClientDate` | OCS | never shown as an R&D promise |
| `visibility` | OCS | client-visible or internal; the ticket system needs it only to know what may be quoted to a client |
| `caseStatus` | OCS | derived in OCS from `rdStatus` plus delivery steps (§6) |
| `rootCause`, `category`, `fixType`, `linkedChange` | ticket system proposes, OCS confirms on close | |
| comments | the author's side | §5.5; OCS sends only comments marked "share with R&D" |
| attachments | the uploader's side | §5.7 |

On a conflict (both sides changed the same field between syncs) the owner's value wins; OCS records the conflict on the case timeline.

## 5. Endpoints (ticket API, called by OCS)

Base: `https://<ticket-host>/api/ocs-sync/v1`. All bodies JSON, UTF-8, timestamps ISO 8601 UTC.

### 5.1 Ticket object

```json
{
  "ticketId": "T-10234",
  "version": 17,
  "ocsCaseId": "CS-0412",
  "title": "Counting drops after firmware 3.2.1",
  "clientTitle": "Visitor counts lower than expected",
  "description": "…",
  "type": "bug",
  "priority": "P1",
  "clientCode": "CLIENTA",
  "projectId": "CLIENTA-ES-MAD-001",
  "devices": [{ "serial": "SN0000001" }],
  "firmwareVersion": "3.2.1",
  "algorithmVersion": "A-7.4",
  "timeWindow": { "from": "2026-11-20T08:00:00Z", "to": "2026-11-21T20:00:00Z" },
  "accountableOwner": "pm@company.example",
  "rdTeam": "ALG",
  "rdAssignee": "dev@company.example",
  "rdStatus": "in_progress",
  "rdEta": "2026-12-05",
  "rdEtaReason": "needs replay of 2 days of video",
  "committedClientDate": "2026-12-09",
  "visibility": "internal",
  "rootCause": null, "category": null, "fixType": null, "linkedChange": null,
  "createdAt": "2026-11-21T09:12:00Z",
  "updatedAt": "2026-11-28T14:03:11Z",
  "updatedBy": "dev@company.example"
}
```

Example values only; no real data.

### 5.2 List and backfill

`GET /tickets?updatedSince=<ISO>&cursor=<opaque>&limit=100` → `{ "items": [Ticket], "nextCursor": "…" | null }`
Ordered by `updatedAt`, then `ticketId`. Without `updatedSince` it returns every open ticket (backfill) and closed tickets of the last 90 days.

### 5.3 Read one

`GET /tickets/{ticketId}` → `Ticket`; `404` if unknown.

### 5.4 Create (case opened in OCS)

`POST /tickets` with `Idempotency-Key: <uuid>` and the OCS-owned fields plus `ocsCaseId` → `201 Ticket`.
Repeating the same key returns the same ticket (`200`). The same `ocsCaseId` twice with a new key → `409` with the existing ticket.

### 5.5 Update OCS-owned fields

`PATCH /tickets/{ticketId}` with `If-Match: <version>`, `Idempotency-Key`, and only OCS-owned fields → `200 Ticket`; `409` on a stale version (body: current ticket); `422` when a field is not OCS-owned.

### 5.6 Comments

`POST /tickets/{ticketId}/comments` (`Idempotency-Key`) `{ "ocsCommentId", "author": "<staff e-mail>", "body", "createdAt" }` → `201 { "commentId" }`.
`GET /tickets/{ticketId}/comments?since=<ISO>` → `{ "items": [{ "commentId", "author", "body", "createdAt" }] }`.
**Client conversation (D-53).** Every comment carries `audience`: `internal` (default) or `client_published`. A comment from the ticket system always arrives as `internal`; the OCS delivery owner may publish it to the client, which OCS reports back with `PATCH /tickets/{ticketId}/comments/{commentId}` `{ "audience": "client_published", "publishedAt" }` so R&D sees what the client was shown. A client's own comment goes to the ticket system only when a delivery person marks it "share with R&D", without the client contact's name (P5); `author` is then `client`.
Optional, if available: `GET /tickets/{ticketId}/tasks` → R&D sub-tasks (id, team, assignee, status, ETA), shown read-only in OCS.

### 5.7 Attachments

`POST /tickets/{ticketId}/attachments` (`Idempotency-Key`) multipart, max 50 MB, `{ "ocsFileId", "name", "sha256" }`.
`GET /tickets/{ticketId}/attachments` → metadata with a short-lived download URL. OCS sends only files a person marked "share with R&D".

## 6. Status mapping

| Ticket `rdStatus` | OCS work-item state | Contributes to OCS case status |
|---|---|---|
| `new` | Open | Triaged |
| `accepted` | Accepted | In progress |
| `in_progress` | In progress | In progress |
| `needs_info` | Needs info | Waiting (other team / client — set by delivery) |
| `in_review`, `testing` | In review / test | Fix ready |
| `done` | Done | Verifying (delivery checks with the client) |
| `rejected` (+ reason) | Rejected | back to delivery owner |

OCS alone moves a case to Resolved and Closed (root cause, category, fix type required). Closing in OCS sends `PATCH caseStatus=closed`; the ticket system may close its ticket then.

## 7. Webhook (ticket system → OCS)

`POST https://<ocs-host>/api/integrations/platform-tickets/events`, signed (§3).

```json
{ "eventId": "evt-…", "type": "ticket.updated", "ticketId": "T-10234", "version": 18, "occurredAt": "2026-11-28T14:03:11Z" }
```

Types: `ticket.created`, `ticket.updated`, `ticket.comment_added`, `ticket.attachment_added`. The event carries ids only; OCS then reads the ticket (§5.3) so no personal data travels in webhook bodies.
OCS answers `202` at once and processes asynchronously. Any non-2xx: the ticket system retries with backoff (1 min, 5 min, 30 min, 2 h, 12 h). OCS also polls §5.2 every 5 min with its last `updatedAt` cursor.

## 8. Errors

`{ "error": { "code": "stale_version" | "not_owner" | "validation" | "not_found" | "rate_limited" | "unauthorized", "message": "…", "details": {} } }`
`4xx` are not retried (except `409`, re-read and re-apply OCS-owned fields; `429`, after `Retry-After`). `5xx` and timeouts are retried with backoff; after 6 failures the item goes to the OCS dead-letter table and the integration owner gets an alert.

## 9. Environments and acceptance

- A **test environment** of the ticket API with anonymised data only (`Client A`, `SN0000001`), before any production access.
- Acceptance: OCS contract tests (against a fake and then the test environment) pass for backfill, create, update, stale version, comment, webhook signature, duplicate delivery.
- Production switch-on after a one-day dry run where OCS reads only and reports the diff.

## 10. Open questions for the platform team

1. Where is the ticket system hosted (region)? Drives which fields may be synced (data residency, CLAUDE.md §3 rule 7).
2. Does every ticket have a stable client and store reference we can map to `clientCode` / `projectId`? If not, OCS keeps an id map and unmapped tickets land in an OCS inbox for a person to match.
3. Are R&D sub-tasks exposed (§5.6, optional)?
4. Expected volume: open tickets today, new per week.
5. Can the webhook be signed as in §3, or what does the ticket system support?
