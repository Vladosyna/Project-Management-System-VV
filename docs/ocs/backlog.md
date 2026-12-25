# OCS backlog (D-58)

Accepted work after the 4 Dec review. Development runs in parallel with the pilot and its tests; there is no freeze and no triage date (D-58). Source: `ocs-review-2026-12-04.md`. Order accepted by Vlad (D-58) = the order of review §5.

| # | Item | What | Why now (review §3) | Status |
|---|---|---|---|---|
| 1 | Lint memory | `pnpm lint` with a 6 GB heap | Lint aborted out of memory at the default heap | Done in the D-58 PR |
| 1 | Q4 / Q5 recorded; restore test | Pilot server and DingTalk grants written into the decisions log; restore check run on the pilot server | Go/no-go criterion | Waiting for Vlad's facts (see Open questions) |
| 2 | Audit pass → OCS proposals | The KB audit agent writes findings into OCS as proposals, trust level 1, source link on each; pilot projects first | Today the week's truth stays in Markdown; target ≥ 80 % of updates in OCS | Design note for approval: `design/audit-pass-proposals.md` |
| 3 | I6 Access register | Who holds which role in which client system, granted / expires; P1 alert 7 days before expiry; leavers listed for revocation. No secrets | Expiring client-system roles, old accounts outside SSO | Done: Admin → client systems; R45 |
| 3 | I12 Decision requests | Question, options, decider, due date, linked records; overdue on the director's desk and in the Friday report | Decisions pending for Vlad / the CEO | Done: Today → Decisions, R33. The weekly report shows the questions on screen only: a printed report may reach the client |
| 4 | I3 PO-gate exception | Letter of commitment instead of a PO only with CEO approval and a PO due date; supplier advances tracked against the later PO | Installation before the PO | Done: letter of commitment accepted by the sponsor, R14 rests until its PO date, then R46 |
| 4 | I1 Supplier terms register | Credit limit, payment term, cancellation and standby rules per supplier; quote / invoice terms that differ raise a flag | Quote terms differing from agreed terms | Done: Commercial → Installer terms |
| 4 | I2 Quote ↔ plan reconciliation | Stores quoted vs scheduled; change items (extra days, cancellations) with payer and approval | Half of the quoted stores not in the plan | Done: quote against plan in Installation costs; changes outside the quote with their payer on the store's Installers tab |
| 5 | I8 Accuracy test register | Tests per counting point, thresholds per client and metric, report from the register; a client challenge opens a data-quality case | Two clients asking for accuracy evidence now | Done: Technical → Accuracy tests |
| 5 | I9 Known issue by serial range / batch | An issue targets an SN prefix or shipment batch; affected devices flagged, PM gets an action | A batch mounted 180° | Done: a problem names an SN prefix or a shipment; R47 |
| 6 | MI-5 country link, MI-6 revisions | As planned in `market-input-in-ocs.md` | After the scoped security review | Built and off (`MARKET_ACCESS_ENABLED`): waits for the security review and a decision |
| 7 | I4 Store hold / NG with reason | Excluded from plan and quotation | Japan rollout | Done: store status (D-69) |
| 7 | I5 Sensor positions approved by client | Gate step with the drawing as evidence; client complaint as a case type with a response clock; installer language capability | Japan rollout | Done: complaint as a case type; "positions approved" is a gate of the gate template; installer languages in Admin → Partners |
| 7 | I10 Network requirements per deployment type | Ports, hosts, protocols in the MI IT section and the installer SOW | Container PoC port problem | Done: D-87; the address lists are entered in Admin → Network |
| 7 | I11 Shipment purpose; per-platform deployment line | Installation / spares / replacement shipments; quotation line per platform instance | Spares shipped separately; two platforms | Done: shipment purpose. No quotation line per platform for now: that price is not shown to the client (Vlad, 25 Dec) |
| — | I7 Security finding case type | Evidence pack and fix states | With I6 | Done: case type "security" with its evidence and work items |
| — | Client feed for shipments, devices, published cases | Client read rights in RLS (D-57 (3)) | After the pilot, with the client portal | Backlog |
