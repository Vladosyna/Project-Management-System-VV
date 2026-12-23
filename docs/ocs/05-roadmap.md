# 05 — Roadmap, epics and acceptance criteria

Dates from D-17. Each epic lists acceptance criteria (AC). An epic is done when every AC has a passing test and Vlad has seen it on staging.

## Phase 0 — Foundation (now → 10 Nov), all on `arch/` branches

| # | Task | Done when |
|---|---|---|
| F0.1 | Kickoff: confirm P-01…P-10 (ADR-001), answer Q1–Q3 | ADR-001 committed; decisions log updated |
| F0.2 | Monorepo skeleton per 02-architecture.md; pnpm, Turborepo, TS strict | `pnpm verify` green on empty modules |
| F0.3 | Lint: boundaries, no-any, no raw colours, no literal strings, no delete, no db import outside repositories | Deliberate violation in a test fixture fails lint |
| F0.4 | Hooks installed and tested (`.claude/hooks`) | Each hook has a scripted test; blocked edit demonstrated |
| F0.5 | CI: verify, matrix, e2e smoke, Semgrep, secret scan, dependency audit, diff coverage, PR size, migration check | Required checks on `main`; CODEOWNERS active |
| F0.6 | `packages/db`: Postgres, Drizzle, RLS helpers, audit table, outbox table | RLS suite skeleton passes |
| F0.7 | `defineCommand()` / `defineQuery()` with permission, schema, audit, outbox | A sample command cannot compile without permission key and schema |
| F0.8 | identity: invitation, password/passkey, TOTP MFA, sessions; staff roles | Login with MFA on preview |
| F0.9 | `packages/ui` from Vionvision tokens; app shell (sidebar nav as in mockups), EN/中文 switch | Shell matches Main mockup layout |
| F0.10 | Generators: module, command, screen, rule, migration | Each generator output passes verify unchanged |
| F0.11 | Testing package: factories, anonymised seed, fake clock, CN/EU working calendars | Seed loads; e2e smoke logs in and sees seed |
| F0.12 | Preview deployments + staging in EU | Every PR has a preview URL |

## V1 — Sprint 1 (10–21 Nov) and Sprint 2 (24 Nov – 5 Dec)

### E1 Org and projects (SOP-DEL-02)
- AC1 Client → (programme) → country → (city, L only) → project/site hierarchy, matching SOP-DEL-02 §3.
- AC2 Project ID `CLIENT-CC-CITY-NNN` generated, unique, immutable; running number per client+city.
- AC3 Standard L/S stored per site; staff change it both ways (S→L, L→S, D-25), Project ID and documents kept.
- AC4 Partners stored with real name (staff only) and label Partner A/B/C (client-facing).

### E2 Intake (SOP-DEL-01 + Annex B)
- AC1 Handover Card form with sections 1–11 of Annex B; Full vs Light package logic (§3); N/A requires a reason; blanks not accepted.
- AC2 Intake review decision: Accepted / Accepted with conditions / Returned; blocking items A1, A4, A6, C2, D1, F1 can never be conditions.
- AC3 Conditions get deadlines ≤ 5 working days; expiry fires an alert to Sales owner and Delivery Director.
- AC4 Conditional Start only by a user with permission `intake.conditionalStart` (Hai Tao), with missing items and deadline recorded.
- AC5 Disputes: escalation record with 2-working-day timer. An overturned return makes the card Accepted at once (D-35).
- AC6 Intake Register: Project ID, submitted, decision, days to acceptance, number of returns; monthly report export.
- AC7 Restricted items (group F) stored in restricted notes, never in the open card.

### E3 Site lifecycle (SOP-DEL-04) and gate templates
- AC1 Base steps: card received → card complete → readiness confirmed → go/no-go → installed → accepted; each with date, actor, evidence link.
- AC2 Installation date cannot be set before "card complete" (rule cites SOP-DEL-04 §1).
- AC3 Gate templates attachable to a client/programme (seed: PMI G1–G5 incl. D−2 check); evaluated per site.
- AC4 Acceptance evidence: S = Installation Acceptance Form, L = Acceptance Certificate (file reference).
- AC5 Gates **PO received** (before installation booking where the market requires it) and **DPIA approved** (before configuration), set per country in the gate templates (D-32, D-34 C2).
- AC6 Readiness = **New Store Readiness checklist** (VV-SOW-STORE v1.0): every item with photo or written evidence, sent by the market 2 working days before; go/no-go D−1 recorded; installer booking refused until readiness passed (D-34 C3).

### E4 Devices registry
- AC1 Device: SN, MAC, model, firmware, site, switch/port/IP, status; SN unique among active records (R6 blocks at save); MAC is the last value seen, not unique (D-29).
- AC2 Import from Excel/CSV with dry-run diff; idempotent re-run.
- AC3 Source records kept per device (packing list, as-built, platform, AIoT) to support reconciliation in Jan. The report: Commercial → Device check (`shipments.deviceCheck.read`) compares the device list, the platform and the arrived shipments.

### E5 Actions, feed, comments, visits (SOP-DEL-03)
- AC1 Action: owner, due, status, source (mail / DingTalk / meeting / visit / alert / comment), linked object.
- AC5 A director or PM creates a task in a project directly for a specific person (owner, due), the owner marks it done; open and overdue tasks per person are visible (D-36).
- AC2 Comment with @mention; "turn into action".
- AC3 Visit record: type (5 types of SOP-DEL-03 §2), coverage X of Y, agreed vs discussed, attendees marked VV/client/third party, link to DingTalk Action Record minutes.
- AC4 Feed per project/site with source on every item.

### E6 Cases and work items (SOP-DEL-05 draft — see domain/case-rules.md)
- Case type **security** (D-34 N4): client security findings (pen-test findings, secret rotation, credential hygiene) are cases with owner, ETA and client-visible committed date; no separate module.
- AC1 Case: number `CS-nnnn`, client, site/devices, type, priority, accountable owner, status, internal ETA, committed client date, client-facing title, visibility.
- AC2 Work item: one team, one owner, ETA with mandatory reason on change, history kept; case ETA = latest blocking work item ETA.
- AC3 Timeline merges messages, comments, ETA changes, status changes, system events; filters all / mail / internal / client-visible.
- AC4 Client projection shows only client-visible items, team names instead of R&D names, committed date instead of internal ETA.
- AC8 Client Cases screen as a two-way thread (D-53): client comments; delivery replies; R&D replies internal until the delivery owner publishes them under the team name; no notifications sent to the client.
- AC5 Close requires root cause, category and fix type.
- AC6 Triage: new case needs required fields (client, site, device SN, firmware/algorithm version, time window, evidence) before it can be assigned to R&D.
- AC7 Platform ticket centre (D-65, contract `integrations/platform-tickets-api.md`): tickets of the European centre are listed in OCS, at most 5 minutes old, with the time of the last good read; a person links a ticket to a client, then to one or more projects or countries; a person comments on a ticket after a preview that says the client will see it, and creates internal tasks in the platform task list, which the client does not see.

### E7 Mail intake (Aliyun case mailbox)
- AC1 Poll case mailbox (IMAP); idempotent by Message-ID.
- AC2 Auto-attach when subject has `[CS-nnnn]` or the thread is known; otherwise create an inbox item with suggested match.
- AC3 Staff confirms: attach / new case / action / not a case.
- AC4 Draft client update placed in the user's own Drafts folder (or .eml download) with tag and CC; OCS never sends.
- AC5 **Awaiting-our-reply clock** on every client thread, case or not: owner and due date by the 2-working-day reply rule (25 Oct); overdue → R30 (D-34 C6).

### E8 Alerts (subset)
- AC1 Engine runs hourly; each hit has owner, level, due, handling log.
- AC2 V1 rules: R2, R5, R6 (save-block), R7, R8, R9, R12, R13, R14, R17, R18, R19, R20, R23, R24–R31, R32 (alert at D−20, D-47), R33, R34–R39 (domain/rules.md; R2 and R24–R33 added by D-34, R34–R39 by D-37).

### E9 DingTalk notifications (one-way)
- AC1 Work notice to the assignee for new work item, ETA due, alert; deep link to OCS.
- AC2 Respect communication norms: no client-facing sends; staff notices only.

### E10 Imports
- AC1 PMI trackers (baseline: the programme tracker of 9 Nov), Quotes Register v2, NEINVER/Heinemann device lists, KB open items and KB ledgers (per-project and supplier payments) → actions/cases/records with source; dry-run diff report; PM confirmation step (D-34 C7).
- AC2 Credentials in sources are detected and dropped (D-20).

### E11 Reports
- AC1 **Friday report = the client's project overview** (D-54, replaces the 'what changed in cases' form of D-44 (5)): per country, or per client company for a wider right — upcoming installations, blocking items, gates to pass, missing or late information, open tickets; then the Monday pack, both from OCS data (D-34 C5).
- AC2 Intake Register monthly report.
- AC3 Programme tracker export (stores, dates, status, gates) replacing the hand-kept PMI tracker.

### E12 Installer jobs and price proposals (D-34 N1, V1)
Data enters through AI agents (commands via MCP/REST, D-33) as proposals; the PM confirms; hand entry for every field as fallback.
- AC1 Installer job per site or trip: installer (real name staff-only, Partner label to clients — E1 AC4), scope partial/full, sensors, SOW sent, schedule, status.
- AC2 SOW generated from site data: Standard Installation SOW (VV-SOW-INST) + site page (devices, ceiling height, cabling mode, readiness gate).
- AC3 **Price proposals tab** per site / trip / country: installer, line items (per unit, per hour, travel, extras), currency, validity, SOW version, source link. An agent proposal normalises each quote to unit + hour + travel and flags lines above the internal time standard (partial N + 2 h, full 2N + 2 h), above the client price (P-03) or outside the supplier's rules.
- AC4 **Quote comparison**: like-for-like table of quotes on the same SOW; ≥ 2 comparable quotes required (P-12), a single urgent quote only with a reason; cheapest compliant quote marked; approval request for the CEO prepared — approval recorded by a person with its reference (P-11), never by AI.
- AC5 Schedule changes only through the Delivery Director; the market receives one final schedule (P-10).
- AC6 Visit outcome: done / attended-not-ready (abortive charge per supplier rules) / cancelled before arrival.
- AC7 Supplier invoice checked against quote, visit outcome and supplier rules (P-07) before the payment request; payment request reference (DingTalk OA, P-05) recorded by a person; credit/payment terms per supplier.

### E13 Commercial status per site (D-34 N2, V1)
- AC1 Per site: client PO (number, amount, currency, date), DPIA status, client invoice (number, status), price-list price. Agent proposals from client mails/portals; PM confirms all money data.
- AC2 Alerts R14, R24–R27 (domain/rules.md).
- AC3 Owner transfer (D-34 C8): one command moves all open items, sites, cases and threads of a person to a new owner with a handover note and a leaver flag; R33 flags anything still on a departed owner.

### E15 Client quotation for PMI (D-40, V1 — moved from V1.1 for PMI)
- AC1 Director sets per client × country: currency, hourly rate, tax mode (reverse charge per contract, or DDP with local VAT), seller entity, buyer details, bank details, terms, number prefix; and model prices.
- AC2 A PM drafts a quotation for a batch of stores: sensors (model price × count) and installation (hours × rate) as separate lines; hours by the time standard per store (partial N + 2 h, full 2N + 2 h), override with a reason, both kept.
- AC3 Tax by the country's mode; totals in the quotation currency; layout of the existing commercial quotation (number, issue date, seller, client, lines, tax, total, terms, payment details); PDF export.
- AC4 Draft until a person sends it outside OCS and records "sent" (who, when); OCS never sends.

### E14 Shipments (D-34 N3, V1 minimal)
- AC1 Shipment per site or batch: carrier, AWB, declared value (actual sales price), consignee (no departed staff), devices by SN, status, customs issue.
- AC2 Status and ETA updated automatically from carrier mails/tracking (trust: automatic); new shipments are proposals.
- AC3 Alerts R2 (no arrival confirmation N days after ETA) and R28 (held in customs).

### MI Market Input (D-37, V1) — design: `market-input-in-ocs.md`
| Slice | Acceptance |
|---|---|
| MI-1 | `forms` module: template (scope as gate templates, D-32; director/sponsor only; new version never rewrites answers), request, answer with source and history, per-field comments; **Vionvision Market Input template v1** seeded from PMI MIF v2 plus the added fields (contact phones, store access contact, opening hours and installation-allowed hours, mall registration lead time, landlord contact); staff form view: missing first, autosave, conditional fields, progress "x of y required"; **project-level field configuration** (disable / enable / add / change fields per project or store as overrides; gate-feeding fields only by director/sponsor with a reason; answers never lost; audited) |
| MI-2 | Attachments in object storage (deployment region, D-48): slots, type/size allow-list, virus-scan hook, versions, hash; site Files tab |
| MI-3 | AI agent intake from mail/WhatsApp: proposed answers and classified attachments linked to the source message; PM confirms (trust level: proposal) |
| MI-4 | Derivations: site record, proposed installation date (still blocked before card complete, SOP-DEL-04 §1), readiness and DPIA gates (D-34 C2/C3), installer SOW site page (E12); alerts R34–R39 |
| MI-5 | Country link per client × country: one tab per store, batch grid, **fill for all open stores** (never overwrites a different value; submitted stores only when ticked), add-store → site proposal; country-scoped token with named contributors (e-mail one-time code), expiry, revoke, rate limit — only after the scoped security review (03 §7) |
| MI-6 | Submit freezes a snapshot (PDF/XLSX); submitted forms stay editable: revision R1, R2… with snapshot, change log (old → new, who, when, channel, reason — required for staff), status "Changed — review needed", PM notice, re-check flags on lifecycle, readiness gate and SOW; from D−2 a readiness change reopens go/no-go; Excel export and fallback import (E10) |

## Pilot (7–22 Dec)
Go/no-go 7 Dec: pilot data confirmed by PMs; three pilot users working daily; restore from backup tested; no P0 defects. Review 22 Dec: ≥ 80% of updates on pilot projects made in OCS; Monday pack from OCS matches Excel; top-10 feedback fixed or planned.

### PC Partner cabinet (Vlad, 29 Nov — later than V1)
- AC1 A partner (installer company) signs in to its own cabinet: only its own jobs, stores, dates and the SOW it was sent; never another partner's or the client's commercial data.
- AC2 The partner names the crew for a visit (people, phones, vehicle registration); OCS staff confirm; then the client's market sees the crew (D-50), the company stays anonymous.
- AC3 Partner read rules in PostgreSQL RLS for the feed and jobs (its own client-visible items only); user ↔ partner link.
- AC4 The partner uploads visit evidence (photos, acceptance form) through the files flow (D-46).

## January 2027 (behind feature flags)
Interactive DingTalk cards (accept / ask / reassign / ETA) · central AI agent, proposals only · device-platform read sync + registry reconciliation report · DingTalk Drive index (links, no extraction) · capability matrix (manual content; first content: device × firmware × feature answers already given, D-34 C9) · MCP read-only for 3 users · onboarding all active projects · go-live 20 Jan.

## V1.1 (mid-Feb → Mar 2027)
Client portal (own accounts + MFA, after independent security review; includes a programme tracker view — stores, dates, status, gates, D-34 C10) · CIP-S/CIP-L forms by link · partner phone app (installers, after V1: photos of the installed sensors and of the switch, camera and port details, link each port to a device serial number — feeding the as-built record and the installed counts of D-43) · calibration queue and accuracy test register · quote generator from design · file field extraction (floor plan, packing list, CIP card, test pack) · MCP write for R&D · change calendar with client-notice gate (R22).

## V2 (Q2 2027)
Hypercare monitors (data gaps, spikes, DST shifts, dashboard vs API) · monthly client service report · decommissioning with data-deletion record · margin per project · Kingdee read link · DingTalk OA approval events · more client portals.
