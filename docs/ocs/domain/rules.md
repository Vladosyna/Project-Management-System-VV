# Alert and validation rules R1–R23

Levels: **P0** same day · **P1** within 2 working days · **P2** within the week. Every hit has an owner, a due time and a handling log. "Block" means the save is refused with the clause shown, not an alert. Working days use the CN/EU calendars of the people involved.

Working calendars (`packages/core/calendar`): **CN** from the State Council notice per year (2026 and 2027 loaded; a year without the official notice throws instead of guessing); nationwide public holidays of **AT, BE, DE, EE, ES, FR, GB, GR, IT, JP, LT, LV, MT, NL, PL, PT, SE** computed from fixed dates and Easter (Orthodox Easter for GR; regional holidays not yet included); any other country counts with the GB calendar and is named on the schedule. Each rule config names whose calendar applies.

| # | Rule | Fires when | Level | Phase |
|---|---|---|---|---|
| R1 | Shipment without SN / MAC | Not a block (D-80): a shipment is confirmed also without codes, OCS says how many are missing | — | Withdrawn |
| R2 | Not received 3 days after ETA | In transit and today > ETA + 3, no arrival confirmation (D-34 N3 moves shipments to V1) | P1 | V1 |
| R3 | Installed, not calibrated after 7 days | Installed on or after 1 Jan 2027, no calibration done; withdrawn once it is (`calibration.config.ts`) | P1 | V1.1 |
| R4 | Site late against plan | From the working day after the planned installation, while the installation is not recorded; not while R9 asks about the same store | P2 | V1 |
| R5 | Invoice-ready, no invoice | No invoice 5 working days after acceptance gate | P1 | V1 |
| R6 | Duplicate SN | Block at save: same SN (any case) in two active records. Not the MAC: it can change on restart (D-29) | P0 | V1 |
| R7 | Site Information Card missing | Incomplete 10 calendar days after request — step `card_requested`, cleared by `card_complete` (SOP-DEL-04; Vlad 29 Nov) | P1 | V1 |
| R8 | Installation date not agreed | 20 days before the planned installation, no date agreed with the market (template-configurable; D-44) | P1 | V1 |
| R9 | Readiness / go-no-go not passed | ≤ configured working days to installation (PMI template: D−2), readiness not confirmed | P0 | V1 |
| R10 | Calibration without written DPIA | Calibration requested, DPIA not approved for the store or its country; OCS then records neither access nor completion (D-34 C2) | P0 | V1.1 |
| R11 | Calibration access about to expire | < 6 h of the recorded access left (48 h by default), or already ended, not done | P1 | V1.1 |
| R12 | Quote ≠ design | Quoted sensor count differs from current design | P0 | V1 |
| R13 | Site in two POs | Same site in more than one open PO for the same part of the work (all, hardware, installation; D-45) | P0 | V1 |
| R14 | Installed without PO | Installation recorded, no PO linked | P0 | V1 |
| R15 | Sensor offline after go-live | Offline > 24 h (device platform); the action goes to the store's engineer, to its PM where there is none (D-98) | P1 | Jan |
| R16 | Partner update overdue | No partner update 48 h after installation day; until partners work in OCS, R4 asks the PM, so nothing is raised under this number yet | P2 | Later |
| R17 | Case not triaged | No owner after 4 working hours (P0) / 1 working day (others) | P0 | V1 |
| R18 | Work item without ETA | No ETA 2 working days after acceptance or assignment | P1 | V1 |
| R19 | ETA passed | Today > ETA, not done; delivery owner notified on second slip | P1 | V1 |
| R20 | Client update overdue | Client-visible case without update: P0 daily, P1 twice a week, P2 weekly | P1 | V1 |
| R21 | Conflicting answers | Another answer to a question of the capability matrix (Knowledge) is refused until it says why it changes; the earlier one stays as history (D-34 C9) | P1 | Jan |
| R22 | Change to live devices without client notice | A change recorded as made without the client's notice, approval or contract, or before it — block (`devices.liveChange.execute`, Change-management SOP Part 1) | P0 | V1.1 |
| R23 | Message not linked | Inbox message untouched for over 1 working day (China); marked in **Letters to sort**, no action, as a letter has no store | P2 | V1 |
| R24 | Installed without DPIA | Installation recorded, DPIA not approved for the store or, where the client agrees it per country, for its country (D-34 N2, D-45) | P0 | V1 |
| R25 | Installer invoice without client PO | Supplier invoice recorded for a site with no client PO (D-34 N2) | P0 | V1 |
| R26 | Site without owner | Active site with no owner, or owner flagged as leaver (D-34 N2, C8) | P1 | V1 |
| R27 | Negative margin | Approved installer cost > client price for the site (P-03, D-34 N2); documents over several stores count by the store's share (D-44 (3), D-66 (5)) | P0 | V1 |
| R28 | Shipment held in customs | Carrier status shows customs hold (D-34 N3) | P1 | V1 |
| R29 | Quote above average | Installer quote above the running average of confirmed quotes of the same country and scope, per sensor (labour ÷ sensors, total ÷ sensors), by more than 20 % once at least 3 such quotes exist (D-44; not the time standard) | P1 | V1 |
| R30 | Reply owed | Client thread awaiting our reply > 2 working days in the store's country (a letter from an installer's OCS account address does not count); asks the case owner, gone once our reply is in the mailbox (rule of 25 Oct, D-34 C6) | P1 | V1 |
| R31 | Readiness evidence missing | Readiness checklist item without photo/written evidence 2 working days before installation (D-34 C3) | P0 | V1 |
| R32 | Readiness not confirmed at D−20 | A planned installation date exists and readiness is not confirmed 20 days before it (country working calendar). An alert, not a block: an installer may be booked before readiness (D-47) | P1 | V1 |
| R33 | Item on a departed owner | Open item, site, case or thread owned by a person flagged as leaver (D-34 C8) | P1 | V1 |
| R34 | Market input not started | Form not started 3 working days after sending: the form is open and the market has a working link (D-37) | P2 | V1 |
| R35 | Market input incomplete at D−20 | The market's required answers missing 20 working days before the planned installation; items due later (D−2, acceptance) do not count (D-37) | P1 | V1 |
| R36 | Readiness missing at D−2 | Required Part C D−2 items open → the go/no-go is refused; a PM or director (never an AI agent) may record it with a reason ; an agent writes it down only with an installation that has taken place, with its proof (D-37, D-34 C3, D-79, D-90) | P0 | V1 |
| R37 | DPIA missing for calibration | The same case as R10, raised once, as R10 (D-37, D-34 C2) | P0 | V1 |
| R38 | Promised attachment overdue | A file "To be provided", or a checklist item that comes later, past its promised date (D-37, D-70) | P1 | V1 |
| R39 | Returned form not corrected | Returned form request not corrected 2 working days after return (D-37) | P1 | V1 |
| R40 | PO without LPA | A confirmed client PO for a store whose country has no approved LPA, for clients that agree the LPA per country — an alert, never a block: PO and LPA often arrive together (D-45) | P1 | V1 |
| R41 | PO exceeded | The stores a confirmed client PO covers add up to more than the PO amount — by their calculated amounts (price list × plan or own pricing) or by the sent quotations (each counted once; one that also covers stores outside the PO is not compared, D-78); same currency only. An alert for the PM, never a block (D-62, Vlad 9 Dec) | P1 | V1 |
| R42 | Installer invoice above quote | A store's share of a confirmed installer invoice exceeds its share of the confirmed installer quote it settles (D-66) | P1 | V1 |
| R43 | Form changed after it was accepted | An answer behind the installation date, readiness, the visit or the network changed after Vionvision accepted the store's form. From D−2 (2 working days) a readiness item that changed after the go/no-go and is no longer settled reopens the go/no-go (D-37 decision 5) | P1; P0 from D−2 | V1 |
| R44 | Devices short before installation | From 10 working days before the installer job's date (else the planned installation): the plan's items minus what was sent to or used at the store, minus the installer's free stock, earlier installations first; in transit counts (D-59). One internal action, its title follows what is short | P1 | V1 |
| R45 | Role in a client system ends | From 7 days before the end of a role one of us holds in a client's system, and after it, to its holder; a role of somebody who left, to who recorded it (I6, D-58) | P1 | V1 |
| R46 | PO promised by a letter is late | The sponsor accepted a letter of commitment instead of the client PO (SOP-DEL-01 §8 C2) and the PO is not recorded by its due date; until then R14 rests for that store (I3, D-58) | P0 | V1 |
| R47 | Device from a bad batch | A store has a device whose SN starts like a batch with a known problem (degraded or critical); to its PM, one action per store (I9, D-58) | P1 | V1 |
| R48 | PO gate without a PO | The PO gate of a store passes only when a confirmed client PO covers it (own or linked); a director (never an AI agent) may close it with a reason (SOP-DEL-01 §8 C2, D-84) | P0 | V1 |
| R49 | Value to confirm | A mail, file or record states another number of sensors or installation date for a store than OCS uses: the value is "to confirm" until a director or PM (never an AI agent) settles which is valid; settled on another value, it stays marked until the plan or the date is changed (D-85) | P1 | V1 |
| R50 | Ready to calibrate | Installed (whenever that was), DPIA approved, no calibration done; withdrawn once it is, or when R3 takes over (Vlad, 25 Dec; `calibration.config.ts`) | P2 | V1.1 |
| R51 | Calibration under way (director) | A calibration is asked for and the DPIA approved. Where the client approves first: every director asks for the approval in the client's system (P1), until the hours of access are recorded, and again when they end without a calibration. Elsewhere, and for a large site: the director only sees it (P2), until it is done (D-98) | P1, P2 | V1.1 |
| R52 | Store can be calibrated (engineer) | The hours of access are recorded, or no approval is needed: the engineer of the store is told, with the hours; the PM where the store has no engineer. Withdrawn once done, withdrawn or the access ended (D-98) | P1 | V1.1 |
| R53 | Readiness check with the client | SOP-DEL-04 §3 step 6: 14 and again 7 calendar days before the planned installation the PM checks readiness with the client; the action names the checklist items still open. The second check replaces the first; a moved date starts them again; withdrawn once readiness is confirmed or the store is installed. A reminder, not a block; nothing goes to the client (Vlad, 26 Dec; `readiness-check.config.ts`) | P1 | V1.1 |
| R54 | Site card not checked | SOP-DEL-04 §3 step 4: `card_received` is 2 working days old (the store's country) and neither `card_complete` nor `installed` is recorded; the action names what the store's forms still miss, for one list to Sales. A reminder, not a block (Vlad, 27 Dec; `card-check.config.ts`) | P1 | V1.1 |
| R55 | Go/no-go not recorded | SOP-DEL-04 §3 step 7: the planned installation is 1 working day away or less, readiness is confirmed and no go/no-go is recorded; without readiness R9 asks. A reminder, not a block (Vlad, 27 Dec; `go-no-go-due.config.ts`) | P0 | V1.1 |
| R56 | Installation visit without a record | SOP-DEL-03 §5.1 (a record the same day): `installed` is recorded, it is the next working day or later (the store's country) and the store has no visit record of type installation. Only installations from 1 Jan 2027; other visits are known to OCS only once recorded. A reminder, not a block (Vlad, 1 Jan; `visit-record.config.ts`) | P1 | V1.1 |
| R57 | Store not told of the visit | SOP-DEL-03 §3 and communication norms §2: from 3 working days before the planned installation (the store's country) the PM tells security and the facility manager who comes, where and when. OCS cannot see it, so the PM closes the action; a moved date asks again. Withdrawn once installed or the day has passed. A reminder, not a block (1 Jan; `visit-notice.config.ts`) | P1 | V1.1 |
| R58 | Cameras up, store about to open | The device platform calls the store pending opening and lists a camera of it, and no calibration was done or asked for: it has to be calibrated (Vlad, 2 Jan). Left to R3 and R50 once those apply. The store is then also in the list of stores waiting for calibration. To the store's engineer, the PM where there is none; the DPIA has to be approved first (D-34 C2) | P2 | V1.1 |

Intake (SOP-DEL-01) rules — implemented as validations, not alerts:

| Rule | Clause |
|---|---|
| Blank mandatory item → submission refused; N/A needs a reason | §6, step 2 |
| Blocking items A1, A4, A6, C2, D1, F1 cannot be conditions | §8 |
| Condition deadline ≤ 5 working days; expiry → P1 alert to Sales owner + Delivery Director | §8 |
| Conditional Start only by permission holder (Hai Tao), with missing items + deadline ≤ 5 working days | §9 |
| Dispute → decision due in 2 working days; work does not start while open | §9 |
| Group F (verbal commitments etc.) only in restricted notes | §5 |
| Active projects at effective date: handover folder within 10 working days | §11 |

Site rules (SOP-DEL-04): no installation date before the card is complete; go/no-go the working day before; acceptance evidence per standard (S form / L certificate). Visit rules (SOP-DEL-03): same-day record (P1 alert next morning if a visit has no record); no new commitments on site → client requests become cases/actions for Sales + Delivery Director.
