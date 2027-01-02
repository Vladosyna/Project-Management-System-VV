# 03 — Engineering rules and guardrails

Audience: you (Claude) and the PM-developers you coach. Rules marked **[enforced]** are checked by a hook, lint rule or CI; the rest you check in review.

## 1. The six layers of protection

| Layer | Mechanism | Bypassable? |
|---|---|---|
| 1 Instructions | CLAUDE.md, docs/ocs, project skills | Yes — advice only |
| 2 Claude Code hooks | `.claude/hooks/`: protected paths, dangerous shell commands, lint after edit, verify before stop | Only by editing `.claude/**`, which is itself protected |
| 3 Repo tooling | TypeScript strict, ESLint boundaries, Prettier, pre-commit | No — repeated in CI |
| 4 CI + branch protection | Required checks, CODEOWNERS on protected zones, PR size limit | No |
| 5 Architecture | One write path, deny-by-default permissions, RLS, archive-only | Mistakes have nowhere to go |
| 6 Generators | `pnpm gen:*` creates structure with tests | — |

## 2. Branches, commits, PRs

- Branches: `feat/<module>-<short>`, `fix/<module>-<short>`, `arch/<short>` (protected zones), `docs/<short>`. **[enforced]** no direct push to `main`, no force push.
- Commits: Conventional Commits (`feat(cases): add ETA history`). One logical change per commit.
- PR: ≤ 400 changed lines excluding generated files and lockfiles **[enforced in CI]**; template filled (what, why, SOP clause / epic, screenshots for UI, verification evidence); preview link; at least one human approval; protected zones need the architect role **[enforced, CODEOWNERS]**.
- AI-authored PRs carry label `ai-assisted`. AI never merges.

## 3. TypeScript

- `strict: true`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes` **[enforced]**.
- No `any`, no `@ts-ignore`, no non-null `!` without a comment explaining why **[enforced: lint]**.
- Types come from `packages/contracts` zod schemas (`z.infer`). Do not redeclare shapes.
- Validate at every boundary: HTTP input, job payload, webhook, file import, MCP tool input.

## 4. Structure

- New module → `pnpm gen:module <name> "<purpose>"` (registers it in the protected `permissions/all.ts`, so `arch/` branch). New command → `pnpm gen:command <module> <verb-noun> [--roles pm,director]`. New query → `pnpm gen:query <module> <noun> [--roles …]`. New SOP rule → `pnpm gen:rule <module> <rule-key> --cite "SOP-DEL-01 §8" --sop-version 1.3`. New screen → `pnpm gen:screen <route> --title "…" --title-zh "…"`. New migration → `pnpm gen:migration <name> [--table <table>]` (protected, `arch/` branch). A new permission is reserved (no roles) until `--roles` or an edit gives it some; the generator refreshes the permission matrix. Generators never overwrite; `pnpm gen:selftest` (CI job `generators`) proves their output passes `pnpm verify` and `pnpm e2e` unchanged **[enforced: CI]**.
- Business logic only in `packages/core`. API handlers and UI components contain no rules.
- Import other modules only through their `index.ts` **[enforced: boundaries]**.
- Database only through the module's `repository.ts` **[enforced: lint bans db imports elsewhere]**.
- UI only from `packages/ui`; no raw hex colours, font names or inline style objects outside `packages/ui` **[enforced: lint]**.
- No new dependency without the architect role (package.json is protected) **[enforced]**.

## 5. Errors and logging

- Throw typed `DomainError` subclasses (`NotFound`, `Forbidden`, `RuleViolation{clause}`, `Conflict`, `ValidationFailed`); the API maps them to HTTP codes. Never swallow errors.
- `RuleViolation` carries the SOP clause so the UI can show "Blocked by SOP-DEL-01 §8: item A4 missing".
- Logs: structured JSON, request id, actor id. No personal data (names, emails, phones) and no secrets in logs **[CI: log scanner on tests]**.

## 6. Data rules

- Archive, never delete business records **[enforced: lint bans `.delete(` in repositories except audit-free technical tables listed in db/allowlist]**.
- Every table with client data has `client_id`, RLS policy and a policy test (migration template includes both).
- Dates: UTC timestamps; IANA time zone on site; plan dates date-only.
- Money: integer minor units + currency.
- IDs: UUID v7 internally; business keys (Project ID, CS-number) as unique columns.

## 7. Security baseline

- Secrets only from environment / secret manager; `.env*` git-ignored; secret scanning in CI **[enforced]**.
- Dependency audit and Semgrep in CI **[enforced]**.
- Output encoding by the framework; no `dangerouslySetInnerHTML` **[enforced: lint]**.
- File uploads: type and size allow-list, virus scan hook (V1.1), stored outside web root.
- Before any external user (client, partner) gets access: an independent security review of identity, permissions and RLS (human, not only AI).
- **Installer accounts** (D-83): only the jobs of the own company with their camera points, crew lists and files, and the site page of the store once a person showed it (E12 AC2). The same review, and PostgreSQL sets the limit there too.
- **Scoped external token** (Market Input country link, D-37) — the first external access, allowed before the client portal only after a security review scoped to this capability; the audit and attack tests of 1 Jan 2027 count as that review (D-102):
  - Scope: one client × one country; writes only answers, files and market comments of the form requests of its batch; reads only those answers, the Vionvision comments addressed to the market, the firewall addresses its stores must allow (D-87) and the confirmed people of a visit that is still open (D-50). Nothing else in OCS, no other client, no internal data, no staff names beyond the market's PM contact.
  - Named contributors: name + e-mail at one of the client's domains named on the link (D-99), verified by a one-time code to that e-mail before the first write; every answer is audited under the contributor, never under the link.
  - Token stored only as a hash; high-entropy; expiry (end of rollout + 30 days); revocable and re-issuable by the PM; rate-limited per token and per IP; one-time codes short-lived and rate-limited.
  - Enforced in RLS as its own actor kind with the token's client and country, through the one write path (commands), like every other actor.
  - Uploads under the file rules above (allow-list, size, virus scan, the deployment's storage only (D-48)); no personal data in logs.

## 8. Internationalisation and accessibility

- Every user-visible string is an i18n key with EN and 中文 values **[enforced: lint no-literal-string in JSX]**.
- Keyboard reachable, labelled controls, contrast per design tokens; `web-design-guidelines` skill review on new screens.

## 9. Design system

- Tokens from the Vionvision design system (primary #0066ff, ink #0c1b2b, surfaces #f0f1f6 / #ffffff, rule #d9d9d9; Arial / Microsoft YaHei / PingFang SC). The mockups in `docs/ocs/reference/mockups` are the visual reference for layout and density.
- Chips/status colours are semantic tokens (ok, progress, risk, wait, breach), never ad-hoc.

## 10. What PM-developers may and may not do

| May (feat/fix branches) | May not (arch/ only, architect review) |
|---|---|
| Screens, components from packages/ui | Change identity, permissions, RLS, migrations |
| Commands and queries inside an existing module | Change contracts shared across modules |
| SOP rules as config with tests | Add dependencies, change CI, hooks, infra |
| Imports for their projects (dry-run first) | Touch production data or secrets |
| Tests, docs, i18n strings | Edit decisions log or CLAUDE.md |
