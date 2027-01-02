# 5. Money

[Contents](user-guide.md) · Next: [Devices](06-devices.md)

Staff only, by role. All amounts here are invented. Our own device cost is not kept in OCS, so no screen shows a margin.

## 5.1 The way of the money for one market

1. Set prices and hourly rate: [quotation settings](09-admin-and-ai.md#95-quotation-settings).
2. Plan the devices of each store: [the installation plan](06-devices.md#61-the-planned-devices).
3. Draft the **client quotation**, print it, send it yourself, **Record as sent**.
4. Record the **client PO**. One PO may cover many stores.
5. Ask installers for quotes, compare, record the CEO approval: [installers](07-market-and-installers.md#74-installer-jobs).
6. Record the installer's invoice, check it, record the payment request.
7. After acceptance record the **client invoice**, then its payment.

## 5.2 Overview

![Commercial overview](img/commercial.jpg)

How far the money has come, by market and store. A document over several stores counts on each store by its share: its sensors and work (devices × price + hours × rate). **Does not add up** lists what to look at: a PO below our amount, a store without a share, proposals waiting.

## 5.3 Records of a store

Store → **Commercial**:

![Commercial tab of a store](img/store-commercial.jpg)

- **Add a record**: client quotation, client PO, client invoice, DPIA, price. Status, number, date, amount in the original currency; for any currency but EUR also the rate. OCS keeps both amounts.
- **Part of the work**: all, hardware, or installation.
- **Cover another store** adds a store of the same client and country to a quotation, PO or invoice. **Take off** needs a reason.
- **Attach file** on the line, **Archive** for a wrong record.
- **Set store pricing**: this store's own rate, hours or devices, with a reason only staff read.

| Condition | What happens |
|---|---|
| You enter a record | Confirmed by you at once. From an AI agent: waits for a person |
| A revised quotation | **Archive** the old one first, or both count |
| The stores add up to more than the PO | Action for the PM (R41); never a block |
| Two open POs for the same part of the work | Action (R13). A hardware PO and an installation PO side by side are fine |
| Installed without a confirmed PO | Action (R14), and the PO gate stays open (R48) |
| Accepted 5 working days ago, no client invoice | Action (R5) |

**No PO yet, only a letter?** A PM fills **Letter of commitment instead of the client PO**: where the letter is, when the PO is due → **Ask the sponsor**. When the sponsor accepts it, the alert rests until that day; if the PO is still missing the day after, the PM gets an action (R46).

![Letter of commitment](img/store-letter.jpg)

**Warranty.** At the bottom of the store's **Commercial** tab: in warranty until which day, ended, not started, or no terms recorded. **Record the warranty terms** (director, PM, finance) takes the months, what they start with (the delivery of the hardware, the installation or the acceptance), and the contract clause or e-mail where this is stated. The terms hold for the client in every country, or only for this country, whose own terms go first. A case of the store shows the same line. The client never sees it.

## 5.4 Client quotations

![Client quotations](img/client-quotations.jpg)

**New quotation**: client, market, title, issue date, full or partial installation, the stores → **Create draft**.

![New quotation](img/form-quotation.jpg)

| Condition | What happens |
|---|---|
| A store has no planned devices, or a model has no price | OCS refuses and names it |
| Hours other than the time standard | Need a reason |
| A store has its own planned pricing | It goes first; each hourly rate has its own line |
| You sent it | **Record as sent** → **Yes, I sent it**. From then on it counts against the PO and stays |
| The draft is wrong | **Archive the draft**, with a reason |
| It was made outside OCS | Record it on the store as **Client quotation** (D-68) |

**Print or save as PDF** makes the document. OCS never sends it.

## 5.5 DPIA / LPA by country

![DPIA and LPA by country](img/country-compliance.jpg)

A client agrees DPIA and LPA *per store* or *per country*; only a director changes that. Per country, one record covers every store there: **Record a country DPIA or LPA**.

| Condition | What happens |
|---|---|
| Installed, DPIA not approved | Action (R24) |
| Calibration asked for, DPIA not approved | OCS records neither access nor calibration (R10, R37) |
| A PO for a country without an approved LPA | Action (R40); never a block |

## 5.6 Installation costs

What installers quote and invoice, per market.

![Installation costs](img/installation-costs.jpg)

**Record a quote or invoice**: installer, number, date, currency, the stores it covers, its lines. A line is for one store or **Common (split equally)**. Enter a deduction as a positive amount. An invoice names the quote it settles and, per store, whether the visit was **Done**, **Skipped** or **Partial**.

![Record a quote or invoice](img/form-costs.jpg)

| Mark | Meaning |
|---|---|
| **above quote (R42)** | The store was invoiced above its quote; the PM gets an action |
| **quoted, not planned** / **planned, not quoted** | Quote and installation plan disagree |
| **PO less installer** | The store's share of the PO minus the installer's invoice, or quote. Red below zero. Not the margin |
| — | No PO, no share or no installer price: the store is not in the total |

## 5.7 Installer terms

**Commercial → Installers**: the terms of every company and [what it holds](06-devices.md#64-installer-stock); **Show one installer** leaves only that company. Credit limit, payment days, advance, cancellation. A director or finance records them with their source. Invoices over the limit or past the payment days are marked. OCS does not see bank payments.

![Installer terms](img/installer-terms.jpg)
