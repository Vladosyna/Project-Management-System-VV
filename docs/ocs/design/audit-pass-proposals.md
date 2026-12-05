# Design note — audit pass → OCS proposals (review 4 Dec §4, D-58 item 2)

Status: **approved by Vlad, 5 Dec 2026**: option (b), the generic `ai_proposal` queue; pilot scope as below.

## Goal

The KB audit passes already read mail, WhatsApp, DingTalk and minutes every few days and find the week's facts: new quotes and invoices, POs, shipments, complaints, security findings, decisions needed, contradictions. Today these facts end up in Markdown on Vlad's PC. With this change, the audit agent writes them into OCS as **proposals** (trust level 1, `08-ai-and-mcp.md`). A PM confirms, edits or rejects each one in OCS. The KB keeps the raw sources and credentials; OCS gets the facts. This is how the pilot can reach "≥ 80 % of updates in OCS".

## Principles

1. **Proposal only (trust level 1).** Nothing the agent writes is live until a person confirms it. That covers money, client-visible content, dates, owners and status changes. No promotion to automatic before the 22 Dec triage, and only by a decision-log entry (08: accept-without-edit rate above 90 % for 4 weeks).
2. **Source on every proposal, required.** Each proposal carries `source = { kind, ref, label }`:
   - `kind`: `mail | whatsapp | dingtalk | minutes | kb_file`;
   - `ref`: the Message-ID, message id or KB path;
   - `label`: a one-line description, for example "Partner A mail 2 Dec 14:05".

   No raw message body, no personal data beyond what the record itself needs, no credentials. The KB keeps the original.
3. **Idempotent.** The key is `(source.ref, command, target)`. Running the same pass twice proposes nothing new (08: "two agents proposing the same case from the same Message-ID produce one proposal").
4. **Pilot client only.** The agent may write only for the stores of the pilot client (an allow-list of client ids in the deployment config). Anything else is refused and stays in the KB.
5. **One identity.** The agent acts as `mcp:kb-audit` on behalf of a named staff account, so the audit trail shows the agent, the person and the source.
6. **Same write path.** The agent goes through MCP. MCP calls the kernel commands, with the same permission check, validation, rules, audit and outbox as any other write (CLAUDE.md rule 9). There are no direct database writes.

## What the agent calls

### A. Commands that already exist and already treat an agent's call as a proposal

| Finding in the audit pass | Command | What a person does next |
|---|---|---|
| Installer quote | `installers.quote.propose` | `installers.quote.confirm`, then CEO approval (P-11) |
| Installer invoice | `installers.supplierInvoice.record` (an agent's call stays unconfirmed) | `installers.supplierInvoice.confirm`, then `check` |
| Client PO, DPIA, invoice | `commercial.record.propose` | `commercial.record.confirm` |
| Shipment | `shipments.shipment.propose` | `shipments.shipment.confirm` |
| File (PO PDF, drawing, photo) | `files.file.store` (an agent's file must be confirmed) | `files.file.confirm` |
| Market Input answers | `forms.answer.propose` | `forms.proposal.decide` (next Steve PR) |

**Gap 1.** In these commands `sourceRef` is optional. The rule would be: **required when `actor.via` is set**. This is a small change in each command, with a test that an agent call without a source is refused.

### B. Findings with no proposal path yet

These calls would create **live** records today: `cases.case.open`, `cases.caseComment.add` and `work.action.create` do not treat an agent differently. They need a proposal path before the agent may use them:

| Finding | Target | Proposed path |
|---|---|---|
| Client complaint, security finding, data-quality challenge | a new case | proposal → a person opens the case (the case stays internal, D-53) |
| A new fact on an existing case (status, ETA, contradiction) | a case comment / status | proposal on the case |
| Something to do, with an owner and a date | an action | proposal → `work.action.create` |
| A decision needed (I12) | a decision request | proposal once I12 exists |

**Option (b), recommended:** one generic **`ai_proposal`** table and queue. It holds the target command, the input as JSON, the source, the agent, the status (open / accepted / edited / rejected), who decided, when, and a reason. Accepting re-runs the target command **as the person**, so the normal rules and audit apply. One "Proposals" list per PM and per project shows everything waiting.
- Pros: one mechanism for every future proposal type; the accept-without-edit rate is measurable per type, which is the promotion rule in 08; and it is the `AiProposal` queue that 08 already names.
- Cons: one migration (`arch/`), plus one screen.

**Option (a):** a `propose` variant per module, as already done for quotes, records and shipments. It is more code per type, has no common list, and the rate has to be measured in each module.

Option (b) covers group B only. Group A keeps its existing per-module confirmation, which already works and is tested.

## Agent output → OCS (per audit pass)

1. The agent reads its pass, as today.
2. For each finding on a store of the pilot client, it calls the matching command or `ai_proposal` with the source.
3. It writes a pass summary in the KB: n proposals sent, n skipped (store not in the pilot, duplicate), n refused (validation), each with the reason.
4. The PM sees the new proposals on **My desk**. The director sees how many are open per project.

## Not in scope

No outbound messages of any kind (rule 4). No client-visible changes; publishing stays human (D-53). No ticket-system sync (D-52, waits for the API). Data from China-hosted systems follows D-46 / rule 7.

## Plan after approval (each step one PR ≤ 400 lines)

1. `sourceRef` required for agents in the six commands of group A, with tests.
2. `arch/`: migration `ai_proposal` + RLS (internal only, no DELETE, decision columns only).
3. `work.proposal.create` / `decide` + group B targets (case, case comment, action), with tests.
4. Proposals list on My desk and on the project page (EN + 中文), with a Playwright check.
5. Pilot client allow-list config + the agent's instructions (`12-ai-agents.md`, `apps/mcp/src/instructions.ts`).
6. A dry run on one past audit pass, with the counts reported to Vlad.

## Decisions (Vlad, 5 Dec)

1. **Option (b) approved.** One generic `ai_proposal` queue for group B: cases, case comments, actions, and decision requests later (I12).
2. **Pilot scope: one client, all of its data.** Vlad: "test fully on one client, use everything there is; the more test data, the more likely we find errors". The allow-list holds that **client** (all its stores), not three projects. The client is set in the deployment config on the server; it is not named in the repository (rule 3).
3. **Agent account.** Assumption, until Vlad says otherwise: the agent acts for the staff account of the person who connects it through MCP (Vlad for the pilot), with the identity `mcp:kb-audit`.
4. **Pilot server and restore test:** Vlad, morning of 7 Dec. Q4 is recorded then.
