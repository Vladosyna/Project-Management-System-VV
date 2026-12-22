# OCS user guide

How to use OCS today: what is there, where to click, who may do what. Button and menu names are exactly as on screen (English UI; switch to 中文 with the language button top right).

> Kept current with every new feature — see "Keeping this guide current" at the end. Last updated: 21 Dec 2026.

---

## 1. Getting in

**First time (invitation only).** There is no self sign-up. An admin or director invites you; you get a link, by e-mail or from them.
1. Open the link → enter **Your name** and a **Password** (at least 12 characters) → **Create account**.
2. **Set up two-factor authentication**: enter your password → **Continue** → scan the QR code with an authenticator app (Google/Microsoft Authenticator, 1Password…) → type the 6-digit **Code from your authenticator app** → **Confirm**.

**Every day.** **Sign in** with email + password, then the 6-digit code. Or **Sign in with a passkey** (fingerprint / face / device PIN) once you have added one.

Your name and role are shown bottom left. **中文** (top right) switches the language.

**Search** (top bar): type part of a Project ID, store name, city, client, case number or title, device SN or MAC, PO or invoice reference, AWB or a person's name; results appear under the box — click one or press Enter for the first. It finds only what your role may see.

## 2. The left menu

Since 21 Dec the menu has one item per area (Vlad: less clutter, no copies): **Today**, **Projects**, **Installation schedule**, **Decisions** (was *Proposals*), **Cases**, **Commercial**, **Reports**, **Admin**. Under your name at the bottom: **AI agents**, **Add a passkey**, **Sign out**.
- **Projects** = the client summary on top (was *Portfolio*) and the tracker below (was *Projects* and *Sites*); a Project ID opens the project.
- **Commercial** has tabs: **Overview** · **Client quotations** · **DPIA / LPA by country** · **Installation costs** · **Shipments**.
- **Reports** has tabs: **Weekly report** · **Client overview** · **Company feed** · **Intake Register**.
- **Admin** has tabs: **Users & roles** · **Gate templates** · **Market Input template** · **Quotation settings** · **DingTalk** · **AI connections**.
- Old addresses (/portfolio, /sites, /quotation-settings) open the new place. The rows below describe each screen under its old name.

| Menu | What it is |
|---|---|
| **Today** | Three tabs. **Mine**: four figures on top (**Overdue** and **Due this week** filter the list, **Proposals to decide** and **Installing in 14 days** open their screens), then your work in one list, the first line is the first thing to do: late actions and alerts, stores you manage with readiness at risk, your cases, then the rest by date. **Done** closes an action on the spot; a store or a case opens by its link. On the right: **Next installations** and **Waiting on others** (who outside OCS owes us something). **Team**: every open action. **Blockers**: everything that blocks projects |
| **Portfolio** | All clients and their projects (Project IDs) you may see |
| **Projects** | Programme tracker: every project by country with stage, planned installation (working days to go, readiness warning) and gates (how many passed, which is current); views with a count: **Installing in 14 days**, **Readiness at risk**, **No date**, **No PM**, **No next step**, **No client PO**, **On hold, closed** (these stores are in no other view or count); client PO and DPIA for roles that see commercial data. Filter by **Client**, **Country** (a list of the countries of that client's projects) and **PM**. The view and filters are in the address: copy it to send a colleague the same list, and Back returns to it; click a Project ID to open its Lifecycle. **Export CSV** downloads what is shown (the full tracker files follow Client and Country only), one column per gate (opens in Excel, 中文 included) |
| **Weekly report** | The Friday report per client: pick the **Client** and the **Week** (Monday to Sunday; this week and the 7 before). **Projects**: the client's projects that changed that week — each step recorded (done on / recorded on) and each installation date set or moved. **Commercial** (roles that see commercial data): client POs, invoices, DPIA and price-list records added, confirmed or archived that week; an AI assistant's entry shows as *Added (AI proposal, not confirmed)*. Weeks are counted in UTC: late on Sunday in Asia, the list may already show the next week. **Print / save as PDF** prints the report without the menu and pickers. Cases join once they are in OCS |
| **Sites** | List of projects/sites → click a Project ID to open it (section 3) |
| **Installation schedule** | Four weeks, one line per market: solid blue is **Confirmed**, dashed is **Tentative**, yellow means readiness is not confirmed, red is **Blocked / delayed**. A bar starts on the installation day; its width is not the length of the work. **Earlier** / **Today** / **Later** move the weeks; **List view** shows the same stores as a list with search and dates. A PM or director clicks a bar, a store under **Ready to plan** (card complete, no date) or **Plan a store**; the form opens beside the board. Use **Tentative** for candidates, **Unscheduled** when no date is known. **Blocked / delayed** keeps the original date for reference. **Confirmed** requires a confirmation reference and the **Card complete** step in Lifecycle |
| **Intake Register** | Every Handover Card submission (section 5) — director, sponsor, management |
| **Today → Team** | Every open action with owner and due date (was *Actions & alerts*; the old address still works) |
| **AI agents** | AI assistants you connected to OCS (section 7) |
| **Admin** | Gate templates; **Market Input template**: a director or the sponsor clicks **Load template v1** once (a second click says it is already loaded); a client’s adapted template gets its own name, e.g. *Vionvision Market Input — Client A — RO — Island*; real client and store names are entered in OCS, never in code; AI connections (section 6) |
| **Commercial** | Commercial status of all projects; click a Project ID for details (section 3, Commercial) |
| **Quotation settings** | Directors and the sponsor (finance may correct an error, D-51): pick the **Client**; **Settings per country** lists the active settings (currency, hourly rate, tax, number prefix). **Save settings for a country**: **Country**, **Currency**, **Hourly rate (net)**, **Tax** (reverse charge, or DDP with local VAT and its **VAT %**), seller, buyer and bank details, **Terms (one per line)**, **Number prefix** → **Save settings** (replaces the country's active settings; the old ones are kept). **Model prices**: **Model**, **Unit price (net)**, **Price currency** → **Save price** (a new price for the same model and currency replaces the old one, which is kept). These feed the client quotation draft (D-40) |
| **Cases** | **Open a case** opens the form: **Client**, **Store (optional)**, **Type**, **Priority**, **Accountable owner**, **Internal title**, **Device serial numbers (one per line)**, **Source** → **Open case** (starts New and internal). Below, every case, open ones first: **Case** number, **Client**, **Title**, **Priority**, **Status**, **Visible to**. Click a case number to open it above the list (the address changes, so the link can be sent to a colleague); **Move to** → **Save status** takes it along its states, *Waiting* asks on whom; a resolved case moves to *Closed* with **Root cause**, **Category** and **How it was fixed**. The case shows priority, status and ETA (latest ETA of its open blocking work items); the **Thread** with every comment, its team and whether it is **internal** or **shown to the client**. **Write as team** + **Comment** → **Add comment** (always internal first). **Client-facing title** → **Open to the client**; then **Publish to the client** shows a comment to the client under its team name, never a person's name. OCS sends nothing to the client (D-53) |
| **Platform tickets** (tab next to Cases) | Tickets of the platform's ticket centre, read every 5 minutes; the page says when it was last read and warns when that is old. Views: **Not linked**, **My stores**, **All open**. Open a ticket → choose **Client**, **Country** and a **Store** (or the whole country) → **Link ticket** (director, PM). OCS then links later tickets with the same store code or device by itself, marked as automatic; **Remove link** archives a wrong one. A linked ticket is in the store's **Open items** and feed, and new ones on your stores are counted in **Today**. Nothing is sent to the platform or the client (D-65). |
| **Shipments** | Every shipment, open ones first: **Carrier / AWB**, **Status** (and the customs issue), **ETA** or delivered day, **Stores** and number of devices, **Declared value**, **Consignee**. **Confirm** a proposed shipment (an AI agent's shows **AI proposal — confirm**; a person only, the declared value must be set); **Arrived today** records the arrival. **New shipment**: **Store**, **Carrier**, **AWB**, **Consignee**, **ETA**, **Declared value** and **Currency**, **Device serial numbers (one per line)** → **Save shipment**. Carrier tracking updates status and ETA on its own (E14) |
| **Company feed** | The latest updates of all projects of one company, newest first (D-57): pick the **Company** and, if you like, a **Country** (two letters). Every item names its Project ID; click it to open the project. The same items as each project's **Timeline**: actions, alerts, comments, visits, steps, notes, cases, shipments, devices, invoices |
| **Today → Blockers** | Everything that blocks projects, worst first: open **Alerts**, **Readiness at risk**, **No installation date**, open P0/P1 **Cases** — each with its owner and date; counts per kind at the top. Filter by **Client** and **Country**. A Project ID opens the project (alerts on its Actions tab, the rest on Lifecycle). For the Monday pack and the weekly call |
| **Decisions** | Everything that waits for a person (was *Proposals*). **AI proposals**: grouped by the message or file they were read from; the open one is on the right with **Accept**, **Edit** and **Reject** (a reason is needed; three common ones are buttons). Tick several, or a whole source, for **Accept all** or **Reject as already in OCS**. After a decision **Undo** is there for 6 seconds: only then is it sent. Keys: J and K move, A accepts, E edits, R rejects, Z undoes. **Records to confirm**: everything else not yet confirmed — commercial records (PO, invoice, DPIA, price), country DPIA / LPA, installer quotes and invoices, market installer documents, files, shipments, stores proposed by a market and suggested Market Input answers — one line each. **Confirm** confirms it here; if something is missing it says so, open its page by the link. Suggested Market Input answers show each field with the current and the suggested value: **Accept**, **Edit** or **Reject**. **Decided this week**: AI proposals decided and records confirmed in the last seven days, by whom, when and why. You see only the kinds your role may confirm. Nothing is recorded until a person accepts it (D-58, D-69) |
| **Cases** | One line per problem: **Open**, **No ETA**, **Waiting on client**, **Closed**; filter by **Client** and **Team**. Click a case: its panel opens beside the list with the owner, the internal ETA, the date the client sees, **Move to** → **Save status**, and the thread. A yellow comment with an eye is seen by the client, a grey one with a lock is internal. Below, choose **Internal only** or, when the case is open to the client, *CLIENT will see it*; a text with a partner's name cannot go to the client. **Open to the client** needs a client-facing title. **Open a case** opens the form in the same place |
| **Client overview** (from **Weekly report**) | The Friday report as the client's project overview (D-54): pick the **Client** and, if you like, a **Country**. Shows installations in the next 60 days, the next gate of each store, stores that need attention (no date, readiness at risk) and open tickets shown to the client (client title, committed date). Only client-facing content. **Print / save as PDF** and send it yourself; OCS sends nothing |
| Client portal, Partner app, Knowledge | Not built yet — they show "This screen arrives with its epic" |

## 3. A project (site) page

Open **Sites** → click the Project ID (e.g. `CLIENTA-ES-MAD-001`). Tabs across the top:

### Header and Overview
**AI proposals to decide (n)** at the top when an AI agent proposed records for this store (a device, a firmware problem, the installation plan, an installer job, an action, a case or a case comment). Each shows what it would create, which agent proposed it and from which source. **Accept** creates the record as you, with your permissions; **Edit** changes the values → **Save and accept**; **Reject** opens **Reason to reject**: type it and click **Reject** again (a rejection without a reason is refused). A decided proposal leaves the list and is kept on record (D-58): **Decisions → Decided this week**.

**Project notes** (D-57) above the tiles: the current information at hand. **New note** → tick **Shown to the client** if the client may see it → **Save note**. **Edit** changes a note; every save is kept (**History**). **Archive** takes it off the block; its history stays. Each save also shows in the **Timeline**.

The header is the same on every section: stage, installation date and whether the market agreed it, project manager, next gate, and the **Next step** (a task with an owner and a date, red when late: the one a director or PM chose with **Make next step** under Open items, else the earliest task a person set; automatic alerts are never the next step). **Record a step** opens Lifecycle. Below: **What blocks the date** (late actions, no date, readiness, a date not agreed, urgent cases), **Gates**, the project notes (**Add a note**), and short facts on devices and open items; each links to its section.

### Intake — the Handover Card (SOP-DEL-01)

A market that does not need the handover: a director or the sponsor opens **Intake** on any store there, presses **Switch the handover off for …** and gives the reason. It applies to all stores of that client in the country; the card disappears and no intake alerts are raised. The Site Information Card steps on the **Lifecycle** tab become optional: record readiness, go/no-go and installation, and set the installation date, without them (D-74). The same button switches it on again.
- **Sales**: fill **Project name**, **Project type**, the two package questions, and every checklist item A1…G1: **Provided** (with a summary or folder link) or **N/A** (a reason is required). Group F items (verbal commitments, concessions, relationships) are only marked as recorded in the restricted notes — their text never goes on the card.
- The screen shows **Still missing before submission: …** until nothing is missing. **Save draft** any time; **Submit for intake review** when complete. A submitted card is read-only.
- **Sponsor** (before acceptance): **Conditional Start** — tick the missing items, set a deadline (within 5 working days), give the DingTalk reference → **Authorise Conditional Start**.
- **Delivery Director** (submitted card): **Decision** (Accepted / Accepted with conditions / Returned), folder standard, gaps or reasons; for conditions **Add condition** (item, what is missing, deadline within 5 working days) → **Record decision**. Items A1, A4, A6, C2, D1, F1 can never be conditions — OCS refuses and says why. Expired conditions create an action for the Sales owner and the director automatically.
- **Dispute of a return** (SOP-DEL-01 §9): when the card is **Returned**, Sales can disagree once: **Why the return is wrong** → **Dispute this return**. The sponsor decides within 2 working days (the date is shown): optional **Note on the decision** → **Uphold the return** or **Overturn the return**. While the dispute is open, a Conditional Start is refused. After an overturn the card is accepted at once (a newer draft is archived).

### Market input (D-37)
Under **More** → **Market input**: the store's Market Input forms (staff only). Each open form shows its name and version, status and due date; click it to see it. **Open a form**: pick a form that applies to this store, an optional **Due date** → **Open form**. A form shows **x of y required · TBC n**, then its fields with the current answer: the missing required ones first (marked **Missing**), TBC answers marked **TBC**. **Edit** an answer in place: a text, e-mail, number or date field saves when you leave it; a choice (yes / no / TBC, attachment status, done) saves when you pick it; a date window has **from** and **to**. For a file **To be provided** fill in **Will be sent by**: the day it is promised for. **Saved.** confirms it; the previous answer is kept as history. Your role decides whether you may write. A field that only applies after an earlier answer is shown once that answer is given. Answers accepted from an AI assistant say so.

**Checklist items** (Part C) take one of: **In place** with the evidence (who confirmed it and where), **Will be done later** with a date, blocking or not, **Not applicable** with the reason, or **Not yet**; then **Save item**. "Later, does not block" means that you, the PM, agree to it. When the market says so through its own link, the item shows **Blocks until a Vionvision PM agrees**; press **Agree: does not block** to accept it. An item in place without evidence stays open. A director or the sponsor can press **Set up item** to switch an item off or make it required or optional, for this store for all the client's stores in the country or for the whole client, with a reason. You can also ask an AI agent to do it, or to add an item ("add 'Lift booked' for this client in France"): it leaves a proposal, and a director or the sponsor accepts it on the Proposals page. Items that are off are listed under the form and can be switched on again.

**Link for the market** (top of the tab): one link per client and country, through which the market fills the forms of all its stores. It is **not available yet**: it opens after a security review. Then a PM or director sets the **Last day** and presses **Issue the link**, copies it (OCS shows it once) and sends it to the market; OCS never sends it. Each person of the market signs in with their work e-mail and a one-time code, so every answer carries their name. Under a file asked for or a checklist item they add photos and files from the phone or computer (JPG, PNG, HEIC, PDF, DWG, DOCX, XLSX, ZIP, up to 25 MB each); each file is checked for viruses first. You see them under the same question, marked **From the market, to confirm**: click the name to open the file, then **Confirm**. A photo counts as evidence of a checklist item only once confirmed, and the market can take a file back until then. A confirmed file can go to DingTalk from the **Files** tab. **Revoke the link** closes it at once, with a reason.

**A store the market proposes.** When a store is missing from its list, the market presses **Add a store** on its page and gives the name and city (address, opening date and a note if known). Nothing is created yet: it stands under **Decisions** → **Records to confirm** as *Store proposed by the market*. A PM or director presses **Check the store**, corrects the name or city if needed, adds the **City code** (three letters) and the **Folder standard**, and presses **Create the store**: the store gets its Project ID and the market sees it in its list. Then open its form on **Market input**. **Refuse** needs a reason, and the market reads it: nothing internal and no partner name there. OCS sends no message.

**Submission and review.** The market presses **Submit the form** on its page once every required question is answered; an item that will be done later does not hold it. The form then stands under **Decisions** → **Records to confirm** until a PM or director opens it on the store: **Accept the form**, or **Return to the market** with what to fix for each question. OCS sends no message: the market sees it on its page, so tell them. An answer can still be changed after submission: the market may give a reason, you must (**Reason for a change**). Each submission and change is a revision (R1, R2…) under **Submissions and changes**, with the old and the new value, who, when and why. **Excel file** next to each one is that submission as it was: only the questions the market answers, for the client's record; you send it yourself, OCS never does; the form then shows **Changed — review needed**. **Comment to the market** under a question is read by the client: write nothing internal and no partner name there. When a change touches a decision already taken (installation date, readiness, what the installer was told, network), the form lists it under **Changed since it was accepted** and the PM gets a task within the hour; the task goes when the form is accepted. From two working days before the installation, a readiness item that is no longer in place takes the **go/no-go** back: settle it and record the go/no-go again (R43).

**Reminders.** OCS gives the PM a task when the market has not started a form 3 working days after it got the link (R34), when required answers are missing 20 working days before the installation (R35), when something promised for a day has not come (R38), and when a returned form is not submitted again within 2 working days (R39). The task goes by itself once the market has done it. OCS sends the market nothing: remind it yourself.

**AI suggestions to decide (n)** appears above the fields when an AI assistant has suggested answers from a mail, chat or file. Each shows the field, the suggested value, **Now:** the current answer, which assistant suggested it, from which message, and when. **Accept** makes it the current answer (the old one is kept as history). **Reject** opens a **Reason to reject** field: type the reason and click **Reject** again, or **Cancel**. A rejection without a reason is refused. A decided suggestion leaves the list and is kept on record. Only a person can decide; directors and PMs may.

### Lifecycle (SOP-DEL-04)
The base steps (card received → card complete → readiness confirmed → go/no-go → installed → accepted) and the project's gates with dates and evidence. **Record a step**: pick the **Step**, **Date**, **Confirmed by** (e-mail, file or other record) and **Evidence** (where to find it) → **Record step**. Steps go in order: if you pick a later one, the form names the steps not recorded yet, and you can tick **Done as well** to record them with the same date and evidence. **Readiness confirmed** and **Accepted** need the client's written confirmation: choose what it is and say where it is, e.g. *E-mail*, "from the market, 3 Dec". For **Accepted** this is the signed Installation Acceptance Form (standard S), the Acceptance Certificate (standard L) or the client's acceptance e-mail. Without it OCS refuses the step. For these two steps the form also shows the store's checklist: how many items are settled and which are open. Readiness uses Part C of the Market Input form; acceptance uses the **Installation Acceptance Form** (S) or **Acceptance Certificate** (L), opened under **Market input** → **Open a form**. When nothing is open, **Use the checklist as proof** fills in the evidence. **Planned installation** → **Set installation date** (only after "card complete"; until then the button is off and the form says why). A readiness warning appears when the installation is near and readiness is not confirmed. Once the planned date is agreed with the market, click **Date agreed with the market**; if the market agreed it earlier (e.g. by e-mail last week), first fill **Agreed on (optional)**, never a future date. The line then shows *agreed with the market on* that day. A new planned date clears it. From 20 working days before the installation, a date that is not agreed raises an action for the PM (R8).

### Devices
Every device with serial, model, platform status, offline since, channels/gates, firmware. **Register device** by **Serial** and **Model**; tick devices → set **Firmware** / algorithm → **Save versions**. Known firmware problems are shown on the affected devices (R&D records them with **Record problem**).

### Network
Devices grouped by switch and port, with offline counts per switch. Shown when switches are recorded.

### Actions
Open actions of this project with owner, due date and an overdue mark. **New task**: **Task**, **For whom** (any staff member), **Due date** → **Create task** — the person sees it under **Today → Mine**. **Done** closes a task: its owner, a director or a PM may do it.

### Timeline
Everything that happened, newest first, each with its source: actions and alerts, comments, visits, lifecycle steps, files, commercial records, installer jobs and invoices, cases opened and closed, shipments and deliveries, device movements and devices that came online on the platform (staff only; a client sees only what is marked for the client). An item the client can see shows **Shown to the client**; **Hide from the client** takes it out of the client's view (**Show to the client** brings it back; D-57). **Comment** → **Add comment** (tick people to @mention them). **Make it an action** on a comment → owner, **Due date** → **Create action**. **Record a visit** → attendees, summary, decisions, coverage, action items → **Save visit record** (a shortfall needs a reason).

### Commercial (D-34 N2)
Client quotation, client PO, DPIA, client invoice and price-list price of the project (staff only). **Add a record**: pick the **Record**, its **Status**, **Number** (quotation, PO and invoice), **Date**; for an amount give **Amount** in the original currency, **Currency (ISO code)** and, for any currency except EUR, **Rate: EUR per 1 unit** → **Save record**. OCS keeps both the original amount and the EUR value with the rate and date. What you enter is confirmed by you at once; what an AI assistant enters shows **Proposed by AI — confirm** until a person clicks **Confirm** (an assistant can never confirm). **Archive** removes a wrong record from the list; it is kept in the history. **Client quotation** is a quotation we issued to the client; its number and amount are required, and OCS compares it with the client PO. For a revised quotation, **Archive** the old one first, or both count. A quotation, PO or invoice also says its **Part of the work** (all, hardware or installation; D-45). **A batch** (D-44): when one quotation, PO or invoice covers several stores, enter it on one store, then under **This quotation, PO or invoice covers another store** pick the **Quotation, PO or invoice** and the **Store (same client and country)** → **Add store**. **Stores covered** lists them (Project ID · name); to take one off, type **Why** (e.g. on hold, installation failed) → **Take off** (kept in the history with the reason). On each store it covers, the record shows *Covers this store; entered on* that store's Project ID.

**Proposal** (D-43), below the records: the store's planned devices and the proposal reference, e.g. *Version 2 · PRO-1 · saved 2026-11-29 · 8 sensors (CBox not counted)*. **Record the proposal** (or **Revise the proposal**, which starts from the active version): **Proposal reference**, then per line a **Model** and its **Count**; **Add a device line** for more → **Save proposal**. Each save is the next version; **Earlier versions** stay listed. The client quotation draft uses the active version.

The left-menu **Commercial** page shows every project at once: client quotations (count and EUR; a quotation, PO or invoice for several stores shows on each store by its share: by our own amounts per store, or equally when we have none; a PO's store without our quotation is marked), client POs (count and EUR), invoiced, paid, DPIA, price-list price and AI proposals waiting. Click a **Project ID** to open that project's Commercial tab. **DPIA / LPA by country →** opens the per-country page: Pick the **Client**. **This client agrees DPIA and LPA**: *per store* (on each store's Commercial tab) or *per country* (one record covers every store of the client there); pick the new one → **Change** → **Confirm** (only a director may). **Country records** lists the active DPIA and LPA per country; an AI assistant's entry shows **AI proposal — confirm** until a person confirms it. **Record a country DPIA or LPA**: **Country**, **Record**, **Status**, **Reference**, **Date** → **Save record** (replaces that country's active record; the old one is kept) (D-45).

### Installers (D-34 N1)
Installer jobs of the project (staff only), each with its quotes **cheapest first in EUR** — the quote comparison. A quote an AI assistant entered shows **Confirm**; a person confirms it. **CEO approval of the chosen quote**: pick the **Chosen quote** (confirmed quotes only), give the **Approval reference** (DingTalk OA or message) and **Approved on** → **Record approval**. OCS needs two comparable quotes from different installers on the same SOW; with only one, give the **Reason** (supplier rule P-12). Then **Next status**: **Scheduled** (with the installation date), and after the visit **Done**, **Attended — site not ready** (say what was not ready) or **Cancelled** → **Save status**. **New installer job**: **Scope**, **Sensors**, **SOW version** → **Create job**. **Add a quote** on a job: **Installer**, one row per line (**Line type** per unit / per hour / travel / extra, **Description**, **Quantity**, **Unit price**; **Add line** for more), **Currency** and, unless EUR, the **Rate**, **Quote date** → **Save quote** — OCS adds up the lines exactly and shows the EUR value. An AI assistant can enter the same quote from an installer's mail or PDF; it then waits for your **Confirm**. **Per sensor vs average** shows each confirmed quote against the other confirmed quotes in the same country and scope, e.g. *Labour +18 % · total +12 %* (or *Fewer than 3 to compare*). While a job is being quoted, a confirmed quote that is, per sensor, more than 20 % above the average of the other confirmed quotes in the same country and scope (labour, or the whole quote; at least 3 to compare) raises an action for the PM — R29; it goes away once the quote is archived or no longer above, or the approval is recorded.

**Invoices** (E12 AC7), on a job once its quote is approved: each installer invoice with its number, date, installer, amount (and EUR) and status. **Record an invoice**: **Installer**, **Invoice number**, **Invoice date**, **Amount**, **Currency** and, unless EUR, the **Rate** → **Record invoice**. An invoice an AI assistant entered shows **Proposed by AI — confirm** until a person clicks **Confirm**. **Check against the approved quote**: OCS passes it when it is from the installer whose quote the CEO approved, the visit is **Done**, and it is at most 10 % above that quote in EUR; otherwise it says why (e.g. *invoiced 400.00 EUR against the approved 320.00 EUR (+25.00 %; at most +10 %)*). To refuse it, write a **Dispute note** → **Dispute**. A checked invoice gets its **Payment request (DingTalk OA)** reference → **Record payment request**.

### On a phone or in a narrow window
The page comes first; **Menu** at the top opens the menu. A wide table scrolls inside its own card.

### When something cannot be loaded
A page that could not load everything says so in red and offers **Try again**. An empty list without that message really is empty.

### Client quotations (E15, D-40) — from **Commercial** → **Client quotations**
**New quotation**: **Client**, **Country**, **Title on the quotation**, **Issue date**, **Installation** (full or partial), tick the **Stores** → **Create draft**. Devices come from each store's installation plan, prices and hours from **Admin → Quotation settings**; hours other than the time standard need a reason. If OCS refuses, the message names the store or the price that is missing. The draft opens as a document: **Print or save as PDF** (in the print window choose *Save as PDF*). OCS never sends it. After you send it yourself: **Record as sent** → **Yes, I sent it**; from then on it counts in the PO comparison. A quotation made outside OCS is recorded on the store's **Commercial** tab instead (D-68).

### Installation costs (D-66) — from **Commercial** → **Installation costs**
One market at a time: choose **Client** and **Market**. **Record a quote or invoice** takes the installer, the number and date on the document, the currency (and the rate to EUR if not EUR), the stores it covers and its lines. Each line is for one store, or **Common (split equally)** for travel or a wasted visit shared by the stores. A deduction is entered as a positive amount. An invoice names the quote it settles and, per store, the visit: **Done**, **Skipped** or **Partial**. **Per store (EUR)** shows quoted, invoiced and the difference; **above quote (R42)** marks a store invoiced above its quote. A quote or invoice an AI proposed shows **Confirm**. Director, PM and finance record; sponsor and management also see it. These are our costs, never shown to the client.

### Files (D-46)
Files of the project (staff only). **Attach file**: pick **Belongs to** (PO / invoice / DPIA, proposal, quotation, drawing, other), the **Folder (SOP-DEL-02)** and the file → **Attach file** (PDF, Office, image, DWG or zip, up to 100 MB). A file you attach is confirmed at once; a file from an AI assistant, the market link or a mail shows **Confirm** first. Click the name of a file to open the copy kept in OCS: a photo opens in the browser, anything else is downloaded. **Put in folder** uploads a confirmed file into the project's DingTalk folder by SOP-DEL-02 (client → country → city for L → project; the slot prefix for S); missing folders are created, existing ones reused. Then **Open in DingTalk** opens it there (your DingTalk access applies). If the upload fails five times, the PM gets an action.

### Settings
**Store status** (director, PM): **On hold** or **Closed** needs a **Reason** → **Save store status**. The store then leaves the counts, alerts and installation schedule and cannot get an installation date; its header shows the reason, and it stays in **Projects → On hold, closed**. Nothing is deleted: set it to **Open** and it comes back with its date. Tasks people gave each other stay in Today; automatic alerts rest until it is open again (D-69). **Mall on the device platform** and **Offline alerts** (only with a linked mall) → **Save**.

## 4. Today → Team: actions and alerts
All open actions, ours and those we wait for, with owner, due date and source (comment, visit, alert). Yours are on **Mine**; **Done** on a line closes it (owner, director or PM). Alerts (device offline > 24 h, device lists not matching the platform, expired intake conditions; installation within the readiness window (template days, e.g. D−2) without readiness confirmed — R9, to the PM; readiness still not confirmed 20 working days before the planned installation — R32, to the PM (a reminder only: the installer can still be booked); an installed project without a confirmed client PO or approved DPIA (a batch PO or invoice counts for every store it covers); an accepted project without a confirmed client invoice after 5 working days — R5, to the PM; an approved installer quote above the client price — R27, to the PM; a confirmed installer invoice on a project without a client PO — R25, to the PM (get the PO before paying); an open installer job counting other sensors than the store's current design (CBox not counted) — R12, to the PM; a project in more than one open client PO for the same part of the work (a hardware PO and an installation PO side by side are fine) — R13, to the PM; a client PO for a store whose country has no approved LPA, for clients that agree DPIA and LPA once per country — R40, to the PM; a project without a PM — sent to the directors) arrive here as actions automatically, and go away by themselves once the gap is closed.

## 5. Intake Register
One row per submitted card version: Project ID, submitted, decision, decided, returns, working days to acceptance. **Month of submission** filters; **Export CSV** downloads what is shown — for the monthly review with the Sales Lead.

## 6. Admin
- **Gate templates** (director, sponsor): which gates projects pass. Pick the scope — all projects, a client, or a client in one country — add, name, reorder (↑ ↓) and remove gates → **Save template**. **Edit** / **Archive** existing ones. The most specific template applies; steps already recorded never change.
- **Users & roles**: **Invite a person** (admin, director; only an admin gives the Admin or Sponsor role) → email, roles → **Create invitation link** → OCS emails the link to the person if e-mail is set up, and says so; otherwise copy it and send it yourself. It works for 7 days and is shown once. Below: each person's roles and access reset (admin).
- **Project manager of a store** (director): **Projects** → the store → **More: Settings** → **Project manager** → choose → **Save project manager**. Only active staff who are not flagged as leaving; everyone else sees the name.
- **One project manager for many stores** (director): **Projects** → filter by **Client** / **Country** → **Assign a project manager** → choose the person → **Assign to N projects**. It covers every project shown. Projects that already have a project manager stay as they are, unless you tick **Replace the current project manager too**. The table shows each project's manager.
- **AI connections** (admin, once per installation): **Create the token-check client** → copy the two values shown once into the secret store, restart the API. Then OCS checks every AI agent token strictly and the audit names the agent.

## 7. Using AI with OCS (ChatGPT, Claude, Copilot…)
An AI assistant can read and change OCS **as you** — with exactly your permissions, every change recorded under your name ("via AI").
- **Connect**: in the assistant, add OCS as a connector / MCP server with the address `https://<your OCS address>/mcp` (platforms without MCP: import `https://<your OCS address>/api/v1/openapi.json`). The assistant opens the OCS sign-in → sign in as usual (with your code) → **Allow**.
- **See and disconnect**: menu **AI agents** → **Disconnect** next to an assistant. It stops working at once.
- **Rules the assistant gets**: say only what OCS returned, never invent IDs, dates or names, ask you before changing a status, date or owner, never send anything to a client, never delete. If OCS refuses (permission or an SOP rule), the assistant tells you why.

## 8. Who may do what (short)
| Role | Typically |
|---|---|
| Sales | Fill and submit Handover Cards; dispute a return; record lifecycle steps; comment |
| PM | Register devices and versions, record steps, set installation dates, comments, visits, turn comments into actions, device settings |
| Director | Intake decisions, gate templates, everything a PM does, invite people |
| Sponsor | Conditional Start, decide intake disputes, gate templates, Intake Register |
| R&D | Register devices and versions, record firmware problems, visits, comments |
| Admin | Invite people, AI connections — no project work |

The full list is generated from the code: `docs/ocs/permission-matrix.md`.

---

## 9. Coming — planned features

Each section below is a placeholder for a feature on the roadmap (`docs/ocs/05-roadmap.md`). **Planned — not available yet** means exactly that: it is not in OCS today. When a feature ships, its placeholder is replaced by real instructions (screen, buttons, who may use it) in the same PR, and it moves up into the sections above. Targets are the roadmap's, not promises.

### 9.1 Project hierarchy and partner labels — Planned — not available yet
Client → programme → country → city → project hierarchy (SOP-DEL-02), Project IDs `CLIENT-CC-CITY-NNN`, folder standard L/S per site and changing it; partners with their client-facing label (Partner A/B/C). *Target: pilot / January.*

### 9.3 Handover Card — full Annex B sections — Planned — not available yet
Stakeholders, commercial details, communication rules, open items and the change log as form sections, in addition to today's checklist. *Target: pilot.*

### 9.4 Device import — Planned — not available yet
Import devices from Excel/CSV with a dry-run preview of what would change, safe to run twice; source records per device (packing list, as-built, platform) for reconciliation. *Target: January.*

### 9.6 Mail intake — Planned — not available yet
The case mailbox is read automatically; emails attach to their case or wait in an inbox for a person to confirm (attach / new case / action / not a case). Client replies are prepared as **drafts in your own mailbox** — OCS never sends. *Target: January.*

### 9.7 More alerts — Planned — not available yet
More automatic checks (domain rules R5–R23) arriving as actions with owner, level and due date, run hourly. *Target: pilot → January.*

### 9.8 DingTalk notices and cards — Planned — not available yet
Work notices to the person assigned (new work item, ETA due, alert) with a link to OCS; later interactive cards (accept / ask / reassign / set ETA) for R&D. Staff only, never clients. *Target: pilot (notices), January (cards).*

### 9.9 Imports of existing trackers — Planned — not available yet
Existing project trackers, the quote register and device lists brought in as actions/cases with their source, after a preview and the PM's confirmation; credentials found in sources are dropped. *Target: pilot.*

### 9.10 Reports — Planned — not available yet
The Monday pack per project exported from OCS data; the Intake Register monthly report. (The Friday weekly report per client is available: menu **Weekly report**.) *Target: pilot.*

### 9.11 AI assistant inside OCS — Planned — not available yet
A central AI agent that reads the case mailbox and DingTalk messages and **proposes** (matches, summaries, ETAs found in text) for a person to accept, edit or reject. *Target: January.*

### 9.12 Knowledge and capability matrix (menu **Knowledge**) — Planned — not available yet
What each device/algorithm can do, maintained by hand; links to documents in DingTalk Drive. *Target: January.*

### 9.13 Platform & algorithms — removed (Vlad, 30 Nov)
Improvements asked of the algorithm and platform teams are **Cases** with a work item for the team (ALG, PLT, FW): owner, ETA with reason, thread. No separate menu.

### 9.14 Quotes and margin (menu **Commercial**) — Planned — not available yet
Quote generator from the point design; later margin per project and the accounting (Kingdee) link. *Target: V1.1 → V2.*

### 9.15 Client portal (menu **Client portal**) — Planned — not available yet
Clients see their own projects and cases (client-visible items only, partners anonymous), with their own accounts and MFA, after an independent security review; site information forms (CIP-S/CIP-L) by link. *Target: V1.1.*

### 9.16 Partner app (menu **Partner app**) — Planned — not available yet
A phone app for installation partners (their assigned work only). *Target: V1.1.*

### 9.17 Change calendar — Planned — not available yet
Planned changes with a client-notice gate (rule R22) before anything client-affecting happens. *Target: V1.1.*

### 9.18 Service monitoring and client reports — Planned — not available yet
Hypercare monitors (data gaps, spikes, time shifts), a monthly client service report, decommissioning with a data-deletion record. *Target: V2.*

---

## Keeping this guide current
Every PR that adds or changes something a person sees or does updates this guide in the same PR: the screen, the button names exactly as in `packages/i18n/src/catalog/en.ts`, who may use it. Describe only what is merged and working — never planned features as if they existed. When a planned feature ships, replace its placeholder in section 9 with real instructions and move it into the sections above (`docs/ocs/12-ai-agents.md`, Part B).
