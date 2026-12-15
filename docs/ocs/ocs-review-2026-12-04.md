# OCS review against current operations — 4 Dec 2026

> Anonymised copy (CLAUDE.md §3 rule 3): client, supplier and client-system names replaced with Client A–H / Partner A. The original stays in the KB.

Snapshot: `main` as of 4 Dec (D-57, migrations 0001–0040, ~52k lines TS/TSX). Operations: KB audit pass 140 (1–4 Dec) and passes 138–139.

## 1. Health
| Check | Result |
|---|---|
| Format, typecheck | green |
| Unit tests | 34 tasks green; core 1,478, worker 56, api 7, web 3, import 5 … |
| Integration on PostgreSQL 16 | core 339, db 233, api 34, mcp 4, seed 3 — green |
| Lint | green **only with a larger heap**: `eslint .` aborts with out-of-memory at the default Node heap on a 7 GB machine. Fix before it hits CI or a PM's laptop: `NODE_OPTIONS=--max-old-space-size=6144` in the lint script and CI, or lint per package through turbo with cache |

Built since 23 Nov: cases (E6, client two-way per D-53), forms (MI-1), quotations (E15), commercial (E13), installers (E12 with supplier-invoice check), shipments (E14 with DHL tracking), files (D-46), notifications (DingTalk notices, digest), feed and notes (D-57), weekly report, import tool. Not built: E7 mail intake (Q6 open), MI-5 country link and MI-6 revisions, ticket sync (waits for the platform team's API, D-52).

## 2. Main risk: scope, not code
25 decisions in 14 days (D-33…D-57) widened V1 to client two-way cases, client-facing Friday report, knowledge base, company feed and partner cabinet — while the pilot go/no-go is **7 Dec** and Q4 (hosting) is still open in the decisions log. Recommendation:
- **Freeze V1 at what is merged today**; everything else goes to a dated backlog and is triaged after the pilot review (22 Dec).
- Close Q4 by writing down the server actually used for the pilot (runbook `pilot-deploy.md` is generic) and run the restore test before 7 Dec — it is a go/no-go criterion.
- Update the Open questions table: Q5 shows open although DingTalk adapters (auth, Drive, notices) exist — record what was granted.

## 3. Coverage of this week's real problems (pass 140)

| Problem this week | Covered by OCS today? | Improvement |
|---|---|---|
| Partner A: credit limit raised; payment days on their quote differ from the agreed term; extra stay, standby, cancellation lines; one amount unexplained | Quotes and invoice check exist (E12), no supplier master terms | **I1 Supplier terms register**: credit limit, payment term, cancellation and standby rules per supplier (from `company/14-supplier-rules`); a quote or invoice whose terms differ from the master terms raises a flag; open balance vs credit limit shown per supplier |
| Portugal: schedule A/B, only 5 of 10 quoted stores in the plan, who pays extra days | Installer job status, no link quote ↔ plan | **I2 Quote ↔ plan reconciliation**: stores in the quote vs stores in the schedule; cost of changes (extra days, cancellations) recorded as change items with payer (VV / client / installer) and approval |
| Mexico: installation under a letter of commitment, PO in January, 100 % advance to installer, customs separate | PO gate (C2) assumes a PO | **I3 PO-gate exception**: "letter of commitment" accepted instead of PO only with CEO approval and a PO due date; advance payments to suppliers tracked against the later client PO (alert if PO not received by the due date) |
| Japan: Client B complaint (late, no Japanese speaker, nobody decides positions); Client C: 26 stores with holds and NG | Cases exist; lifecycle has no hold/NG; no position approval | **I4 Store status hold / not possible (NG) with reason**, excluded from plan and quotation; **I5 "Sensor positions approved by client"** as a gate step with the drawing as evidence; **client complaint** as a case type with an owner and a response clock; installer language capability as a field on installer jobs |
| Client D security: old accounts outside SSO, pen-test closure unproven, **Vlad's role in a Client D system expires 5 Dec** | Nothing | **I6 Access register (no secrets)**: who holds which role in which client system (client back-offices, portals), granted when, **expires when**; P1 alert 7 days before expiry; leavers' accounts listed for revocation (ties to owner transfer, D-34 C8). **I7 Security finding** case type with an evidence pack (files) and "fixed on client side / server side / verified by client" states |
| Client E −33 % traffic challenge (a tenant), Client F acceptance thresholds (people ≥ 98 %, engagement ≥ 82 %, age ≥ 80 %, queue ≥ 85 %), our accuracy reports done by hand in Excel | Not in V1 (calibration and accuracy register was V1.1) | **I8 Accuracy test register now**: test per counting point (device SN, window, system vs manual, gender), thresholds per client and metric, report generated from the register (today's Client E report took manual work); a client challenge opens a data-quality case linked to the tests |
| G6E units with one serial prefix rotated 180° | Firmware issues per model/firmware (D-31) | **I9 Known issue by serial range / batch**: an issue can target an SN prefix or shipment batch; every affected device in every project is flagged and the PM gets an action |
| Client G container PoC: port 1883 times out, try 8883 | Network data per site exists | **I10 Network requirements per deployment type** (ports, hosts, protocols) in the Market Input IT section and the installer SOW, so the market's IT opens them before the visit |
| Client H: spares must ship separately; two platforms = two deployment fees | Shipments and quotations exist | **I11** shipment per purpose (installation / spares / replacement); quotation line "platform deployment" per platform instance |
| Decisions pending for Vlad / Dr Tao (Mexico, Portugal, calibration, Japan video, Ukraine cost owner, Client H spares, Vlad's role) | Actions only | **I12 Decision requests**: question, options, decider (CEO / director), due date, linked projects and records; CEO approvals of P-11 use the same object; overdue decisions in the director's desk and the Friday report |

## 4. One structural improvement: the audit passes feed OCS
Today the full truth of operations is produced by the KB audit passes (mail, WhatsApp, DingTalk, minutes) and lands in Markdown on Vlad's PC; OCS receives almost none of it. With D-33 every OCS command is an AI tool, so the audit agent can write into OCS directly as **proposals**: new cases (client complaints, security findings), installer quotes and invoices (E12), POs (E13), shipments (E14), decision requests (I12), contradictions as case comments. PMs confirm in OCS; the KB keeps raw sources and credentials. This turns OCS from a second place to type into the place where the week's findings already are — the condition for the pilot target of ≥ 80 % of updates in OCS.

Order: run it on the three pilot projects first, proposals only (trust level 1), with the source message linked on every proposal.

## 5. Suggested order after the freeze
1. Lint memory fix; Q4 recorded; restore test (before 7 Dec).
2. Audit-pass → OCS proposals for pilot projects (§4).
3. I6 access register and I12 decision requests (small, high value, live problems this week).
4. I3 PO-gate exception, I1 supplier terms, I2 quote ↔ plan.
5. I8 accuracy register (two clients are asking now), I9 serial-range issues.
6. MI-5 country link and MI-6 revisions (after the scoped security review).
7. I4/I5/I10/I11 as part of the Japan and Client H rollouts.
