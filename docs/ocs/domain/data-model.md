# Data model (V1 target — refine in ADRs, migrations on `arch/` branches)

Conventions: UUID v7 `id`; `created_at/by`, `updated_at/by`; `archived_at` (no deletes); `client_id` + RLS on client data; `visibility` where client exposure is possible.

## Organisation
- **Client**: short_code (≤ 8, used in Project ID), name, languages, gate_template_id?, communication rules ref.
- **Programme** (optional): client_id, name (e.g. Transition Deployment).
- **Country**: iso2, name. **City**: iata/3-letter code, name, country.
- **Partner**: real_name (staff only), label per client (Partner A/B/C), country, contacts (business only).
- **User**: kind (staff | client | partner | system), name, email, language, time zone, roles, client_ids (external).

## Projects and sites
- **Project/Site** (one row per SOP-DEL-02 "project/site"): project_id (`CLIENT-CC-CITY-NNN`, unique, immutable), client_id, programme_id?, country, city, site name, standard (L|S), package (Full|Light), phase, pm_user_id, sales_owner_id, time_zone (IANA), dingtalk_folder ref, status (open | on_hold | closed; status_reason and status_since when not open, D-69 (3), migration 0050), gate_template_id?, platform_ref? (the mall on the device platform, unique while active), device_alerts_enabled (offline alerts checkbox, off by default).
- **SiteStep** (migration 0018): site_id, step (card_received | card_complete | readiness_confirmed | go_no_go | installed | accepted | custom gate key), done_on, actor, evidence (where the proof is) and its kind (email | file | record, D-70), note; reached once while active, never edited, archived to correct. Site also carries planned_installation_date (only after card_complete, SOP-DEL-04 §1) and gate_template_id.
- **GateTemplate** (migrations 0018–0019, D-32): scope = client? (none: base template), programme?, country_code?; name, gates [{key, name, order, readinessDays?}]; one active per scope; a project takes the most specific (own template, programme+country, programme, client+country, client, base); changed by director/sponsor only; internal configuration, staff only.

## Intake (SOP-DEL-01)
- **HandoverCard**: project_id, version, sections jsonb validated by zod per Annex B (1 Project identification … 11 Intake review), package Full|Light, submitted_at, sales_declaration_signed_by/at.
- **HandoverItem**: card_id, item code (A1…G), value / file ref / N/A + reason, blocking (bool from config).
- **IntakeDecision**: card_id, decision (accepted | accepted_with_conditions | returned), reasons, decided_by, decided_at.
- **IntakeCondition**: decision_id, item code, deadline (≤ 5 working days), status.
- **ConditionalStart**: project_id, authorised_by (permission holder), missing items, deadline.
- **IntakeRegister**: view over submissions: project_id, submitted, decision, days_to_acceptance, returns.
- **RestrictedNote**: client/project scope, text, author — separate RLS (group F, `11_Internal Notes`).

## Devices
- **Device** (identified by sn, D-29): sn, mac (last seen, not unique), model (G6, G6S, G6 WiFi, B1, CBox…), firmware, site_id, switch, port, ip, status (planned | shipped | received | installed | online | calibrated | faulty | lost), replaced_by_id; from the device platform: algorithm_version (D-31, by hand now, platform later), platform_status (online | offline | disabled), offline_since (when OCS first saw it offline, set only while offline), synced_at.
- **FirmwareIssue** (D-31): model, firmware, summary, severity (info | degraded | critical), source; R&D reference data, staff only, archived not deleted. A device whose model and firmware match is flagged on its project.
- **Zone**: site_id, kind (area = store or area | gate), platform_ref (areaUnid / gateUnid, unique per project while active; empty while planned by hand, D-82), name, entrance (gate on the mall boundary), visibility.
- **DeviceChannel**: device_id, channel_no, zone_id? (the gate the channel counts; null while unbound). Internal only; updated in place by the sync.
- **DeviceSourceRecord**: device ref (sn/mac), source (packing_list | as_built | platform | aiot | import), payload, seen_at — for reconciliation.

## Knowledge
- **WikiArticle** (migration 0091, D-96): title (unique while in the wiki; links name it), version in force. **WikiArticleVersion**: article_id, version, title, section (devices | platform | installation | processes | countries), device_model?, body (Markdown, `[[Title]]` links), summary of the change, saved_by/at; never changed. Internal only, no client data. **WikiPicture** (migration 0092): a JPEG or PNG in object storage that texts show by its id, `![words](img/<id>)`; added once, never changed.

## Work
- **Action**: title, owner (owner_id of an OCS user, or owner_name of a person outside OCS — exactly one), due, status (open | in_progress | done | cancelled), is_next_step (at most one open action per site, D-69 (2), migration 0051), source_kind, source_ref, linked object (one typed FK per kind: site now, case and visit with their tables), visibility.
- **Comment / Update**: linked object (typed FK: site now, case and visit later), body, mentions (user ids), author, source_kind, source_ref, visibility. An action turned from a comment carries `comment_id` and source `comment`.
- **Visit** (SOP-DEL-03): site_id, type (site_survey | technical_inspection | installation | commissioning | maintenance), date, attendees [{name, side: vv | client | third_party}], summary, decided [{text, agreedWith}], discussed [text], key_points, coverage_done of coverage_total (+ coverage_gap when short), follow_up, escalate, minutes_ref, svr_no (SVR-NN per project). Actions from a visit carry `visit_id`.

## Cases
- **Case**: number `CS-nnnn`, client_id, site_id?, type, priority, owner_id, status, internal_eta (derived), committed_date, client_title, visibility, root_cause, category, fix_type, closed_at.
- **WorkItem**: number (`ALG-`/`PLT-`/`FW-`/`DEL-`/`TST-`), case_id, team, owner_id?, status, eta, blocking (bool).
- **EtaChange**: work_item_id, old, new, reason (required), actor, at.
- **FileCopy** (0093, D-97): the cached copy of a project file that is in DingTalk: last use, last read-back (same, changed, damaged, gone), removed_at while the copy is off the server; with the hash read back as proof (CHECK). Internal, never deleted.
- **CaseMailFile** (0090, D-95): a file of a letter in object storage: mail_id, position in its attachment names, object_key, sha256, size, type. Internal, never changed or deleted.
- **CaseMail** (0085, E7): message_id (unique), thread_id, direction in | out, from, subject, body, attachment names, sent_at, state inbox | linked | dismissed (reason), case_id + client_id once linked, decided_by (null: linked by its tag or thread). Internal only. Other channels (DingTalk, WhatsApp) come later.
- **CaseDevice**: case_id, device_id.

## Commercial and installers (D-34 N1/N2; migrations 0022–0023)
- **CommercialRecord** (0022): site_id, kind (client_quote (0049, D-68) | client_po | dpia | client_invoice | price_list), reference, status, record_date, amount + currency + eur_amount + fx_rate/date/source, source_ref, proposed_by/via (web | ai), confirmed_by/at (AI entries wait for a person), archived_at.
- **PartnerUser** (0080, D-83): user_id, partner_id; the account of a person of an installer company. An installer reads only `app.partner_jobs()`.
- **StoredFile** of a visit (0083, PC AC4): owner_type `installer_job`, uploaded_via `partner`, folder 06; waits for a person's confirmation; the installer sees only its company's own files.
- **InstallerCrew** (0082, PC AC2, D-50): job_id, members [{firstName, lastName, phone, vehicle, passport}], outcome (confirmed | refused + reason). The newest list of a job counts. Personal data: staff and the own company; the client's market sees a confirmed list through `app.market_crews()` (0098, 0099: without the passport number, which is erased a week after the visit, 0100, D-101) while the visit has a date and is not closed, at most 7 days after that date; not in the audit, not for AI agents.
- **InstallerPage** (0097, E12 AC2, PC AC1): site_id, content {devices, facts, readiness}: the copy of the site page a director or PM showed to the installer; one active per store, replaced or taken back. An installer reads it through `app.partner_store_page()` until its job is done, with the firewall lines as they are now (`app.partner_firewall()`), the same its market sees.
- **InstallerReading** (0081, D-81): job_id, point_id, code as read, note, outcome (confirmed | refused + reason) by the PM. The newest reading of a point counts. An installer reads its points through `app.partner_points()` and adds readings only there.
- **InstallerJob** (0023): site_id, partner_id (real name staff only), scope (partial | full), sensor_count, sow_version, sow_sent_on, scheduled_on, status (planned | quoting | approved | scheduled | done | attended_not_ready | cancelled), outcome_note.
- **PriceProposal** (0023): job_id, partner_id, sow_version, lines [{kind unit | hour | travel | extra, description, quantity, unitPrice}], amount + currency + EUR with rate, valid_until, source (mail | pdf | xlsx | whatsapp | manual) + ref, proposed_by/via, confirmed_by/at.
- **InstallerDocument** (0047, D-66): client × country, partner, kind (quote | invoice), reference, document date, currency, amount + EUR with rate, the quote an invoice settles, invoice status (received | checked | disputed | payment_requested), source ref, proposed_by/via, confirmed_by/at; the original file is a StoredFile owned by it. Stores covered: **InstallerDocumentSite** (document, site, outcome done | skipped | partial). Lines: **InstallerDocumentLine** (document, site or none = common, kind unit | hour | travel | wasted_visit | extra | deduction, description, quantity, unit price, signed amount). A store's share = its lines + common lines split equally (D-66).
- **QuoteApproval** (0023, P-11/P-12): job_id, proposal_id, approval_ref (DingTalk OA or message), approved_on, single_quote_reason, recorded_by; one active per job; recorded by a person, never by AI.

- **SiteProposal** (0025, D-43): site, version, planned devices [{model, count}], proposal reference; one active per store, revisions archived. The quotation takes its counts from here; the invoice counts installed devices by serial number.
- **ClientQuoteConfig** (0024, D-40): client × country — currency, hourly rate, tax mode (reverse_charge | ddp_local_vat + VAT rate), seller entity, buyer billing details, bank details, terms, number prefix; one active per client × country; entered by a director.
- **SensorPrice** (0024): client, model, unit price, currency.
- **ClientQuotation** (0024): number, title, issue date, lines (sensor / installation / other), standard hours vs quoted hours (+ reason when they differ), currency, subtotal, tax mode, VAT, total, status draft | sent (sent_by/at recorded by the person who sent it — OCS never sends); **ClientQuotationSite**: the stores covered, with sensors and scope for the time standard.

## Forms — Market Input (D-37, `market-input-in-ocs.md`)
- **FormTemplate**: name, version, scope (base | client | programme | country, as GateTemplate, D-32), sections; changed by director/sponsor only; a new version never rewrites given answers. Internal configuration.
- **FormField** (in the template): key, label EN/中文, section, type (text | email | phone | date | date_window | number | enum | yes_no_tbc | attachment_slot | checklist_item), requirement (required | optional | conditional + rule), answered_by (market | vionvision), per_store or common (allows "fill for all open stores"), guidance, due_offset (C items: D−20, D−2, before calibration).
- **FormFieldOverride** (per project or store, D-37): scope (client × country batch | site), field key (existing or new project-only field), action (disable | enable | add | change), changed attributes (label, guidance, type options, requirement, per_store/common, due offset), field version, reason (required for gate-feeding fields), by, at. The template is never edited by an override; the effective form = template + overrides.
- **FormRequest**: client_id, site_id, template version, sent_to (market contacts), due date, status (not_started | in_progress | ready | submitted | reviewed | returned | changed_review_needed), current_revision, returned fields with reason.
- **FormRevision**: request_id, number (R1, R2…), snapshot file ref (PDF/XLSX) + frozen answer set, submitted_by, at, changed fields with reason; never overwritten.
- **FormAnswer**: request_id, field key, value, answered_by (named person or agent + the person it acts for), source (market_link | excel_import | mail_ai | whatsapp_ai | staff | applied_to_all), source_ref (message id), at, superseded_by (history kept), changed_after_submission flag until the PM acknowledges, reason.
- **Attachment**: request_id / site_id, slot (floor_plan | ceiling_plan | photos | network_it | other), EU object-storage key, hash, version, size, type, uploader, source message, SOP-DEL-02 folder number, scan status.
- **FormComment**: request_id, field key, side (market | vionvision), body, author; @mention → action (E5).
- **FormAccessToken** (country link): client_id, country_code, request ids in scope (stores of the batch), token hash (never the token), expires_at (end of rollout + 30 days), revoked_at, issued_by; **FormContributor**: token_id, name, e-mail, verified_at (e-mail one-time code) — every answer through the link is audited under the contributor.
- **MarketStoreProposal** (0064, D-37): a store the market proposes through its link — client_id, country_code, name, city, address, opening date, note, proposed_by (contributor), status (open | accepted | rejected), decided_by/at, reject_reason (the market reads it), site_id once created. The market adds and reads its own country's; only a person at Vionvision decides.

## Platform
- **Alert**: rule (R1…R23), object ref, level, owner_id, due, status, handling log.
- **FileRef**: storage (dingtalk | ocs-eu), space_id, dentry_id, version, hash, folder_number / slot prefix, doc_type, object ref, shared_with_client (bool).
- **AuditEvent** (append-only): actor, actor_kind, command, object ref, before, after, source, at.
- **Outbox**: event type, payload, status, attempts.
- **AiProposal** (Jan): agent, object ref, proposed change, evidence refs, confidence, status (pending | accepted | edited | rejected), decided_by.
