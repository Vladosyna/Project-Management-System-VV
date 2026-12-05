# Store installation plan and sensor stock check (D-59, D-60)

Status: **draft for Vlad's approval** (5 Dec 2026). No code before approval.

## 1. What Vlad asked

- **D-60 (store plan):** a PM doing the technical part of a project (a "PM-engineer") builds the store's full
  installation plan in OCS: sensors, mounting, accessories and counts. No new role: every PM already holds
  `quotations.proposal.save`; the person's name on each version shows who did it. A PM may still fill the plan from
  the commercial proposal. The plan is saved, versioned and visible for oversight.
- **D-59 (stock check):** 10 working days before a store's installation date, check that store stock plus the
  installer's stock covers the plan; signal a shortfall.

## 2. Catalogue (config, cited D-60)

`packages/core/quotations/catalogue.config.ts`, one list; codes are stable, labels via i18n (EN + 中文).

| Code                                 | Item                  | Colour        |
| ------------------------------------ | --------------------- | ------------- |
| `G6-W`, `G6-B`                       | Sensor G6             | white / black |
| `G6S-W`, `G6S-B`                     | Sensor G6S            | white / black |
| `G6H-W`, `G6H-B`                     | Sensor G6H            | white / black |
| `POLE-20-40`                         | Pole 20–40 cm         | —             |
| `POLE-40-80`                         | Pole 40–80 cm         | —             |
| `MOUNT-POLE`                         | Round mount for poles | —             |
| `MOUNT-BRACKET-W`, `MOUNT-BRACKET-B` | Bracket mount         | white / black |
| `CBOX`                               | C-Box                 | —             |

Adding an item later is a config change with a new decision line, not a migration.

## 3. Store plan

- Reuses `site_proposal` (D-43): already versioned per store, one active version, earlier ones archived, never
  deleted. `items` is jsonb, so **no migration**: the zod schema widens from `{model, count}` to `{code, count}`
  lines per catalogue item, plus an optional note per store.
  - Old versions (`{model, count}`) are read as sensors of unknown colour; the next save must pick a colour.
- Each save records who and when (already) and the change versus the previous version (old → new per line) in the
  audit event. The screen shows the history: version, author, date, what changed.
- `proposalRef` becomes optional: a PM-engineer's plan may exist before a commercial proposal. The quotation draft
  keeps reading sensor lines only, so commercial numbers do not change.
- Screen: the existing store proposal page becomes "Installation plan": one table of all catalogue items with a
  count field each (empty = not needed), totals per category, history below. Internal only; the client summary
  keeps showing models and counts only.

## 4. Stock and the check

### 4.1 Installer stock — new ledger (migration 0042, `arch/`)

`partner_stock_entry`: partner, catalogue code, quantity (+ in / − out), kind
(`received` | `in_transit` | `used` | `adjusted`), site (for `used`), shipment (for `received` / `in_transit`),
reason (required for `adjusted`), who, when. Append-only: a mistake is corrected by a new `adjusted` entry; nothing
is edited or deleted. Balance = sum per partner × code. Internal only (RLS); later readable by that partner in the
partner portal (V1.1) to reconcile actual vs recorded.

- A shipment to an installer (not to a store) posts `in_transit`, then `received` on delivery. One shipment may
  cover several projects or spares: it is not tied to a store.
- Installation scans (`device_movement`, purpose installation) post `used` for sensors; accessories are posted
  `used` when the PM closes the installer job (counts from the active plan, editable).

### 4.2 Store stock

Devices delivered or in transit to that store (existing shipments and shipment items), minus those moved away.

### 4.3 Rule `lifecycle/rules/stock-check` (D-59)

- Date: installer job `scheduled_on`; if empty, the project's planned installation date. Calendar: the existing
  working-day calendar.
- From 10 working days before the date until installation, per catalogue code:
  `planned − store stock − free installer stock`, where free installer stock = balance minus what the same
  partner's stores with an earlier installation date already need. In transit counts as available.
- Shortfall → one internal action for the store's PM ("Short: 3 × G6-W, 2 × MOUNT-POLE — installation 18 Dec"),
  updated, not duplicated, on each daily run; closed automatically when covered. Staff only; never shown to the
  client; the partner is never named to a client.
- Example tests: enough in store; enough only with installer stock; two stores competing for the same installer
  stock; in transit counted; 11 vs 10 working days; no date → no check.

## 5. Order of work

1. Catalogue config + widened plan schema + plan screen with history (`feat/`, no migration).
2. Migration 0042 `partner_stock_entry` + RLS tests (`arch/`).
3. Ledger commands: post from shipments and scans; manual `adjusted` with reason.
4. Stock check rule + daily job + action.
5. Partner portal view (with the portal, V1.1).

## 6. Assumptions (correct me)

- A1: Sensor colour matters for stock (a white sensor does not cover a black one).
- A2: The round pole mount fits both pole lengths; one `MOUNT-POLE` per pole.
- A3: The check covers accessories too, not only sensors.
