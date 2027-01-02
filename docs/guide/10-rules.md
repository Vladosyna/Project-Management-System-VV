# 10. Rules, alerts, roles

[Contents](user-guide.md)

Source of truth: the SOPs (`docs/ocs/domain/sop/`), the rule list (`docs/ocs/domain/rules.md`) and the decisions (`docs/ocs/01-decisions.md`). If a screen and an SOP disagree, tell Vlad.

## 10.1 What OCS refuses, and who may go around it

| You want to | OCS refuses while | Who may go around it |
|---|---|---|
| Submit a Handover Card | An item is blank or an N/A has no reason | Nobody |
| Accept it with a condition on A1, A4, A6, C2, D1, F1 | Always | Nobody; the sponsor may authorise a Conditional Start |
| Set an installation date | *Card complete* is missing; the store is on hold or closed | Director or sponsor, by switching the handover off for the market or the client |
| Mark the date **Confirmed** | There is no confirmation reference | Nobody |
| Record a step | Earlier steps are missing | Tick **Done as well** |
| Record readiness or acceptance | There is no written confirmation of the client | Nobody |
| Record go/no-go (R36) | A required D−2 item is open | PM or director, with a reason |
| Pass the PO gate (R48) | No confirmed PO covers the store | Director, with a reason |
| Record calibration or access (R10) | The DPIA is not approved | Nobody |
| Record a live change as made (R22) | The client's notice is missing or later | Nobody |
| Register a device (R6) | The serial number is active elsewhere | Nobody; move or take back the other record |
| Change an answer in Knowledge (R21) | You do not say why | Give the reason |
| Give R&D a task | The case lacks store, device, version, time window or evidence | Add it under **Facts for R&D** |
| Publish a text to the client | It names a partner | Nobody; write Partner A, B or C |
| Confirm a shipment | The declared value is missing | Type it there |
| Approve an installer quote | There are fewer than two comparable quotes | Give the reason (P-12) |
| Pass an installer invoice | Wrong installer, visit not done, or over 10 % above the quote | Dispute it, or record a change |

## 10.2 Alerts

An alert is an action OCS raises by itself, once per store and rule. It goes away when the gap is closed. P0: the same day. P1: within 2 working days. P2: within the week. Stores on hold or closed raise none. The same alert in three stores or more is one line with their number; **Open list** or **Show stores** names them.

| Rule | Fires when | Goes to | Level |
|---|---|---|---|
| **Before the installation** | | | |
| R7 | Card still incomplete 10 days after the request | PM | P1 |
| R54 | The card came back 2 working days ago and *Card complete* is not recorded, with what is missing | PM | P1 |
| R8 | 20 working days before: date not agreed with the market | PM | P1 |
| R32 | 20 working days before: readiness not confirmed | PM | P1 |
| R53 | 14 and again 7 days before: check readiness with the client, with what is still open | PM | P1 |
| R9 | Shortly before (template, e.g. 2 working days): readiness not confirmed | PM | P0 |
| R57 | 3 working days before: tell security and the facility manager who comes, where and when; close it once they know | PM | P1 |
| R55 | The working day before: ready, but no go/no-go recorded | PM | P0 |
| R31 | 2 working days before: a readiness item has no evidence | PM | P0 |
| R44 | From 10 working days before: devices short | PM | P1 |
| R2 | A shipment not received 3 days after its ETA | PM | P1 |
| R28 | A shipment held in customs | PM | P1 |
| R12 | Installer job and plan count different sensors | PM | P0 |
| R34, R35 | Form not started 3 working days after the link; incomplete 20 working days before | PM | P2, P1 |
| R38, R39 | Something promised did not come; a returned form not corrected | PM | P1 |
| R43 | An accepted answer changed that a decision rests on | PM | P1; P0 from D−2 |
| Intake | A condition's deadline has passed | Sales owner, director | P1 |
| **After the installation** | | | |
| R56 | Installed, and on the next working day the installation visit has no record (installations from 1 Jan 2027) | PM | P1 |
| R4 | The planned day has passed, no installation recorded | PM | P2 |
| R50 | Installed with an approved DPIA, not calibrated yet | PM | P2 |
| R58 | The platform calls the store pending opening and its cameras are up, no calibration asked for or done | Engineer, else PM | P2 |
| R51 | A calibration is asked for: get the client's approval, where that client approves; elsewhere only to know | Director | P1, P2 |
| R52 | A store can be calibrated, with the hours of access | Engineer of the store, or PM if there is none | P1 |
| R3 | Not calibrated 7 days after the installation | PM | P1 |
| R10, R11 | Calibration asked for without a DPIA; access about to end | PM | P0, P1 |
| R15 | A sensor offline for more than 24 hours | Engineer of the store, or PM if there is none | P1 |
| R47 | A device of a batch with a known problem | PM | P1 |
| **Money** | | | |
| R14, R24 | Installed without a confirmed PO; without an approved DPIA | PM | P0 |
| R46 | The PO promised by a letter is late | PM | P0 |
| R13 | More than one open PO for the same part of the work | PM | P0 |
| R40, R41 | PO without a country LPA; stores add up to more than the PO | PM | P1 |
| R5 | Accepted 5 working days ago, no client invoice | PM | P1 |
| R25 | An installer invoice and no client PO | PM | P0 |
| R27 | An approved installer cost above the client price | PM | P0 |
| R29, R42 | A quote over 20 % above average; an invoice above its quote | PM | P1 |
| **Cases** | | | |
| R17 | Not triaged: 4 working hours (P0), 1 working day (others) | Case owner | P0 |
| R18, R19 | A task without an ETA after 2 working days; an ETA that passed | Task owner | P1 |
| R20 | No published update in the rhythm of its priority | Case owner | P1 |
| R30 | A client's letter without our reply for over 2 working days | Case owner | P1 |
| **People** | | | |
| R26 | A store without a project manager | Directors | P1 |
| R33 | Work still owned by somebody who leaves | Directors | P1 |
| R45 | A role in a client's system ends within 7 days | Its holder | P1 |

Marked on the screen, without an action: two values for one fact (R49), a letter unsorted for over one working day (R23).

Added project managers get the same reminders as the main one. Working days follow the calendar of the people involved, China or the store's country.

## 10.3 Who may do what

| Task | Director | PM | Sales | Engineer | Finance | Sponsor | Admin |
|---|:-:|:-:|:-:|:-:|:-:|:-:|:-:|
| Add clients and stores | ✓ | | | | | | ✓ |
| Name project managers, record who leaves | ✓ | | | | | | |
| Fill and submit the Handover Card | ✓ | | ✓ | | | | |
| Decide on the card | ✓ | | | | | | |
| Conditional Start, disputes, letter of commitment | | | | | | ✓ | |
| Record steps | ✓ | ✓ | ✓ | | | | |
| Plan dates, installation points, store status | ✓ | ✓ | | | | | |
| Market Input: answers, review, links | ✓ | ✓ | | | | | |
| Form items and templates, gates | ✓ | | | | | ✓ | |
| Confirm or archive commercial records | ✓ | ✓ | | | ✓ | | |
| Draft quotations, plan devices of a store | ✓ | ✓ | ✓ | | | | |
| Quotation settings and prices | ✓ | | | | ✓ | ✓ | |
| Installer jobs, approval, stock, shipments | ✓ | ✓ | | | | | |
| Installer quotes and invoices | ✓ | ✓ | | | ✓ | | |
| Decide who pays a change | ✓ | | | | | ✓ | |
| Installer terms | ✓ | | | | ✓ | | |
| Devices, calibration, accuracy tests, visits | ✓ | ✓ | | ✓ | | | |
| Knowledge and firmware problems | ✓ | | | ✓ | | | |
| Cases and team tasks | ✓ | ✓ | | ✓ | | | |
| Open a case to the client, publish a comment | ✓ | ✓ | | | | | |
| Sort letters, link tickets, notice for a live change | ✓ | ✓ | | | | | |
| Tasks, AI proposals | ✓ | ✓ | ✓ | ✓ | | ✓ | |
| Project notes, hide a feed item from the client | ✓ | ✓ | ✓ | | | ✓ | |
| Invite people | ✓ | | | | | | ✓ |
| Roles, reset and end access | | | | | | | ✓ |

**Management** reads: Intake Register, costs, device check, reports. The full list is made from the code: `docs/ocs/permission-matrix.md`.
