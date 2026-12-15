# Sprint 1 plan — 10–21 Nov 2026 (E1, E4, E2, E5 core)

For the scope and UI sign-off on 10 Nov (D-17). Every slice is one PR of ≤ 400 changed lines with an acceptance criterion (AC) from `05-roadmap.md`, the SOP clause it serves and an owner. Owners per D-23: Xavier, Leon, Vlad; Claude builds protected-zone slices, coaches and reviews every PR (`ocs-review`), Vlad approves.

Order follows dependencies: E1 is the base every other epic links to (client, site, Project ID).

## E1 Org and projects — SOP-DEL-02 — owner: Claude + Vlad (`arch/`, schema and RLS)

| Slice | What | AC | Clause |
|---|---|---|---|
| E1.1 | `org` module; **client** table + RLS (a client user sees only its own client); `org.client.create` (short code letters A–Z, unique; the ≤ 8 cap was dropped in SOP-DEL-02 v1.5), `org.client.list` | AC1 (top level) | SOP-DEL-02 §3 |
| E1.2 | **site** (project/site) table + RLS; `org.site.create` generates the Project ID `CLIENT-CC-CITY-NNN` — running number per client + city, unique, immutable; country = ISO 3166 alpha-2, city = 3-letter code (IATA where one exists) | AC1, AC2 | SOP-DEL-02 §3, D-18 |
| E1.3 | Standard L/S per site; `org.site.changeStandard` S ↔ L at staff's discretion, Project ID kept | AC3 | SOP-DEL-02 §2.1 as changed by D-25 |
| E1.4 | Optional **programme** under a client; **partner** with real name (staff only) and per-client label Partner A/B/C; client projection never carries the real name (test) | AC1, AC4 | SOP-DEL-02 §3; CLAUDE.md §3 rule 5 |
| E1.5 | `pnpm seed` loads the anonymised seed world through the org commands; Portfolio screen (mockup *Portfolio*); e2e signs in and sees Client A/B/C — closes the Phase 0 "e2e sees seed" item | AC1 + F0.11 | — |

Assumption to confirm at sign-off: country and city are codes on the site row (no separate country/city tables in V1); the hierarchy client → programme → country → city → site is derived from them. City level appears for Standard L only, as in the SOP folder tree.

## E4 Devices registry — owner: Xavier (`feat/`)

| Slice | What | AC | Clause / rule |
|---|---|---|---|
| E4.1a | Claude, `arch/`: `devices` module; **device** table + RLS (client sees only its own rows marked for clients; partners nothing); device's client = its site's client (composite FK); R6 backstop: unique SN (any case) and MAC among active rows | AC1 | data-model.md *Device*; R6 |
| E4.1b | Xavier, `feat/`: `devices.device.register` with SN, MAC (normalised to `AA:BB:CC:DD:EE:FF`), model, firmware, site, switch/port/IP, status | AC1 | data-model.md *Device* |
| E4.2 | Duplicate SN among active devices blocks at save; the MAC is the last value seen, not unique (D-29) | AC1 | R6 (`gen:rule devices duplicate-sn`) |
| E4.3 | Device list per site (screen from mockup *Site*), EN + 中文 | AC1 | — |
| E4.4 | Excel/CSV import with dry-run diff; re-running the same file changes nothing | AC2 | — |
| E4.5 | Source records per device (packing list, as-built, platform, AIoT) | AC3 | — |

## E2 Intake — SOP-DEL-01 + Annex B — owner: Leon (`feat/`)

| Slice | What | AC | Clause |
|---|---|---|---|
| E2.1a | Claude, `arch/`: `intake` module; **handover_card** (versioned per project, Full/Light, status, Annex B content) and **handover_item** (§6 item provided or N/A + reason) + RLS internal only; DB backstops: N/A needs a reason, group F content never in the card, one open card per project | AC1, AC7 | SOP-DEL-01 §6, §8, Annex B |
| E2.1b | Claude, `arch/`: Handover Card sections 1–11 of Annex B as zod schema in `@ocs/contracts` | AC1 | Annex B |
| E2.1c | Claude (for Leon), `feat/`: §6 checklist as cited config (33 items × Full/Light → Yes / If appl. / Changes / —, blocking A1, A4, A6, C2, D1, F1) + `handoverGaps`; package tier Full/Light from §3 (`decidePackageTier`); open question on add-points with installation, stricter reading by default | AC1 | SOP-DEL-01 §3, §6, §8 |
| E2.2 | N/A needs a reason; blanks are not accepted | AC1 | SOP-DEL-01 §6, §11 |
| E2.3a | Claude, `arch/`: **intake_decision** (one per card version; Returned needs the gaps, no PM), **intake_condition** (item, text, deadline, open/met/expired), **conditional_start** (missing items, deadline, written reference) + RLS internal only | AC2–AC4 | SOP-DEL-01 §8, §9 |
| E2.3 | Intake review: Accepted / Accepted with conditions / Returned; blocking items A1, A4, A6, C2, D1, F1 can never be conditions | AC2 | SOP-DEL-01 §8 |
| E2.4 | Conditions with deadlines ≤ 5 working days (CN/EU calendars already in core) | AC3 | SOP-DEL-01 §8 |
| E2.5 | Conditional Start only with `intake.conditionalStart` (Hai Tao); missing items and deadline recorded | AC4 | SOP-DEL-01 §9 |
| E2.6a | Claude, `arch/`: **restricted_note** + RLS per D-28; `site.sales_owner_id`, `site.pm_id`; actor roles in the DB context | AC7 | SOP-DEL-01 §6 group F; D-28 |
| E2.6 | Leon: commands to add and archive restricted notes; the Sales owner set from the card, the PM from the intake decision | AC7 | SOP-DEL-01 §6; SOP-DEL-02 restricted notes |

Moved to Sprint 2 if time runs out: AC5 disputes (2-working-day timer), AC6 Intake Register and monthly export.

## E5 Actions, feed, comments, visits — SOP-DEL-03 — owner: Vlad / whoever is free first

| Slice | What | AC | Clause |
|---|---|---|---|
| E5.1a | Claude, `arch/`: `work` module; **action** table + RLS (client sees own rows marked for clients): title, exactly one owner (user or named outside person), due, status, source (manual / mail / DingTalk / meeting / visit / alert / comment), linked project; done needs a date | AC1 | SOP-DEL-03 "every action gets an owner and a date" |
| E5.1b | Claude, `feat/`: `work.action.create` (owner user or named outside person, due, source, project), `work.action.complete` (owner, or director/PM for anyone's), `work.action.list` (open, by project / owner / mine, overdue marked) | AC1 | SOP-DEL-03 |
| E5.2a | Claude, `arch/`: **comment** table + RLS (client sees own rows marked for clients): body, @mentions (indexed), author, source, linked project; `action.comment_id` for "turn into action" (source must be `comment`) | AC2 | — |
| E5.2b | Claude, `feat/`: `work.comment.add` (mentions = active staff only, one notice event each), `work.comment.toAction` (owner, due, linked to the comment) | AC2 | SOP-DEL-03 |
| E5.2 | Comment with @mention; "turn into action" | AC2 | — |
| E5.3a | Claude, `arch/`: **visit** table + RLS: type (5), date, attendees VV/client/third party, summary, decided (with whom) vs discussed, key points, coverage X of Y with the gap explained, follow-up, escalate flag, minutes link, SVR-NN per project; `action.visit_id` (source `visit`) | AC3 | SOP-DEL-03 §2, §4, §5 |
| E5.3b | Claude, `feat/`: `work.visit.record` — record + its Key Action Items as actions (owner, due, `visit_id`) in one command; not dated in the future; escalation event (§7) | AC3 | SOP-DEL-03 §4, §5.1, §7 |
| E5.3 | Visit record: 5 visit types, coverage X of Y, agreed vs discussed, attendees VV / client / third party, minutes link | AC3 | SOP-DEL-03 §2, §5 |
| E5.4 | Claude, `feat/`: `work.feed.list` — actions, comments and visit records of a project, newest first, source on every item, paged | AC4 | — |

## Definition of done for every slice
`pnpm verify`, `pnpm test:matrix` and, for screens, `pnpm e2e` green, evidence pasted in the PR; permission matrix regenerated; RLS cases for new client data (own client / other client / internal / partner); EN + 中文 for every string; `ocs-review` run by Claude; Vlad approves.

## Risks
- Leon and Xavier start on generated code in Sprint 1; the first PR of each is pair-built with Claude, step by step (`ocs-pm-coach`).
- E2 has the most SOP rules; Leon confirms each clause reading before code (`ocs-sop-rule` §5: ambiguous → question to Vlad, stricter reading behind a flag).
- Q3 (Leon as product owner) affects who signs off E2.
- Staging (F0.12) is blocked on Q4: until then the demo on 10 Nov runs locally or from the CI e2e screenshots.
