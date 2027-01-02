# 3. Every day: Today, Projects, the schedule, Decisions

[Contents](user-guide.md) · Next: [Cases](04-cases.md)

## 3.1 Today

![Mine](img/today.jpg)

**Mine** is one list; the first line is the first thing to do: late actions and alerts, your stores with readiness at risk, your cases, then the rest by date.

- The figures on top: **Overdue** (the same number as next to **Today** in the menu) and **Due this week** filter the list; **Proposals to decide** and **Installing in 14 days** open their screens.
- **Projects**: all your work, only stores where you are the main PM, or only those you were added to.
- **Done** closes an action (its owner, a director or a PM). An alert goes away by itself once the gap is closed: closing it by hand does not close the gap.
- **Next installations** and **Waiting on others** (who outside OCS owes us something) stand on the right.

**Team** is every open action of everybody. **Blockers** is what blocks projects, worst first, each with its owner: use it for the Monday meeting. Many stores with the same alert are one line. A store that is ready to calibrate is work, not a blocker: see **Projects → Waiting for calibration**.

![Team](img/today-team.jpg)

![Blockers](img/blockers.jpg)

Every alert and who gets it: [alerts](10-rules.md#102-alerts).

## 3.2 Projects

![Projects](img/projects.jpg)

- **Clients** opens the summary per client; **Add a store** the [form](02-store-journey.md#21-add-a-store).
- It opens with **To install**: the stores still to do. **Installed** and **All** are views of their own; an empty view is not shown.
- The views count: **Installing in 14 days**, **Readiness at risk**, **Date passed**, **On hold, closed**, **Waiting for calibration** ([6.7](06-devices.md)), **Cameras to check** ([6.6](06-devices.md)). A store on hold or closed is in no other view.
- **What is missing** lists the stores with **No date**, **No PM**, **No next step** or **No client PO**, each with its count.
- Filter by **Client**, **Country**, **PM**, **Engineer**. View and filters are in the address: copy it to send a colleague the same list.
- **Export** has three choices: **What you see** is the list on the screen; **Download full tracker** (CSV or XLSX) follows client and country and adds PO, DPIA and LPA if your role sees them.

Tick stores for a bulk change:

![Two stores ticked](img/projects-selected.jpg)

| Button | Who | Note |
|---|---|---|
| **Assign to N projects** | Director | Stores that have a PM stay as they are unless you tick **Replace the current one too** |
| **Add beside the main one** | Director | Adds a second project manager |
| **Mark as installed** | PM, director | [Only for cameras that are already up](02-store-journey.md#26-installed-one-store-or-many) |

## 3.3 A store

Click a Project ID. The header is the same on every tab: stage, installation date and whether the market agreed it (once installed: the real day, and the planned one if it was another), project manager, next gate, **Next step**.

![Overview of a store](img/store-overview.jpg)

| Tab | What is there |
|---|---|
| **Overview** | What blocks the date, gates, values to check, notes, facts on devices and open items, AI proposals. After the installation: **What is left** (calibrated, accepted, invoiced, paid) with one button for the step that can start. The store's **Settings** are at the end |
| **Installation** | Four parts: **Points and zones** (with what the installer scanned and who comes), **Lifecycle** (the steps and the date), **Market input**, **Intake**. Once the store is installed this tab is called **History** and stands last |
| **Devices and network** | Devices, network, calibration, accuracy tests, the planned devices, installer jobs |
| **Commercial** | Quotations, POs, invoices, DPIA, store pricing, letter of commitment |
| **Open items** | Actions, cases and platform tickets of this store |
| **Discussion** | Comments, visits and the timeline |
| **Files** | The files of the store by SOP folder |

### Next step and tasks

**Open items → New task**: **Task**, **For whom**, **Due date** → **Create task**. **Make next step** puts it into the header. Without a choice the header shows the earliest task a person set; an automatic alert is never the next step.

![Open items](img/store-open.jpg)

### Values to check (R49)

A mail, file or order states another number of sensors or another date than OCS uses? **Another source says…** → the value, where it is stated, its date → **Save what it says**.

![Two sources, two values](img/store-values.jpg)

| Condition | What happens |
|---|---|
| Two values stand | OCS keeps using its own and marks the store; the client report says "Date to be confirmed" |
| A PM or director knows which is right | Picks it, writes why, **Confirm**. Never an AI agent |
| OCS had no value | **Confirm** writes it at once: the date as the planned installation date, the sensors as the first installation plan with the types the source names. A type without a colour is planned as white and marked **colour not stated**. No type named: you choose the model. Without the model only the number is confirmed |
| The other value is right | **Change it** opens the plan or the date; the mark stays until it is changed there |
| Nobody knows | **Text to ask the market** gives a text to copy. It names no source; you send it |

### Notes, comments, visits

**Project notes** on the Overview hold what matters now; **Shown to the client** marks a note the client may see; every save is kept in **History**.

![Project notes](img/store-notes.jpg)

**Discussion** has the timeline: everything that happened, newest first, each with its source. Tick people to mention them; **Make it an action** turns a comment into a task; **Hide from the client** takes an item out of the client's view.

![Discussion](img/store-discussion.jpg)

**Record a visit** the same day (SOP-DEL-03): type, attendees and their side, summary, what was decided and with whom, what was only discussed, coverage (X of Y), action items → **Save visit record**. A shortfall needs a reason. A client's new wish on site is not promised: it becomes an action or a case. An installed store without a record of the installation visit gives the PM an action on the next working day (R56).

![Record a visit](img/form-visit.jpg)

### Files (SOP-DEL-02)

![Files](img/store-files.jpg)

**Add a file**: what it **Belongs to**, the **Folder**, the file (PDF, Office, image, DWG, zip; up to 100 MB). Attach the file of a PO, quotation, invoice or DPIA on its own line under **Commercial**.

| Condition | What happens |
|---|---|
| You attach it | Confirmed at once |
| It came from an AI agent, the market or an installer | Waits for **Confirm**. If it is a new version, the confirmed one stays in force until then |
| **Put in folder** | Uploads the confirmed file into the store's DingTalk folder; missing folders are made. Then **Open in DingTalk**. From then on the file there is the main one; it still opens from OCS, now and then a moment slower while OCS fetches it back |
| Someone changes it in the DingTalk folder | Within a day OCS shows the new version: **Changed in DingTalk, to confirm**. Look at it, then **Confirm**. The version before is archived. *Works once the DingTalk app may read files* |
| It disappears from the DingTalk folder | The PM gets an action; OCS keeps its card |
| The upload fails five times | The PM gets an action |

## 3.4 Installation schedule

![Installation schedule](img/schedule.jpg)

Four weeks, one line per market. Blue: **Confirmed**. Dashed: **Tentative**. Yellow: readiness not confirmed. Red: **Blocked / delayed** or on a public holiday. Stores whose date has passed stand above the board. **List view** shows the same as a list; on a phone the list opens first and **Board** shows the four weeks. An installed store is no longer counted as planned and leaves the list; the board shows it as **Installed** on the day it was installed.

**Plan a store**, or click a bar or a store under **Ready to plan**:

![Plan a store](img/form-schedule.jpg)

| Status | When | Condition |
|---|---|---|
| **Unscheduled** | No date known | None |
| **Tentative** | A candidate date | None |
| **Confirmed** | The market confirmed | A **Market confirmation reference** and *Card complete* |
| **Blocked / delayed** | It will not happen | Keeps the original date for reference |

**Quoted, no date** names stores with a quotation or PO but no date.

## 3.5 Decisions

Everything that waits for a person. The number in the menu is AI proposals and records to confirm together. You see only the kinds your role may confirm.

### AI proposals

![AI proposals](img/decisions.jpg)

Grouped by the message or file they were read from. **Accept** records it as you, with your rights. **Edit** changes values first. **Reject** needs a reason. Tick several, or a whole source, for **Accept all** or **Reject as already in OCS**. **Undo** stands for 6 seconds: only then is it sent. Keys: J and K move, A accepts, E edits, R rejects, Z undoes.

An agent may also suggest that you confirm a record, with a second source that shows it is right. You confirm it; the agent cannot.

What a rule forbids is not offered to you: OCS tries the change when the agent proposes it.

### Records to confirm

![Records to confirm](img/decisions-records.jpg)

Commercial records, country DPIA and LPA, installer quotes and invoices, files and shipments stand in one table by kind, with the store, the amount and the source. Beside a client invoice stands what the client ordered for its stores and by how much the invoice is over it. **No amount** marks a record about money that came without one: open its source first. Each kind and your selection show their sum in EUR; what has no amount is counted beside it.

Below it, under **Values and forms to check**: stores and forms from a market, suggested form answers, values of a store a source states otherwise (R49).

| You want to | Do |
|---|---|
| Confirm one or many | **Confirm**, or tick and **Confirm selected**. The line stays about 6 seconds with **Undo**; only then is it recorded. Each is confirmed on its own; a refused one stays with the reason |
| Confirm a number of sensors or a date a source states | OCS has no value and one is stated: the line shows how many sensors and of which type. Every type named: **Confirm** is one press, also for many ticked. A missing colour means white. No type named: write why and choose the model. A line OCS refuses, for example a date without a complete site card, stays with the reason. Several values, or OCS has its own: **Choose on the store** |
| Refuse a wrong record | **Reject**, or tick and **Reject selected**, write the reason beside the list and press **Reject records**. It goes to the archive and to **Decided this week**. After a refused DPIA or LPA the record before it is in force again; the devices of a refused shipment are free for another one; after a refused new version of a file the confirmed one stays |
| Refuse a form, a store or a file from a market | Open it by its link; a suggested form answer has **Reject** right there. For another file, ask the market in the form |
| Refuse a version changed in the DingTalk folder | Put it right in DingTalk: the file there is the main one |
| Clear the ticks | **Cancel**. It decides nothing |

### Questions and Decided this week

**Ask for a decision**: the question, two to six options, who decides and by when. Only that person answers, with a reason. The answer stays on the list.

![Questions](img/decisions-questions.jpg)

**Decided this week** lists proposals and records decided in the last seven days: by whom, when, why. For the answers of a form it names each question with its new value, and the old one when there was one: *Ceiling height: 3 → 4.5*.

![Decided this week](img/decisions-decided.jpg)
