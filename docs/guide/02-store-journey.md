# 2. The way of a store, from handover to acceptance

[Contents](user-guide.md) · Next: [Every day](03-every-day.md)

The example is **Old Mill**, `CLIENTA-PT-OPO-001`. All stores, people, numbers and amounts in this guide are invented.

| # | What happens | Who | Where | What OCS asks for |
|---|---|---|---|---|
| 1 | The store is created | Director, admin | **Projects → Add a store** | Client, name, country, city, standard |
| 2 | Sales hands over | Sales | Store → **Installation → Intake** | The Handover Card, every item |
| 3 | Delivery accepts or returns | Director | Store → **Installation → Intake** | A decision, with conditions or reasons |
| 4 | The market gives its data | PM | Store → **Installation → Market input** | The form, then *card complete* |
| 5 | Quotation, PO, DPIA | PM, finance | Store → **Commercial** | [Money](05-money.md) |
| 6 | The date is planned and agreed | PM, director | **Installation → Lifecycle** or **Installation schedule** | *Card complete* first |
| 7 | Installer and devices | PM | **Devices and network**, **Shipments** | [Devices](06-devices.md), [installers](07-market-and-installers.md) |
| 8 | Readiness, then go/no-go | PM, director | **Installation → Lifecycle** | Written proof, no open D−2 item |
| 9 | Installed | PM, director | **Installation → Lifecycle** or **Projects** | Date and proof |
| 10 | Calibrated and tested | Engineer, PM | **Devices and network** | Approved DPIA |
| 11 | Accepted | PM, director | **Installation → Lifecycle** | Signed form, certificate or e-mail |

## 2.1 Add a store

**Projects → Add a store.** Choose the **Client of the store**, or open **The client is new** first. If the client runs separate programmes, choose or name the **Programme**. Give the name, **Country code**, **City**, **City code** (three letters) and the **Store standard** → **Add store**. OCS makes the Project ID and opens the store.

![Add a store](img/new-store.jpg)

Then a director names the project manager: store → **Overview → Settings → Change: Project manager → Save project manager**, or for many stores at once [on Projects](03-every-day.md#32-projects). A store without a PM raises an action for the directors (R26).

## 2.2 Handover from Sales (SOP-DEL-01)

Sales opens **Installation → Intake → Fill in the card**: project name and type, the two package questions, and every item A1 to G1 as **Provided** (with a summary or folder link) or **N/A** (with a reason). Below: **Who is who** and **Open items at handover**, or tick **Nothing is open**. **Save draft** at any time.

![A draft: the card says what is still missing](img/store-intake-draft.jpg)

| Condition | What happens |
|---|---|
| An item is blank, or N/A has no reason | **Still missing before submission** names it, and **Submit for intake review** is refused |
| Verbal promises, concessions, relationships (group F) | Only in **Restricted notes** below the card. Read by the Sales owner, the store's PMs, a director and the sponsor. A note is not edited: write a new one and use **Archive note** |
| The card is submitted | Read-only for everybody |

The **Delivery Director** then decides: **Accepted**, **Accepted with conditions** or **Returned**.

![A submitted card waits for the director](img/store-intake-review.jpg)

| Condition | What happens |
|---|---|
| Conditions | **Add condition**: item, what is missing, deadline within 5 working days. After the deadline the Sales owner and the director get an action |
| A1, A4, A6, C2, D1 or F1 is missing | It can never be a condition: OCS refuses, the card must be returned (§8) |
| Work must start before acceptance | Only the **sponsor**: tick the missing items, a deadline within 5 working days, the DingTalk reference → **Authorise Conditional Start** (§9) |
| Sales disagrees with a return | Once: **Why the return is wrong** → **Dispute this return**. The sponsor decides within 2 working days. Meanwhile no Conditional Start |
| The market needs no handover | A director or the sponsor: **Switch the handover off for …**, with a reason. It holds for all stores of the client in that country. **Switch it off for the whole client, every country** holds for all its stores, also in countries added later. Card steps become optional (D-74) |

![Accepted with conditions](img/store-intake-conditions.jpg)

Every submission stands in the [Intake Register](08-reports.md#84-intake-register).

## 2.3 The market's data (SOP-DEL-04)

Open **Market input → Open a form**, pick the form and a **Due date**: **Site Information Card (CIP-S)** for a standard store, **(CIP-L)** for a large site, or the client's Market Input where it has one. One of them per store, not two. The form is in sections: each says how much is answered and what is missing, and one is open at a time. Fill it from what the market writes, let an AI assistant suggest answers from its mail, or load the filled Excel file. Details: [Market Input](07-market-and-installers.md#71-market-input).

When the data is there, **Record a step** → *Card complete*. The step shows how many required questions of the store's form are answered and which are missing; with all of them, **Use the form as proof**. It is a check for you, not a block. If a requested card is still incomplete after 10 days, the PM gets an action (R7). A card that came back and is not checked after 2 working days gives one too, with what is missing: send the gaps to Sales in one list (R54).

![Card complete shows what the form still misses](img/form-card-complete.jpg)

## 2.4 Plan the date

**Installation → Lifecycle → Plan the date**, or **Installation schedule → Plan a store**.

![Plan the date](img/form-date.jpg)

| Condition | What happens |
|---|---|
| *Card complete* is not recorded | No date can be set, and the form says why. Not asked where the handover is switched off |
| The market has agreed the date | Press **Date agreed with the market**; if it was earlier, fill **Agreed on (optional)** first. A new date clears the agreement |
| 20 working days before, date not agreed | Action for the PM (R8) |
| 20 working days before, readiness not confirmed | Action for the PM; a reminder only, the installer may be booked (R32) |
| 14 and 7 days before, readiness not confirmed | Action for the PM: check readiness with the client, with the checklist items still open (R53). A new date starts the checks again |
| The day is a public holiday there | A warning on the schedule; you may still plan |
| The store is on hold or closed | No date can be set |

## 2.5 Record a step

**Record a step** is on every tab of the store. Pick the **Step**, the **Date**, **Confirmed by** (e-mail, file or other record) and the **Evidence**: where to find it. OCS offers only the steps still ahead and chooses the next one; a step the store went on without says **Not needed**.

![Record a step](img/form-step.jpg)

| Step | What OCS asks for | Way around |
|---|---|---|
| Any | The steps before it | The form names what is missing; tick **Done as well** to record them with the same date and proof |
| **Readiness confirmed** | The client's written confirmation; the form shows the readiness checklist | When nothing is open: **Use the checklist as proof** |
| **Go/no-go** | No required readiness item open that is due 2 working days before the installation (R36) | A PM or director writes **Why go all the same**. Never an AI agent on its own |
| **Installed** | Date and proof | Recorded later with the missed steps, see 2.6 |
| **Accepted** | S: the signed Installation Acceptance Form. L: the Acceptance Certificate. Or the client's acceptance e-mail | None: without it OCS refuses |
| Gate **PO** | Passes by itself with a confirmed PO that covers the store (R48) | A director writes **Why close it without a PO** |
| Gate **DPIA / LPA** | Passes by itself with the approved record | None |
| Gate **Site readiness** | Is the same thing as the step *Readiness confirmed*: record that step, and the gate passes | None |

From two working days before the installation, a readiness item that is no longer in place takes the go/no-go back (R43): settle it and record the go/no-go again.

Three working days before the installation the PM gets an action to tell the store's security and facility manager who comes, where and when (R57). On **Installation**, **E-mail draft to the store** opens a letter with the day, the address and the confirmed crew; add the recipient, check it and send it yourself. **Write the crew down** there when the installer gave you the names by phone or mail: name, mobile phone, vehicle, and the passport number only if the store asks for it; OCS erases it 7 days after the visit. Close the action once they know; a new date asks again.

The working day before the installation, a store that is ready but has no go/no-go gives the PM an action for the same day (R55).

![The lifecycle of a store on its way](img/store-lifecycle.jpg)

**Wrong date or proof?** A PM or director presses **Correct** beside the recorded step, puts the right date and evidence and writes **Why it is corrected**. The step then says what it was, and the old record stays in the store's history. The day cannot be ahead, and a step cannot be taken back. An AI agent only proposes a correction.

![Correcting a recorded step](img/form-correct.jpg)

## 2.6 Installed, one store or many

One store: **Record a step → Installed**. Many stores whose cameras are already up: **Projects** → tick them → **Mark as installed** → the day and what shows it → **Record installed**. The steps missed before it, go/no-go included, are recorded with the same date and proof. Stores OCS did not take are named; open each to see why.

Linking cameras does not record the installation: they may be linked before they go up. When cameras are linked and the planned day has come (without a day: when the device list says they are installed), the store and **Projects** say **Installation to record** in place of the stage. On **Lifecycle**, **Record the installation** opens the step; give the day and what shows it.

![Mark several stores as installed](img/mark-installed.jpg)

After the installation OCS watches: no confirmed PO (R14), no approved DPIA (R24), not calibrated after 7 days (R3), a sensor offline for more than 24 hours (R15).

## 2.7 Accepted

![An installed store waits for acceptance](img/store-installed.jpg)

**Handover document for the client** (the link under **What is left**) puts the documents the client gets into one page: the summary with the dates and the warranty, the Equipment Handover List (serial number, MAC address, place), the accuracy results and the open items you type in. Above it OCS says what is still missing. **Print or save as PDF**, check it and send it yourself. Broken and lost devices, addresses of the network and internal notes are never in it.

Open **Installation Acceptance Form** (S) or **Acceptance Certificate** (L) under **Market input → Open a form**. When every item is settled, the *Accepted* step offers **Use the checklist as proof**. Five working days after acceptance without a client invoice the PM gets an action (R5).

## 2.8 On hold, closed, moved to someone else

Store → **Overview → Settings**. Each line says what is true now; **Change** opens that one line:

![Settings of a store](img/store-settings.jpg)

- **Archive a client** (director only, a person): **Projects → Clients → Archive a client**, with a reason. For a client that is over or was only a test. None of its stores may be open. The client and its stores leave every list, count and alert; nothing is deleted, and **Restore the client** in the same place brings them back.
- **Store status** (PM, director): **On hold** or **Closed** needs a reason. The store leaves counts, alerts and the schedule, and stays under **Projects → On hold, closed**. Set it to **Open** and it comes back with its date. Tasks people gave each other stay.
- **Engineer** (director): who looks after the calibration, the devices and the data of the store. For many stores at once: tick them on **Projects**, choose the person, **As engineer**.
- **Added project managers** (director): they see the store as their own, get the same reminders and read the restricted notes. The main PM answers for the store.
- **Store standard**, **Mall on the device platform** and **Offline alerts**. Once a day OCS looks for the malls of stores not linked yet. It links one itself, with alerts off, only when the name is the same and the brand is this client's. A likely one becomes a task for the PM: check it and link it here. The first mall of a client is linked by hand; from then on its brand is known.
