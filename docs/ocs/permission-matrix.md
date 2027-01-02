# Permission matrix (generated — do not edit)

Generated from each module’s `permissions.ts` by `pnpm gen:matrix`. CI fails when this file and the code disagree.
External roles (`client`, `partner`) are switched off in the checker until the V1.1 security review, whatever this table shows.

| Permission | What it allows | director | pm | sales | rnd | finance | management | sponsor | admin | client | partner | market | system | ai_agent |
|---|---|:-:|:-:|:-:|:-:|:-:|:-:|:-:|:-:|:-:|:-:|:-:|:-:|:-:|
| `cases.alerts.read` | For the hourly alert run: cases not triaged in time (R17), work items without an ETA (R18) or past it (R19), and clients owed an update (R20). |  |  |  |  |  |  |  |  |  |  |  | ✓ |  |
| `cases.case.close` | Close a resolved case with root cause, category and fix type, and the linked change if any (E6 AC5). | ✓ | ✓ |  | ✓ |  |  |  |  |  |  |  |  |  |
| `cases.case.open` | Open a case CS-nnnn for a client problem (E6 AC1): client, store, devices by SN, type, priority, accountable owner (staff), internal and client-facing title, triage facts, source. Starts as New and internal. | ✓ | ✓ |  | ✓ |  |  |  |  |  |  |  |  |  |
| `cases.caseComment.add` | Add a comment to a case thread as staff, under a team label (delivery, platform, algorithms, firmware, testing); internal until a delivery person publishes it to the client (D-53). | ✓ | ✓ |  | ✓ |  |  |  |  |  |  |  |  |  |
| `cases.caseComment.publish` | Publish a staff or R&D comment to the client, under its team name, never a person's name (D-53, case-rules Visibility). | ✓ | ✓ |  |  |  |  |  |  |  |  |  |  |  |
| `cases.caseDetail.read` | The internal view of a case (staff): all fields, devices, work items and the case ETA = latest ETA of its open blocking work items (E6 AC1–AC2). | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  |  |  |  | ✓ |
| `cases.caseFacts.save` | Complete the triage facts of an open case: store, device SNs (added, never removed), firmware or algorithm version, time window, evidence; R&D needs them all first (E6 AC6). | ✓ | ✓ |  | ✓ |  |  |  |  |  |  |  |  |  |
| `cases.caseList.read` | The cases list (staff): number, client, title, priority, status and visibility; open cases first (E6). | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  |  |  |  | ✓ |
| `cases.caseMail.read` | The letters of one case with sender and text, oldest first; never shown to a client (E7). | ✓ | ✓ |  | ✓ |  |  |  |  |  |  |  |  | ✓ |
| `cases.caseStatus.set` | Move a case along its states (case-rules States): New, Triaged, In progress, Waiting (on client, partner or other team), Fix ready, Verifying, Resolved; a resolved case may be reopened. | ✓ | ✓ |  | ✓ |  |  |  |  |  |  |  |  |  |
| `cases.caseThread.read` | The full internal thread of a case: every comment with author, team, audience and who published it (D-53). | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  |  |  |  | ✓ |
| `cases.caseVisibility.set` | Open a case to the client with its client-facing title and committed client date, or take it back to internal (case-rules Visibility, D-53). | ✓ | ✓ |  |  |  |  |  |  |  |  |  |  |  |
| `cases.clientCases.read` | The client's own view (D-53, E6 AC4): its client-visible cases with client title, simple status and committed date, and their published thread — never internal comments, internal ETA, R&D names or partner names. |  |  |  |  |  |  |  |  | ✓ |  |  |  |  |
| `cases.clientComment.add` | A client user adds a comment to its own client-visible, open case; it is shown to the client and to staff at once (D-53). OCS sends nothing to anyone outside OCS. |  |  |  |  |  |  |  |  | ✓ |  |  |  |  |
| `cases.clientDraft.read` | The text of an update to the client on a shared case: client title, simple status, committed date and published updates only. A person checks, addresses and sends it from the own mailbox; OCS never does (E7 AC4). | ✓ | ✓ |  |  |  |  |  |  |  |  |  |  |  |
| `cases.mail.dismiss` | Say that a letter of the inbox is not about a case, with the reason; a person only (E7 AC3). | ✓ | ✓ |  |  |  |  |  |  |  |  |  |  |  |
| `cases.mail.link` | Put a letter into a case, with the letters of its thread that still wait; a person only (E7 AC3). | ✓ | ✓ |  |  |  |  |  |  |  |  |  |  |  |
| `cases.mail.receive` | For the mail job: letters of the case mailbox come in once by Message-ID; a tag [CS-nnnn] or a known thread puts a letter into its case, any other waits for a person (E7 AC1–AC2, D-08). |  |  |  |  |  |  |  |  |  |  |  | ✓ |  |
| `cases.mailFile.read` | Open a file that came with a letter (D-95); never shown to a client or a partner. Engineers: only files of letters that are in a case. | ✓ | ✓ |  | ✓ |  |  |  |  |  |  |  |  | ✓ |
| `cases.mailInbox.read` | The letters of the case mailbox that wait for a person, longest waiting first (E7 AC2). | ✓ | ✓ |  |  |  |  |  |  |  |  |  |  | ✓ |
| `cases.teamFigures.read` | One week in figures (staff), per team and never per person: work items added and done, time to the first ETA, on time, ETA slips; cases opened, complete at opening, first answer, reopened (case-rules Metrics). | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  |  |  |  |  |
| `cases.workItem.add` | Add a team work item (ALG, PLT, FW, DEL, TST) to a case with owner, blocking flag and first ETA (E6 AC2). An R&D work item needs the triage facts first: store, devices, firmware or algorithm version, time window, evidence (AC6). | ✓ | ✓ |  | ✓ |  |  |  |  |  |  |  |  |  |
| `cases.workItemEta.set` | Change a work item's ETA; every change needs a reason and is kept in the ETA history (E6 AC2, case-rules ETA). | ✓ | ✓ |  | ✓ |  |  |  |  |  |  |  |  |  |
| `cases.workItemStatus.set` | Move a work item along its states (case-rules States): Open, Accepted, In progress, In review / test, Done; Needs info; Rejected with a reason. | ✓ | ✓ |  | ✓ |  |  |  |  |  |  |  |  |  |
| `commercial.country.confirm` | Confirm a country DPIA or LPA an AI agent proposed (a person only, never an agent). | ✓ | ✓ |  |  | ✓ |  |  |  |  |  |  |  |  |
| `commercial.country.propose` | Record a client's DPIA or LPA for a whole country (D-45): it covers every store of that client there. Replaces the previous one, which is archived. From an AI agent it stays a proposal until a person confirms it, and never replaces a confirmed approval. | ✓ | ✓ |  |  | ✓ |  | ✓ |  |  |  |  |  | ✓ |
| `commercial.country.reject` | Refuse a country DPIA or LPA an AI agent proposed, with a reason: it is archived and the record before it is in force again. An AI agent never does; nothing is deleted. | ✓ | ✓ |  |  | ✓ |  |  |  |  |  |  |  |  |
| `commercial.countryCompliance.read` | A client's DPIA and LPA per country (D-45 (3)): whether the client agrees them per store or per country, and the active country records (status, reference, date, confirmed or AI proposal). | ✓ | ✓ |  |  | ✓ | ✓ | ✓ |  |  |  |  |  | ✓ |
| `commercial.gaps.read` | For the hourly alert run: every active site with its commercial gaps — installed without a confirmed PO (R14) or without an approved DPIA (R24), without an owner (R26), accepted 5 working days ago without a confirmed client invoice (R5), an approved installer cost above the client price (R27), and more than one open client PO (R13). A batch PO or invoice counts for every store linked to it (D-45). |  |  |  |  |  |  |  |  |  |  |  | ✓ |  |
| `commercial.poException.approve` | I3: accept a letter of commitment instead of the client PO, in person (SOP-DEL-01 §8 C2). |  |  |  |  |  |  | ✓ |  |  |  |  |  |  |
| `commercial.poException.read` | I3: a store's letter of commitment, the day its PO is due and whether the sponsor accepted it. | ✓ | ✓ | ✓ |  | ✓ | ✓ | ✓ |  |  |  |  |  | ✓ |
| `commercial.poException.request` | I3: ask to go on under the client's letter of commitment until the PO is due (SOP-DEL-01 §8 C2). | ✓ | ✓ | ✓ |  |  |  |  |  |  |  |  |  |  |
| `commercial.poException.withdraw` | I3: withdraw a letter of commitment with the reason; it is archived, never deleted. | ✓ | ✓ |  |  |  |  | ✓ |  |  |  |  |  |  |
| `commercial.portfolio.read` | Commercial status of every site the actor may see: client quotations, client PO, DPIA, invoices, price list in EUR, and AI proposals waiting for confirmation. | ✓ | ✓ |  |  | ✓ | ✓ | ✓ |  |  |  |  |  | ✓ |
| `commercial.record.archive` | Archive a wrong or replaced commercial record of a site, with a reason; never deleted. | ✓ | ✓ |  |  | ✓ |  |  |  |  |  |  |  |  |
| `commercial.record.confirm` | Confirm a commercial record an AI agent proposed (a person only, never an agent): money data is applied only when confirmed. | ✓ | ✓ |  |  | ✓ |  |  |  |  |  |  |  |  |
| `commercial.record.linkSites` | Link further stores to a client quotation, PO or invoice that covers a batch (D-44, D-45): stores of the same client and country. A person links; an AI agent proposes it with work.proposal.create. A linked store counts the record for R5, R13 and R14. | ✓ | ✓ |  |  | ✓ |  |  |  |  |  |  |  |  |
| `commercial.record.propose` | Record a quotation we issued to the client (client_quote, status issued), a client PO, DPIA status, client invoice or price-list price on a site; amounts in the original currency and EUR; a quotation, PO or invoice may cover one part of the work (hardware or installation, D-45). From an AI agent it stays a proposal until a PM confirms it. | ✓ | ✓ |  |  | ✓ |  | ✓ |  |  |  |  |  | ✓ |
| `commercial.record.unlinkSite` | Take a store off a batch quotation, PO or invoice, with a reason; the link is archived, never deleted. | ✓ | ✓ |  |  | ✓ |  |  |  |  |  |  |  |  |
| `commercial.site.read` | The commercial records of one site (client quotation, PO, DPIA, invoice, price list): confirmed and proposed, with amounts in original currency and EUR. | ✓ | ✓ |  |  | ✓ | ✓ | ✓ |  |  |  |  |  | ✓ |
| `commercial.warranty.read` | Whether a store is in warranty, until when and by which terms (SOP-DEL-01 A5, D-107). | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  |  |  |  |  | ✓ |
| `commercial.warranty.set` | Record how long the warranty of a client runs and from which step, for every country or for one, with where it is stated (SOP-DEL-01 A5, D-107); an AI agent proposes it. | ✓ | ✓ |  |  | ✓ |  |  |  |  |  |  |  |  |
| `commercial.weeklyChanges.read` | Friday weekly report per client (E11 AC1, D-44): the client's commercial records (quotation, PO, invoice, DPIA, price list) added, confirmed or archived in one week | ✓ | ✓ |  |  | ✓ | ✓ | ✓ |  |  |  |  |  |  |
| `devices.accuracy.read` | I8: a store's accuracy tests with their percent and the verdict by the client's threshold. | ✓ | ✓ | ✓ | ✓ |  | ✓ | ✓ |  |  |  |  |  |  |
| `devices.accuracyPoint.setOut` | D-108: note a counting point that cannot be tested yet and why, or that it is back. | ✓ | ✓ |  | ✓ |  |  |  |  |  |  |  |  |  |
| `devices.accuracyTest.archive` | I8: take back a wrong accuracy test, with the reason; it is archived, never deleted. | ✓ | ✓ |  | ✓ |  |  |  |  |  |  |  |  |  |
| `devices.accuracyTest.import` | D-108: record the accuracy tests of a store from one test sheet. | ✓ | ✓ |  | ✓ |  |  |  |  |  |  |  |  |  |
| `devices.accuracyTest.record` | I8: record a counting point compared with a manual count, on a device of the store. | ✓ | ✓ |  | ✓ |  |  |  |  |  |  |  |  |  |
| `devices.accuracyThreshold.set` | I8: set the accuracy a client accepts per metric, with where it was agreed. | ✓ | ✓ |  |  |  |  |  |  |  |  |  |  |  |
| `devices.batchIssues.read` | R47: stores with devices from a batch with a known problem (system only) |  |  |  |  |  |  |  |  |  |  |  | ✓ |  |
| `devices.capabilities.read` | See the capability matrix: feature, device model, firmware, algorithm, country (D-34 C9). | ✓ | ✓ | ✓ | ✓ |  | ✓ | ✓ |  |  |  |  |  |  |
| `devices.capability.archive` | Withdraw an answer of the capability matrix, with the reason (D-34 C9). | ✓ |  |  | ✓ |  |  |  |  |  |  |  |  |  |
| `devices.capability.record` | Record what a device model can do, with its evidence; another answer to the same question needs a reason (D-34 C9, R21). | ✓ |  |  | ✓ |  |  |  |  |  |  |  |  |  |
| `devices.clientNetwork.set` | Say which platform and region a client's stores in a country report to; a person only (I10, D-87). | ✓ | ✓ |  |  |  |  |  | ✓ |  |  |  |  |  |
| `devices.device.import` | Register or update the devices of a project from a list: packing list, as-built (E4 AC2); a person, not an AI agent | ✓ | ✓ |  | ✓ |  |  |  |  |  |  |  |  |  |
| `devices.device.register` | Register a device on a project: SN, MAC, model, firmware, network, status (E4 AC1) | ✓ | ✓ |  | ✓ |  |  |  |  |  |  |  |  |  |
| `devices.device.setVersions` | Set firmware and algorithm version on devices of a project (D-31) | ✓ | ✓ |  | ✓ |  |  |  |  |  |  |  |  |  |
| `devices.deviceGaps.read` | See the open stores whose cameras are offline or differ between the platform and OCS (D-98) | ✓ | ✓ |  | ✓ |  | ✓ | ✓ |  |  |  |  |  |  |
| `devices.deviceImport.check` | See what importing a device list would change, before importing it (E4 AC2) | ✓ | ✓ |  | ✓ |  |  |  |  |  |  |  |  |  |
| `devices.deviceLog.read` | D-76: see the log of one device: entries with their photos and files, and accuracy tests. | ✓ | ✓ | ✓ | ✓ |  | ✓ | ✓ |  |  |  |  |  |  |
| `devices.deviceRecord.add` | D-76: write in the log of a device what was calibrated, tested or seen, and when. | ✓ | ✓ |  | ✓ |  |  |  |  |  |  |  |  |  |
| `devices.deviceRecord.archive` | D-76: take back a wrong entry of a device log, with the reason; it is archived, never deleted. | ✓ | ✓ |  | ✓ |  |  |  |  |  |  |  |  |  |
| `devices.firmwareIssue.archive` | I9: archive a known problem that is solved or was wrong, with the reason. | ✓ |  |  | ✓ |  |  |  |  |  |  |  |  |  |
| `devices.firmwareIssue.record` | Record a known problem of a firmware version of a model (D-31, R&D reference) | ✓ |  |  | ✓ |  |  |  |  |  |  |  |  |  |
| `devices.liveChange.confirm` | Record how a change went, with the on-site check or platform log that shows it (Change-management SOP, step 6). | ✓ | ✓ |  | ✓ |  |  |  |  |  |  |  |  |  |
| `devices.liveChange.execute` | Record a change to live devices as made; refused without the client notice (R22). | ✓ | ✓ |  | ✓ |  |  |  |  |  |  |  |  |  |
| `devices.liveChange.giveNotice` | Record that the client was told of a change, approved it, or leaves it to Vionvision by contract (R22). OCS sends nothing. | ✓ | ✓ |  |  |  |  |  |  |  |  |  |  |  |
| `devices.liveChange.plan` | Plan a change to devices live at one or more stores, with its owner, sign-off and way back (R22, Change-management SOP). | ✓ | ✓ |  | ✓ |  |  |  |  |  |  |  |  |  |
| `devices.liveChange.withdraw` | Withdraw a planned change that is not made yet, with the reason. | ✓ | ✓ |  | ✓ |  |  |  |  |  |  |  |  |  |
| `devices.liveChanges.read` | See the change calendar: planned and made changes to live devices (R22). | ✓ | ✓ |  | ✓ |  | ✓ | ✓ |  |  |  |  |  |  |
| `devices.mallMatch.read` | Stores not linked to a mall yet and the malls in use, for the daily mall match (system only) |  |  |  |  |  |  |  |  |  |  |  | ✓ |  |
| `devices.network.read` | The firewall lists in force and which one each client uses per country (I10, D-87). | ✓ | ✓ |  | ✓ |  |  |  | ✓ |  |  |  |  |  |
| `devices.network.save` | Save what a client's firewall must open for one platform and region: address, IP and ports; replaces the list in force. A person only; the plain HTTP upload ports are refused (I10, D-87). | ✓ |  |  |  |  |  |  | ✓ |  |  |  |  |  |
| `devices.offline.due` | Devices offline longer than R15 allows on projects with alerts on (system only) |  |  |  |  |  |  |  |  |  |  |  | ✓ |  |
| `devices.platform.syncDevices` | Sync a project's devices and their online status from the device platform (system only, E4, D-29) |  |  |  |  |  |  |  |  |  |  |  | ✓ |  |
| `devices.platform.syncZones` | Sync a project's zones (stores, areas, gates) from the device platform (system only, E4) |  |  |  |  |  |  |  |  |  |  |  | ✓ |  |
| `devices.platformSites.read` | Projects linked to a mall on the device platform, with their alerts switch (system only) |  |  |  |  |  |  |  |  |  |  |  | ✓ |  |
| `devices.siteDevices.read` | See a project's devices: platform status, offline since, the gate each channel counts (E4) | ✓ | ✓ | ✓ | ✓ |  | ✓ | ✓ |  |  |  |  |  | ✓ |
| `devices.zone.plan` | Write down a store, area or gate of a mall before the platform lists it (D-82) | ✓ | ✓ |  |  |  |  |  |  |  |  |  |  |  |
| `devices.zone.withdraw` | Take out a zone planned by hand that no installation point uses (D-82) | ✓ | ✓ |  |  |  |  |  |  |  |  |  |  |  |
| `files.audited.link` | After a PM reviewed the audit of the existing DingTalk folders (D-46): link the matched files to their projects, by their DingTalk link (no EU copy, D-09). A person only; a file already known is skipped. | ✓ | ✓ |  |  |  |  |  |  |  |  |  |  |  |
| `files.copies.read` | For OCS itself (D-97): the cached copies of files that are in DingTalk — one by its file, those not used and not checked for a number of days, or all. |  |  |  |  |  |  |  |  |  |  |  | ✓ |  |
| `files.copy.record` | For OCS itself (D-97): record that a cached copy was opened, what reading the file back from DingTalk gave, that the copy left the server (only after the same file came back) or was fetched again. |  |  |  |  |  |  |  |  |  |  |  | ✓ |  |
| `files.file.confirm` | Confirm a file an AI agent, the market link or a mail brought in (a person only, never an agent); the version it replaces is archived. Only a confirmed file may go to DingTalk (D-46). | ✓ | ✓ |  |  | ✓ |  |  |  |  |  |  |  |  |
| `files.file.reject` | Refuse a file an AI agent, a mail or an installer brought in, with a reason (a person only): it is archived, and the confirmed version before it stays in force. Not a market's file of a form, nor a version already in DingTalk. | ✓ | ✓ |  |  | ✓ |  |  |  |  |  |  |  |  |
| `files.file.store` | Record a file stored in object storage for a project record (proposal, PO, invoice, quotation, drawing, Market Input), with hash, size, type and SOP-DEL-02 folder (D-46). From a person it is confirmed at once and a new version archives the previous one; from an AI agent it waits for a person, and the confirmed version stays in force until then. Engineers: only the files of a device log (D-76). | ✓ | ✓ | ✓ | ✓ | ✓ |  |  |  |  |  |  |  |  |
| `files.pendingUploads.read` | For the upload worker (D-46): files a person asked to put into DingTalk, each with its SOP-DEL-02 folder path, file name and stored copy. |  |  |  |  |  |  |  |  |  |  |  | ✓ |  |
| `files.siteFiles.read` | The files of one project (D-46): name, SOP-DEL-02 folder, version, who confirmed it, whether it is in DingTalk with its link, and the upload state. Staff only. | ✓ | ✓ | ✓ |  | ✓ | ✓ | ✓ |  |  |  |  |  |  |
| `files.storedCopy.read` | Open the copy of a project file kept in OCS, for example a photo to check before confirming it (D-46). Staff only. R&D: only the files of a device log (D-76). | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  |  |  |  |  |  |
| `files.upload.record` | For the upload worker (D-46): record that a file is in its DingTalk folder (link, version), or that an attempt failed; after 5 failures the upload stops and the PM is alerted. |  |  |  |  |  |  |  |  |  |  |  | ✓ |  |
| `files.upload.request` | Put a confirmed file into its DingTalk project folder by SOP-DEL-02 ("Put in folder", D-46): the worker uploads it and records the DingTalk link. A person only. | ✓ | ✓ |  |  | ✓ |  |  |  |  |  |  |  |  |
| `files.version.take` | For OCS itself (D-97): a file changed in its DingTalk folder becomes the next version of the same file, waiting for a person to confirm it; the version before is archived. |  |  |  |  |  |  |  |  |  |  |  | ✓ |  |
| `forms.answer.propose` | An AI agent proposes answers on a store's Market Input form from a source message (D-56 (2), D-37 channel 3): each one is stored as a proposal, never as the current answer, until a person decides it. A person saves answers directly instead. | ✓ | ✓ |  |  |  |  |  |  |  |  |  |  | ✓ |
| `forms.answer.save` | Save answers on a store's Market Input form (D-37 §1): each changed field's current answer is superseded, then the new one inserted; the old one is kept. A submitted form becomes changed, review needed. | ✓ | ✓ |  |  |  |  |  |  |  |  |  |  |  |
| `forms.comment.add` | Comment to the market under a question of a store's form (D-37, MI-5); the market reads it on its page, OCS sends nothing. A person only. | ✓ | ✓ |  |  |  |  |  |  |  |  |  |  |  |
| `forms.field.add` | Add a checklist item to a form for one store, the client's market or the whole client (D-72); a person only, with a reason. An AI agent proposes it instead (work.proposal.create). | ✓ |  |  |  |  |  | ✓ |  |  |  |  |  |  |
| `forms.field.setUp` | Switch a form field or checklist item off or on, or make it required or optional, for one store, the client's market or the whole client (D-37 decision 4, D-70, D-72); a person only, with a reason. The template and the answers stay as they are. | ✓ |  |  |  |  |  | ✓ |  |  |  |  |  |  |
| `forms.market.read` | The market's own page (D-37, MI-5): the stores of its link with the questions it answers, their answers and what is missing; nothing internal. |  |  |  |  |  |  |  |  |  |  | ✓ |  |  |
| `forms.market.submit` | Submit a store's form through a market link once every required question is answered (D-37, MI-6); the answers are frozen as a revision. |  |  |  |  |  |  |  |  |  |  | ✓ |  |  |
| `forms.marketAnswer.save` | Save answers through a market link under the person's own name (D-37, MI-5); "later, does not block" waits for the PM (D-70). |  |  |  |  |  |  |  |  |  |  | ✓ |  |  |
| `forms.marketCode.confirm` | Check a person's one-time code and start their session on a market link (D-37, MI-5); the system only, a few guesses per code. |  |  |  |  |  |  |  |  |  |  |  | ✓ |  |
| `forms.marketCode.request` | Create the one-time code e-mailed to a person who opened a market link (D-37, D-73, MI-5); the system only, with limits per person and per link. |  |  |  |  |  |  |  |  |  |  |  | ✓ |  |
| `forms.marketComment.add` | Comment under a question of the store's form through a market link (D-37, MI-5). |  |  |  |  |  |  |  |  |  |  | ✓ |  |  |
| `forms.marketFile.add` | Send a photo or file for a question of the store's form through a market link, under the person's own name (D-37, MI-5); it waits for Vionvision to confirm it (D-46). |  |  |  |  |  |  |  |  |  |  | ✓ |  |  |
| `forms.marketFile.takeBack` | Take back a file sent through a market link by mistake, until Vionvision has confirmed it; archived, never deleted (MI-5). |  |  |  |  |  |  |  |  |  |  | ✓ |  |  |
| `forms.marketLink.create` | Issue the link through which one client's market (country) will fill its forms (D-37, MI-5), with its last day and the client's e-mail domains whose people may sign in (D-99); one link per market. The token is shown once and a person sends it. A person only. | ✓ | ✓ |  |  |  |  |  |  |  |  |  |  |  |
| `forms.marketLink.revoke` | Revoke a market's link at once, for good, with a reason (D-37, MI-5). A person only. | ✓ | ✓ |  |  |  |  |  |  |  |  |  |  |  |
| `forms.marketLinks.read` | See a client's market links: country, state, who issued them and until when; never the token (D-37, MI-5) | ✓ | ✓ |  |  |  |  | ✓ |  |  |  |  |  |  |
| `forms.marketSession.read` | Find the person behind a market session (D-37, MI-5); the system only. |  |  |  |  |  |  |  |  |  |  |  | ✓ |  |
| `forms.marketStore.propose` | Propose a store that is missing from the market's list, through a market link (D-37, MI-5); a person at Vionvision creates it. |  |  |  |  |  |  |  |  |  |  | ✓ |  |  |
| `forms.marketWorkbook.compare` | Compare a workbook a market returned with the forms of its stores (MI-6, E10): what would change per store and what cannot be read. Stores nothing. | ✓ | ✓ |  |  |  |  |  |  |  |  |  |  |  |
| `forms.marketWorkbook.read` | Read what a client's market has submitted, one row per store, for a workbook for the client's record (MI-6): the market's questions only, nothing internal. A person gives it to the client, OCS sends nothing. | ✓ | ✓ |  |  |  |  | ✓ |  |  |  |  |  |  |
| `forms.marketWorkbook.save` | Save on one store's form the answers a person chose from a workbook the market returned (MI-6): kept as from an Excel file, the old answers stay in the history. A person only. | ✓ | ✓ |  |  |  |  |  |  |  |  |  |  |  |
| `forms.openProposals.read` | AI agents' open proposed answers on a store's Market Input form, for a person to accept or reject (D-56 (2), MI-3): each with its field, the proposed value, the current answer, the agent, the source message and when; in the form's field order. | ✓ | ✓ |  |  |  | ✓ | ✓ |  |  |  |  |  | ✓ |
| `forms.proposal.decide` | A person accepts or rejects an AI agent's proposed answer (D-56 (2)): accepting makes it the current answer (the old one is superseded and kept); rejecting needs a reason. A decided proposal stays as history and is never decided again. | ✓ | ✓ |  |  |  |  |  |  |  |  |  |  |  |
| `forms.request.open` | Open a store's Market Input form request (D-37, MI-1) on a template version that applies to the store's client, with an optional due date; one active request per store and form, whatever the version. | ✓ | ✓ |  |  |  |  |  |  |  |  |  |  |  |
| `forms.request.read` | A store's Market Input form for staff (D-37, MI-1): every field with its current answer, whether it applies (a conditional field applies when the earlier field has the named answer), the missing required ones first, and progress as x of y required answered. | ✓ | ✓ |  |  |  | ✓ | ✓ |  |  |  |  |  | ✓ |
| `forms.request.review` | Accept a form the market submitted, or return it with what to fix under each question (D-37, MI-6). A person only. | ✓ | ✓ |  |  |  |  |  |  |  |  |  |  |  |
| `forms.revision.read` | Read one submission of a store's form as it was frozen, for a file for the client's record (D-37, MI-6): the market's questions only, nothing internal. A person gives it to the client, OCS sends nothing. | ✓ | ✓ |  |  |  |  | ✓ |  |  |  |  |  |  |
| `forms.siteForms.read` | A store's Market Input forms for staff (D-37, MI-2): its active requests (template, version, status, due date) and the active templates that apply to the store and have no active request yet, so a PM can open one. | ✓ | ✓ |  |  |  | ✓ | ✓ |  |  |  |  |  | ✓ |
| `forms.storeProposal.decide` | Create the store a market proposed, with its Project ID, or refuse it with a reason the market reads (D-37, MI-5: "the PM accepts"). A person only. | ✓ | ✓ |  |  |  |  |  |  |  |  |  |  |  |
| `forms.storeProposals.read` | See the stores markets proposed that wait for a decision, with who proposed them (MI-5) | ✓ | ✓ |  |  |  |  |  |  |  |  |  |  |  |
| `forms.template.create` | Create a Market Input form template (D-37, MI-1): name, version, scope (base, or a client's, optionally a programme or country, as gate templates D-32) and its fields (section, labels EN/中文, type, required/optional/conditional, who answers, options, guidance, due offset). A new version never rewrites answers already given. | ✓ |  |  |  |  |  | ✓ |  |  |  |  |  |  |
| `identity.agent.revoke` | Disconnect an AI agent the person connected to OCS: revoke its tokens and the consent at once (D-33) | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  |  |  |  |  |
| `identity.agentResource.setup` | Create the MCP resource client OCS uses to check AI agent tokens (introspection); its secret is shown once (D-33) |  |  |  |  |  |  |  | ✓ |  |  |  |  |  |
| `identity.agentToken.create` | Create a personal token for an AI agent that cannot sign in with OAuth; shown once, at most 90 days (D-61) | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  |  |  |  |  |
| `identity.agentToken.read` | See own personal agent tokens: name, hint, expiry, last use — never the token (D-61) | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  |  |  |  |  |
| `identity.agentToken.revoke` | Revoke one of own personal agent tokens at once (D-61) | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  |  |  |  |  |
| `identity.invitation.accept` | Grant the invited roles once the invited person has set a password (system only) |  |  |  |  |  |  |  |  |  |  |  | ✓ |  |
| `identity.invitation.bootstrapAdmin` | Invite the first admin while no user exists (system only, installation) |  |  |  |  |  |  |  |  |  |  |  | ✓ |  |
| `identity.invitation.readByToken` | Look up an open invitation by its link token (system only) |  |  |  |  |  |  |  |  |  |  |  | ✓ |  |
| `identity.partnerUser.invite` | Invite a person of an installer company to its own account by link (PC AC1, D-83); no link is issued while external access is closed. A person only. | ✓ |  |  |  |  |  |  | ✓ |  |  |  |  |  |
| `identity.self.read` | See own profile, roles and sessions | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  |  |  |
| `identity.user.archive` | Archive (deactivate) a user — never delete |  |  |  |  |  |  |  | ✓ |  |  |  |  |  |
| `identity.user.assignRoles` | Grant or remove roles of a staff user; a removed role is revoked, never deleted |  |  |  |  |  |  |  | ✓ |  |  |  |  |  |
| `identity.user.endAccess` | End the access of a person at once, with a reason: sign-in, open sessions, AI agents and tokens. The account and its roles stay on record; never oneself, never the last admin (ADR-002 §5). |  |  |  |  |  |  |  | ✓ |  |  |  |  |  |
| `identity.user.invite` | Invite a new staff user by link | ✓ |  |  |  |  |  |  | ✓ |  |  |  |  |  |
| `identity.user.read` | See the user list with roles and MFA status | ✓ |  |  |  |  |  |  | ✓ |  |  |  |  |  |
| `identity.user.resetAccess` | Issue a one-time link with which a staff user or a person of an installer (D-83) sets a new password; their MFA and sessions are reset (Vlad, 8 Dec) |  |  |  |  |  |  |  | ✓ |  |  |  |  |  |
| `identity.user.restoreAccess` | Give a person whose access ended the same account and roles back, with a reason (ADR-002 §5). |  |  |  |  |  |  |  | ✓ |  |  |  |  |  |
| `installers.approval.record` | Record the CEO's approval of the chosen installer quote with its reference (DingTalk OA or message). Needs two comparable confirmed quotes on the same SOW, or a reason for a single quote (P-11, P-12). A person only, never an AI agent. | ✓ | ✓ |  |  |  |  |  |  |  |  |  |  |  |
| `installers.change.archive` | I2: take back a change nobody has decided yet, with the reason. | ✓ | ✓ |  |  | ✓ |  |  |  |  |  |  |  |  |
| `installers.change.decide` | I2: approve a change with who pays (Vionvision, the client or the installer), or refuse it (a person only, never an agent). | ✓ |  |  |  |  |  | ✓ |  |  |  |  |  |  |
| `installers.change.record` | I2: record work an installer bills outside its approved quote (extra day, extra visit, cancellation, scope), with the amount and the reason. A director decides who pays. | ✓ | ✓ |  |  | ✓ |  |  |  |  |  |  |  |  |
| `installers.changes.read` | I2: a store's changes outside the installers' quotes, the decisions and the cost per payer. | ✓ | ✓ |  |  | ✓ | ✓ | ✓ |  |  |  |  |  | ✓ |
| `installers.crew.erasePassports` | For the daily run: erase the passport numbers of crews a week after their visit (D-101). |  |  |  |  |  |  |  |  |  |  |  | ✓ |  |
| `installers.crew.name` | An installer names the people it sends to its own job (PC AC2). A person only. |  |  |  |  |  |  |  |  |  | ✓ |  |  |  |
| `installers.crew.record` | Write down the crew of a coming job as the installer gave it; it counts as confirmed (D-50, D-101). A person only. | ✓ | ✓ |  |  |  |  |  |  |  |  |  |  |  |
| `installers.crew.settle` | Confirm the crew an installer named, or refuse it with a reason (D-50). A person only. | ✓ | ✓ |  |  |  |  |  |  |  |  |  |  |  |
| `installers.designChecks.read` | For the hourly alert run: every active site with an installer job, flagged when an open job counts a different number of sensors than the store’s current design (active proposal; CBox not counted) — R12. |  |  |  |  |  |  |  |  |  |  |  | ✓ |  |
| `installers.document.confirm` | D-66: confirm an installer quote or invoice an AI agent proposed (a person only). | ✓ | ✓ |  |  | ✓ |  |  |  |  |  |  |  |  |
| `installers.document.propose` | D-66: record an installer's quote or invoice for one market and several stores, line by line (per store or common); an AI agent's entry waits for a person. | ✓ | ✓ |  |  | ✓ |  |  |  |  |  |  |  | ✓ |
| `installers.document.reject` | D-66: refuse an installer quote or invoice over several stores an AI agent proposed, with a reason: it is archived. An AI agent never does; nothing is deleted. | ✓ | ✓ |  |  | ✓ |  |  |  |  |  |  |  |  |
| `installers.job.create` | Create an installer job on a site: installer, scope (partial/full on-site), number of sensors, SOW version; the installer's real name stays internal. | ✓ | ✓ |  |  |  |  |  |  |  |  |  |  |  |
| `installers.job.setStatus` | Move an installer job on: scheduled (with date), done, attended but site not ready, or cancelled, with an outcome note. | ✓ | ✓ |  |  |  |  |  |  |  |  |  |  |  |
| `installers.marketCosts.read` | D-66: one market's installer quotes and invoices, and per store the quoted and invoiced share in EUR, the difference, the outcome and R42. | ✓ | ✓ |  |  | ✓ | ✓ | ✓ |  |  |  |  |  | ✓ |
| `installers.marketCrews.read` | The client's market sees the confirmed people who come to its stores, until the visit is closed: names, mobile phone, vehicle; never the installer company (D-50). |  |  |  |  |  |  |  |  |  |  | ✓ |  |  |
| `installers.partnerCrew.read` | An installer sees the crew it named for its own job and whether it is confirmed. |  |  |  |  |  |  |  |  |  | ✓ |  |  |  |
| `installers.partnerFiles.read` | An installer sees the photos and papers its company sent for its own job (PC AC4). |  |  |  |  |  |  |  |  |  | ✓ |  |  |  |
| `installers.partnerJobs.read` | An installer sees its own jobs: store, statement of work sent, date and status; no client, price or note, never the job of another company (PC AC1). |  |  |  |  |  |  |  |  |  | ✓ |  |  |  |
| `installers.partnerPoints.read` | An installer sees the camera points of its own job and what became of its readings there. |  |  |  |  |  |  |  |  |  | ✓ |  |  |  |
| `installers.partners.read` | Installer companies (partners) with their internal names and country, for choosing an installer on a job or quote. Staff only; never shown to clients. | ✓ | ✓ |  |  | ✓ | ✓ | ✓ |  |  |  |  |  | ✓ |
| `installers.partnerStore.read` | An installer sees the site page of the store of its own job once a PM showed it, until the work is done (PC AC1). |  |  |  |  |  |  |  |  |  | ✓ |  |  |  |
| `installers.point.read` | An installer records the label of the camera it put at a point of its own job; nothing is installed until the PM confirms (D-81). |  |  |  |  |  |  |  |  |  | ✓ |  |  |  |
| `installers.quote.confirm` | Confirm an installer quote an AI agent proposed (a person only, never an agent). | ✓ | ✓ |  |  | ✓ |  |  |  |  |  |  |  |  |
| `installers.quote.propose` | Record an installer's price proposal for a job: line items per unit, hour, travel and extras, currency and EUR, validity and source (mail, PDF, Excel, WhatsApp). From an AI agent it stays a proposal until a PM confirms it. | ✓ | ✓ |  |  | ✓ |  |  |  |  |  |  |  | ✓ |
| `installers.quote.reject` | Refuse an installer quote an AI agent proposed, with a reason: it is archived. An AI agent never does; nothing is deleted. | ✓ | ✓ |  |  | ✓ |  |  |  |  |  |  |  |  |
| `installers.quoteChecks.read` | For the hourly alert run: every active site with an installer job, flagged when a confirmed quote of a job still being quoted is, per sensor, more than 20 % above the average of the other confirmed quotes of the same country and scope — labour or total (R29, D-44). |  |  |  |  |  |  |  |  |  |  |  | ✓ |  |
| `installers.site.read` | Installer jobs of one site with their quotes (lines, original currency and EUR, confirmed or proposed) side by side for comparison. | ✓ | ✓ |  |  | ✓ | ✓ | ✓ |  |  |  |  |  | ✓ |
| `installers.siteCrews.read` | See the crews named for the installer jobs of a store: names, phones, vehicles, passport numbers (D-101). | ✓ | ✓ |  |  |  |  |  |  |  |  |  |  |  |
| `installers.siteSheet.read` | The site page of an installer's scope of work: the store, planned devices, site answers from the Market Input, readiness items and the job. No price, no installer name, no contact person. A person sends it. | ✓ | ✓ |  |  | ✓ | ✓ | ✓ |  |  |  |  |  |  |
| `installers.stock.read` | D-59: what each installer holds and has on its way, per item, and the latest entries. | ✓ | ✓ |  |  | ✓ | ✓ | ✓ |  |  |  |  |  | ✓ |
| `installers.stock.record` | D-59: record a movement of an installer's own stock: on its way, received, used for a store, or a count corrected with its reason. Append-only. | ✓ | ✓ |  |  |  |  |  |  |  |  |  |  |  |
| `installers.storePage.show` | Show the site page of a store to its installer in the cabinet: devices, site answers, readiness items, firewall lines; no price, name or contact (E12 AC2). A person only. | ✓ | ✓ |  |  |  |  |  |  |  |  |  |  |  |
| `installers.storePage.withdraw` | Take the site page of a store back from its installer. A person only. | ✓ | ✓ |  |  |  |  |  |  |  |  |  |  |  |
| `installers.supplierInvoice.check` | Check an installer invoice (E12 AC7, P-05, P-07): checked when it matches the CEO-approved quote of the same installer and the visit is done; or disputed with a note. | ✓ | ✓ |  |  | ✓ |  |  |  |  |  |  |  |  |
| `installers.supplierInvoice.confirm` | Confirm an installer invoice an AI agent proposed (a person only, never an agent). | ✓ | ✓ |  |  | ✓ |  |  |  |  |  |  |  |  |
| `installers.supplierInvoice.record` | Record an installer's invoice for a job (E12 AC7): number, date, amount in its currency and in EUR with the rate. A person's entry is confirmed at once; an AI agent's waits for a person. | ✓ | ✓ |  |  | ✓ |  |  |  |  |  |  |  | ✓ |
| `installers.supplierInvoice.reject` | Refuse an installer invoice an AI agent proposed, with a reason: it is archived. An AI agent never does; nothing is deleted. | ✓ | ✓ |  |  | ✓ |  |  |  |  |  |  |  |  |
| `installers.supplierInvoice.requestPayment` | Record the payment request of a checked installer invoice with its DingTalk OA reference (E12 AC7). | ✓ | ✓ |  |  | ✓ |  |  |  |  |  |  |  |  |
| `installers.terms.read` | I1: each installer's terms and its open confirmed invoices against the credit limit and the payment days. | ✓ | ✓ |  |  | ✓ | ✓ | ✓ |  |  |  |  |  |  |
| `installers.terms.record` | I1: record the terms agreed with an installer (credit limit, payment days, advance, cancellation, standby), with the source; the terms before are archived. | ✓ |  |  |  | ✓ |  |  |  |  |  |  |  |  |
| `installers.visitFile.send` | An installer sends a photo or paper of the visit; a person confirms it (D-46). |  |  |  |  |  |  |  |  |  | ✓ |  |  |  |
| `installers.visitFile.takeBack` | An installer takes back a file it sent, until it is confirmed. |  |  |  |  |  |  |  |  |  | ✓ |  |  |  |
| `intake.conditionalStart.authorise` | Authorise Delivery to start before acceptance, naming the missing items and a deadline (SOP-DEL-01 §9) |  |  |  |  |  |  | ✓ |  |  |  |  |  |  |
| `intake.conditions.expire` | Mark intake conditions past their deadline as expired, for the alert to Sales owner and Delivery Director (E2 AC3) |  |  |  |  |  |  |  |  |  |  |  | ✓ |  |
| `intake.dispute.decide` | Decide an intake dispute: uphold the return, or overturn it so the Delivery Director reviews the card again (SOP-DEL-01 §9) |  |  |  |  |  |  | ✓ |  |  |  |  |  |  |
| `intake.dispute.raise` | Dispute a Returned intake decision: the sponsor decides within 2 working days; work does not start meanwhile (SOP-DEL-01 §9) |  |  | ✓ |  |  |  |  |  |  |  |  |  |  |
| `intake.handover.setNeeded` | Switch the handover off or on for a client's whole market, with a reason; a person only (D-71) | ✓ |  |  |  |  |  | ✓ |  |  |  |  |  |  |
| `intake.handoverCard.read` | See a project's current Handover Card: status, package, items, gaps, decision and conditions (E2) | ✓ | ✓ | ✓ |  |  | ✓ | ✓ |  |  |  |  |  |  |
| `intake.handoverCard.save` | Save the Handover Card draft of a project: Annex B content and the §6 items it covers (SOP-DEL-01 §5 step 2) | ✓ |  | ✓ |  |  |  |  |  |  |  |  |  |  |
| `intake.handoverCard.submit` | Submit the Handover Card for intake review; refused while a §6 item is missing (SOP-DEL-01 §5 step 3) | ✓ |  | ✓ |  |  |  |  |  |  |  |  |  |  |
| `intake.handoverNeeded.read` | See whether a project's market uses the handover (D-71) | ✓ | ✓ | ✓ |  |  | ✓ | ✓ |  |  |  |  |  |  |
| `intake.register.read` | Intake Register: each project's submissions, decision, working days to acceptance and returns (SOP-DEL-01 §12) | ✓ |  |  |  |  | ✓ | ✓ |  |  |  |  |  |  |
| `intake.restrictedNote.add` | Record a restricted note (group F: verbal commitment, concession, relationship, history) on a project; only its Sales owner, its PM, a director or the sponsor, whatever the role (D-28) | ✓ | ✓ | ✓ |  |  |  | ✓ |  |  |  |  |  |  |
| `intake.restrictedNote.archive` | Archive an obsolete restricted note; notes are never edited (D-28) | ✓ | ✓ | ✓ |  |  |  | ✓ |  |  |  |  |  |  |
| `intake.restrictedNotes.read` | Read a project's restricted notes; only its Sales owner, its PM, a director or the sponsor (D-28). Never copy them into the card, a comment or anything a client may see. | ✓ | ✓ | ✓ |  |  |  | ✓ |  |  |  |  |  |  |
| `intake.review.decide` | Record the intake review decision: accepted, accepted with conditions or returned (SOP-DEL-01 §8) | ✓ |  |  |  |  |  |  |  |  |  |  |  |  |
| `knowledge.article.archive` | Take an article out of the wiki, with the reason; its history stays (D-96). | ✓ | ✓ |  | ✓ |  |  |  |  |  |  |  |  |  |
| `knowledge.article.read` | Read a wiki article, where its links lead, what links to it, and its versions (D-96). | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  |  |  |  | ✓ |
| `knowledge.article.save` | Write or change a wiki article; every save is a version. An AI agent proposes it with work.proposal.create (D-96). | ✓ | ✓ |  | ✓ |  |  |  |  |  |  |  |  |  |
| `knowledge.articles.read` | Find wiki articles by words of the title or the text, and the ones still to be written (D-96). | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  |  |  |  | ✓ |
| `knowledge.picture.add` | Add a picture (JPEG, PNG) to show in wiki articles; a person only (D-96). | ✓ | ✓ |  | ✓ |  |  |  |  |  |  |  |  |  |
| `knowledge.picture.read` | See a picture of a wiki article (D-96). | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  |  |  |  |  |
| `lifecycle.calibration.complete` | Record that a store, or one part of a large site, was calibrated, with the result; not before the DPIA is approved (D-34 C2, D-98). | ✓ | ✓ |  | ✓ |  |  |  |  |  |  |  |  |  |
| `lifecycle.calibration.openAccess` | Record from when and for how many hours the client opens access for the calibration (48 by default), needed where the client approves calibrations (D-98); not before the DPIA is approved (D-34 C2). | ✓ | ✓ |  | ✓ |  |  |  |  |  |  |  |  |  |
| `lifecycle.calibration.request` | Record that the calibration of a store was asked for, with the message (R10). | ✓ | ✓ |  | ✓ |  |  |  |  |  |  |  |  |  |
| `lifecycle.calibration.withdraw` | Withdraw a calibration request that will not go on, with the reason. | ✓ | ✓ |  | ✓ |  |  |  |  |  |  |  |  |  |
| `lifecycle.calibrationGaps.read` | For the hourly alert run: stores installed with a DPIA and not calibrated (R50), or not 7 days after installation (R3), asked for without a DPIA (R10), access about to end (R11). |  |  |  |  |  |  |  |  |  |  |  | ✓ |  |
| `lifecycle.calibrationQueue.read` | See the stores waiting for their calibration and what each waits for. | ✓ | ✓ |  | ✓ |  | ✓ | ✓ |  |  |  |  |  |  |
| `lifecycle.formRechecks.read` | For the hourly alert run: what changed on the stores' forms after they were accepted, and the go/no-go it takes back (R43, D-37). |  |  |  |  |  |  |  |  |  |  |  | ✓ |  |
| `lifecycle.formReminders.read` | For the hourly alert run: what the market still owes on the stores' forms: not started, incomplete at D−20, a promise past its date, a returned form not corrected (R34, R35, R38, R39, D-37). |  |  |  |  |  |  |  |  |  |  |  | ✓ |  |
| `lifecycle.gateTemplate.archive` | Archive a gate template; its projects fall back to the next scope (D-32) | ✓ |  |  |  |  |  | ✓ |  |  |  |  |  |  |
| `lifecycle.gateTemplate.save` | Create or replace the gate template of a scope: base, client, programme, country (D-32) | ✓ |  |  |  |  |  | ✓ |  |  |  |  |  |  |
| `lifecycle.gateTemplates.read` | See the gate templates and their scopes (D-32) | ✓ | ✓ |  |  |  | ✓ | ✓ |  |  |  |  |  |  |
| `lifecycle.goNoGo.reopen` | Take a recorded go/no-go back from D−2 because a readiness item no longer holds (R43, D-37); the system only, a person records it again. |  |  |  |  |  |  |  |  |  |  |  | ✓ |  |
| `lifecycle.installation.agree` | Record that the planned installation date is agreed with the market (R8, D-44 (4)); a new planned date clears it. | ✓ | ✓ |  |  |  |  |  |  |  |  |  |  |  |
| `lifecycle.installation.plan` | Set the planned installation date, only once the site card is complete (SOP-DEL-04 §1) | ✓ | ✓ |  |  |  |  |  |  |  |  |  |  |  |
| `lifecycle.installationPoint.archive` | Archive a numbered sensor point of an active proposal. | ✓ | ✓ |  |  |  |  |  |  |  |  |  |  |  |
| `lifecycle.installationPoint.install` | Record a device installation movement at a proposal point. | ✓ | ✓ |  |  |  |  |  |  |  |  |  |  |  |
| `lifecycle.installationPoint.save` | Save a numbered sensor point of an active proposal. | ✓ | ✓ |  |  |  |  |  |  |  |  |  |  |  |
| `lifecycle.installationPoints.read` | See proposal points, installation movements and platform status. | ✓ | ✓ |  | ✓ |  |  |  |  |  |  |  |  |  |
| `lifecycle.installationSchedule.save` | Save an internal installation schedule for an existing site, or confirm it under SOP-DEL-04. | ✓ | ✓ |  |  |  |  |  |  |  |  |  |  |  |
| `lifecycle.installerReading.confirm` | Confirm a camera an installer read at a point; it is then installed there (D-83). | ✓ | ✓ |  |  |  |  |  |  |  |  |  |  |  |
| `lifecycle.installerReading.refuse` | Refuse a camera an installer read at a point, with the reason (D-83). | ✓ | ✓ |  |  |  |  |  |  |  |  |  |  |  |
| `lifecycle.installerReadings.read` | See the camera labels an installer read at the points of a store, not settled yet (D-83). | ✓ | ✓ |  | ✓ |  |  |  |  |  |  |  |  |  |
| `lifecycle.programmeTracker.read` | The programme tracker (E11 AC3): every project with stage, planned installation, readiness and gates, by client, programme or country | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  |  |  |  | ✓ |
| `lifecycle.publicHolidays.read` | Public holidays on weekdays in the given countries, for planning installations (E3). | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  |  |  |  |  |
| `lifecycle.readinessGaps.read` | For the hourly alert run: every active project, flagged when installation is within the readiness window and readiness is not confirmed (R9), or is 20 working days away or closer and readiness is not confirmed (R32, D-47), or has D−2 checklist items without evidence (R31, D-34 C3). |  |  |  |  |  |  |  |  |  |  |  | ✓ |  |
| `lifecycle.siteCalibration.read` | See a store's calibrations and whether its DPIA allows one. | ✓ | ✓ |  | ✓ |  | ✓ | ✓ |  |  |  |  |  |  |
| `lifecycle.siteLifecycle.read` | See a project's steps, gates, installation plan and readiness (E3) | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  |  |  |  | ✓ |
| `lifecycle.step.correct` | Correct the date or the proof of a recorded step, with a reason; the old record stays in the history (D-92). An AI agent only proposes it. | ✓ | ✓ |  |  |  |  |  |  |  |  |  |  |  |
| `lifecycle.step.record` | Record a step reached on a project — base step or gate — with date and evidence (E3 AC1) | ✓ | ✓ | ✓ |  |  |  |  |  |  |  |  |  |  |
| `lifecycle.stockCheck.read` | For the hourly alert run (R44, D-59): the stores 10 working days or closer to their installation, with what is short after store and installer stock. |  |  |  |  |  |  |  |  |  |  |  | ✓ |  |
| `lifecycle.storeFact.record` | Record what a source states about a store (sensors or installation date) when it differs from OCS: the value is then "to confirm" (D-85). It changes no value; an AI agent may record it. | ✓ | ✓ | ✓ |  |  |  |  |  |  |  |  |  | ✓ |
| `lifecycle.storeFact.settle` | Settle which of the stated values of a store is valid, with the reason (D-85). A person only; the statements stay on record. | ✓ | ✓ |  |  |  |  |  |  |  |  |  |  |  |
| `lifecycle.storeFacts.read` | See the values sources state about a store beside the one OCS uses (D-85). | ✓ | ✓ | ✓ | ✓ |  | ✓ | ✓ |  |  |  |  |  | ✓ |
| `lifecycle.visitNotice.read` | The letter that tells a store when and where the installation team comes (SOP-DEL-03 §3, R57). It names the confirmed crew (D-101), never to an AI agent. A person addresses and sends it from the own mailbox; OCS never does. | ✓ | ✓ |  |  |  |  |  |  |  |  |  |  |  |
| `lifecycle.weeklyReport.read` | Friday weekly report per client (E11 AC1, D-44): the client's projects that changed in one week — steps recorded and planned installation dates set or moved | ✓ | ✓ | ✓ |  | ✓ | ✓ | ✓ |  |  |  |  |  |  |
| `notifications.dingtalk.link` | Link a staff member to their DingTalk account for work notices, or end the link (E9 AC1). Staff only; one live link per DingTalk account; never deleted. | ✓ |  |  |  |  |  |  | ✓ |  |  |  |  |  |
| `notifications.dingtalkLinks.read` | Every active staff member and their DingTalk link, for the admin screen (E9 AC1). | ✓ |  |  |  |  |  |  | ✓ |  |  |  |  |  |
| `notifications.dueToday.read` | Open actions due on a day, grouped by staff owner with a DingTalk link (E9 AC1, ETA due). The notice worker only. |  |  |  |  |  |  |  |  |  |  |  | ✓ |  |
| `notifications.noticeFor.read` | The DingTalk work notice for a new action or alert (E9 AC1): the owner's DingTalk id, text and link. The notice worker only. |  |  |  |  |  |  |  |  |  |  |  | ✓ |  |
| `org.calibrationApproval.set` | Set whether a client approves every calibration in its own system before it starts (D-98); large sites (L) never wait for it. | ✓ |  |  |  |  |  |  |  |  |  |  |  |  |
| `org.client.create` | Create a client (top of the SOP-DEL-02 hierarchy) | ✓ |  |  |  |  |  |  | ✓ |  |  |  |  |  |
| `org.client.list` | See the clients the signed-in person may see: short code and name (E1) | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  |  |  |  | ✓ |
| `org.client.setArchived` | Archive a client with its stores when none of them is open, or restore it, with a reason; a person only (D-106) | ✓ |  |  |  |  |  |  |  |  |  |  |  |  |
| `org.complianceScope.set` | Set whether a client agrees DPIA and LPA per store or once per country (D-45); per country, a country record covers every store. | ✓ |  |  |  |  |  |  |  |  |  |  |  |  |
| `org.partner.assign` | Assign a partner to a client under the next Partner letter | ✓ | ✓ |  |  |  |  |  | ✓ |  |  |  |  |  |
| `org.partner.create` | Register a partner company (real name, staff only) | ✓ |  |  |  |  |  |  | ✓ |  |  |  |  |  |
| `org.partner.labels` | See a client's partners as Partner A/B/C (no real names) | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  |  |  |  |
| `org.partner.list` | See partners with real names and their client letters (staff) | ✓ | ✓ |  |  |  |  |  | ✓ |  |  |  |  |  |
| `org.partner.setCountries` | Record the countries an installer works in beside its own, ISO 3166-1 codes (staff only) | ✓ | ✓ |  |  |  |  |  | ✓ |  |  |  |  |  |
| `org.partner.setLanguages` | Record the languages an installer's team works in on site, ISO 639-1 codes (staff only, D-58 I5) | ✓ | ✓ |  |  |  |  |  | ✓ |  |  |  |  |  |
| `org.programme.create` | Create a programme under a client (optional level, SOP-DEL-02 §3) | ✓ |  |  |  |  |  |  | ✓ |  |  |  |  |  |
| `org.programme.list` | See a client's programmes, to place a store in one (SOP-DEL-02 §3) | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  |  |  |  |  |
| `org.site.changeStandard` | Change a site's standard L ↔ S (D-25) | ✓ | ✓ |  |  |  |  |  | ✓ |  |  |  |  |  |
| `org.site.create` | Create a project/site; generates its Project ID | ✓ |  |  |  |  |  |  | ✓ |  |  |  |  |  |
| `org.site.list` | See the projects/sites the signed-in person may see, with Project ID, city and standard (E1) | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  |  |  |  | ✓ |
| `org.site.setDeviceAlerts` | Link a project to its mall on the device platform and switch its offline alerts on or off (E4); the system links a store whose name the platform has exactly, alerts off (Vlad, 24 Dec) | ✓ | ✓ |  |  |  |  |  |  |  |  |  | ✓ |  |
| `org.site.setStatus` | Put a store on hold, close it (with a reason) or open it again (D-69) | ✓ | ✓ |  |  |  |  |  |  |  |  |  |  |  |
| `org.systemAccess.extend` | I6: record the new end date of a role in a client's system. | ✓ | ✓ |  |  |  |  |  | ✓ |  |  |  |  |  |
| `org.systemAccess.read` | I6: the register of our roles in the clients' systems: expiring within 7 days, expired, or held by somebody who left first (R45). | ✓ | ✓ |  |  |  |  |  | ✓ |  |  |  | ✓ |  |
| `org.systemAccess.record` | I6: record who of us holds which role in a client's system, from when and until when. Never a password or token. | ✓ | ✓ |  |  |  |  |  | ✓ |  |  |  |  |  |
| `org.systemAccess.revoke` | I6: record that a role in a client's system was given back; the entry stays. | ✓ | ✓ |  |  |  |  |  | ✓ |  |  |  |  |  |
| `quotations.config.save` | Set a client's quotation settings for one country: currency, hourly rate, tax mode (reverse charge or DDP with local VAT), seller, buyer, bank details, terms and number prefix. Replaces the active settings. Finance may save a corrected version (D-51). | ✓ |  |  |  | ✓ |  | ✓ |  |  |  |  |  |  |
| `quotations.list.read` | The client quotations drafted in OCS (E15): number, title, date, total, stores, draft or sent, who recorded it as sent and when. Internal only. | ✓ | ✓ | ✓ |  | ✓ |  | ✓ |  |  |  |  |  | ✓ |
| `quotations.price.save` | Set a sensor model's unit price for a client in one currency; replaces the active price. Finance may save a corrected price (D-51). | ✓ |  |  |  | ✓ |  | ✓ |  |  |  |  |  |  |
| `quotations.proposal.read` | A store's proposal (D-43): the active version's devices (model × count, sensors counted as in the time standard) and reference, and the earlier versions. | ✓ | ✓ | ✓ |  | ✓ | ✓ | ✓ |  |  |  |  |  | ✓ |
| `quotations.proposal.save` | Record or revise a store's proposal (D-43): the planned devices (model × count) and the proposal reference. A revision becomes the new version; the previous one is archived, never deleted. The quotation draft reads the active version. | ✓ | ✓ | ✓ |  |  |  |  |  |  |  |  |  |  |
| `quotations.quotation.archive` | Archive a wrong quotation draft, with a reason; never one recorded as sent. Its number is not used again. | ✓ | ✓ | ✓ |  |  |  |  |  |  |  |  |  |  |
| `quotations.quotation.draft` | Draft a client quotation for a batch of stores: sensors (model price × count) and installation (hours × rate) as separate lines; hours by the time standard (partial N + 2, full 2N + 2 per store), an override needs a reason; tax by the country's settings. A draft only; a person sends it. | ✓ | ✓ | ✓ |  |  |  |  |  |  |  |  |  |  |
| `quotations.quotation.markSent` | Record that a person sent the quotation to the client outside OCS (who and when). OCS never sends; an AI agent may not record it. | ✓ | ✓ | ✓ |  |  |  |  |  |  |  |  |  |  |
| `quotations.quotation.read` | One client quotation as its document shows it (E15 AC3): seller, buyer, stores, lines, tax, total, terms, bank details; and, for staff only, the quoted hours against the time standard. | ✓ | ✓ | ✓ |  | ✓ |  | ✓ |  |  |  |  |  | ✓ |
| `quotations.settings.read` | A client's quotation settings (E15 AC1, D-40): the active settings per country (currency, hourly rate, tax mode and VAT, seller, buyer, bank, terms, number prefix) and the active model prices. Finance reads them to check invoices (D-51). | ✓ | ✓ | ✓ |  | ✓ |  | ✓ |  |  |  |  |  |  |
| `quotations.sitePricing.save` | D-63: set a store's own pricing — hourly rate, hours, devices — planned, or as installed for billing after installation; a reason is required, the previous version is archived. | ✓ | ✓ |  |  | ✓ |  | ✓ |  |  |  |  |  |  |
| `quotations.storeAmounts.read` | D-62: for the stores a client PO covers, each store's amount by the client's price list and the time standard, and the sent quotations covering it, to compare with the PO. The system reads it for the hourly R41 check (PO exceeded). | ✓ | ✓ | ✓ |  | ✓ |  | ✓ |  |  |  |  | ✓ | ✓ |
| `shipments.alerts.read` | For the hourly alert run: confirmed shipments not received 3 days after the ETA (R2) or held in customs (R28), with the stores they serve. |  |  |  |  |  |  |  |  |  |  |  | ✓ |  |
| `shipments.codes.check` | See what scanned or typed codes are by the factory list, before saving them (D-77). | ✓ | ✓ |  |  |  |  |  |  |  |  |  |  | ✓ |
| `shipments.device.recordMovement` | Record where a device goes and why (E14): from the SN on its label or its device ID — warehouse in, shipment, installer issue, installation, replacement, return. | ✓ | ✓ |  |  |  |  |  |  |  |  |  |  |  |
| `shipments.deviceCheck.read` | See where the device list in OCS, the device platform and the arrived shipments do not agree, per store (E4 AC3). | ✓ | ✓ |  |  |  | ✓ | ✓ |  |  |  |  |  | ✓ |
| `shipments.deviceCode.import` | Import device IDs with their serial numbers (E14): a factory list or manual entry. A device ID already linked to another SN is reported, never overwritten. The system loads the platform's list once a day (D-86). | ✓ | ✓ |  |  |  |  |  |  |  |  |  | ✓ |  |
| `shipments.shipment.confirm` | Confirm a proposed shipment (a person only, never an AI agent); the declared value must be set, the codes of the devices may follow (E14 AC1, AC2, D-80). | ✓ | ✓ |  |  |  |  |  |  |  |  |  |  |  |
| `shipments.shipment.confirmArrival` | Confirm that a shipment arrived, with the day (a person only); clears R2 and is not overwritten by carrier updates. | ✓ | ✓ |  |  |  |  |  |  |  |  |  |  |  |
| `shipments.shipment.propose` | Propose a shipment for one store or a batch (E14 AC1): carrier, AWB, declared value, consignee (never a departed staff member), the stores and devices by SN. Every new shipment is a proposal until a person confirms it (AC2). | ✓ | ✓ |  |  |  |  |  |  |  |  |  |  | ✓ |
| `shipments.shipment.recordTracking` | Apply a carrier tracking update (status and ETA) to a shipment by AWB, automatically (E14 AC2); idempotent by the update key. |  |  |  |  |  |  |  |  |  |  |  | ✓ |  |
| `shipments.shipment.reject` | Refuse a proposed shipment, with a reason: it is archived with its devices, which are free for another one. An AI agent never does; nothing is deleted. | ✓ | ✓ |  |  |  |  |  |  |  |  |  |  |  |
| `shipments.shipment.setDevices` | Set the devices of a shipment, one list for all its stores or the list of one store, before or after its confirmation, from scanned serial numbers matched with the factory list (D-77, D-80, D-81). | ✓ | ✓ |  |  |  |  |  |  |  |  |  |  |  |
| `shipments.shipment.setStores` | Set the stores a shipment serves, until it is confirmed (E14 AC1, D-81). | ✓ | ✓ |  |  |  |  |  |  |  |  |  |  |  |
| `shipments.shipmentList.read` | The shipments list (E14, staff): carrier, AWB, status, ETA, delivered day, customs issue, declared value, consignee, whether confirmed, and the stores and devices it serves; open shipments first. | ✓ | ✓ |  |  | ✓ | ✓ | ✓ | ✓ |  |  |  |  | ✓ |
| `shipments.tracked.read` | For the tracking job: the open shipments of a carrier it asks for (E14 AC2). |  |  |  |  |  |  |  |  |  |  |  | ✓ |  |
| `tickets.message.claim` | Take the next ticket comment to send, once (system only, D-65 (3)) |  |  |  |  |  |  |  |  |  |  |  | ✓ |  |
| `tickets.message.finish` | Record whether a ticket comment arrived; a person settles an unclear one (D-65 (3)) | ✓ | ✓ |  |  |  |  |  |  |  |  |  | ✓ |  |
| `tickets.message.list` | The comments OCS sent to a ticket and who wrote them (staff, D-65 (3)) | ✓ | ✓ | ✓ | ✓ |  |  | ✓ |  |  |  |  |  |  |
| `tickets.message.send` | Send a comment to a platform ticket; the client reads it. A person only (D-65 (3)) | ✓ | ✓ |  |  |  |  |  |  |  |  |  |  |  |
| `tickets.platform.autoLink` | Link new tickets the way people linked the same account, store or device before (system only, D-65) |  |  |  |  |  |  |  |  |  |  |  | ✓ |  |
| `tickets.platform.linkTicket` | Link a ticket to a project, or to a country of a client (E6 AC7, D-65) | ✓ | ✓ |  |  |  |  |  |  |  |  |  |  |  |
| `tickets.platform.list` | The tickets of the ticket centre with their links and the time of the last good read (staff, E6 AC7) | ✓ | ✓ | ✓ | ✓ |  |  | ✓ |  |  |  |  |  | ✓ |
| `tickets.platform.recordSyncFailure` | Record that the ticket centre could not be read, so the screen says the tickets are old (system only, D-65) |  |  |  |  |  |  |  |  |  |  |  | ✓ |  |
| `tickets.platform.syncTickets` | Take over one complete read of the platform team's ticket centre (system only, E6 AC7, D-65). Never changes which client or project a ticket is linked to. |  |  |  |  |  |  |  |  |  |  |  | ✓ |  |
| `tickets.platform.unlinkTicket` | Archive a wrong ticket link (D-65) | ✓ | ✓ |  |  |  |  |  |  |  |  |  |  |  |
| `work.action.complete` | Mark an action done (its owner, or a director or PM) | ✓ | ✓ | ✓ | ✓ |  |  | ✓ |  |  |  |  |  |  |
| `work.action.create` | Create an action with one owner and a due date (SOP-DEL-03) | ✓ | ✓ | ✓ | ✓ |  |  | ✓ |  |  |  |  |  |  |
| `work.action.list` | See open actions by project or owner | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  |  |  |  | ✓ |
| `work.action.setNextStep` | Choose which open action is a store's next step (D-69) | ✓ | ✓ |  |  |  |  |  |  |  |  |  |  |  |
| `work.alert.raise` | Raise an automatic alert (e.g. R15 device offline) as an internal action owned by the project's PM or a named owner (system only) |  |  |  |  |  |  |  |  |  |  |  | ✓ |  |
| `work.alert.resolve` | Withdraw the open actions of alerts that cleared, e.g. a device back online (system only) |  |  |  |  |  |  |  |  |  |  |  | ✓ |  |
| `work.comment.add` | Comment on a project, @mentioning staff (E5 AC2) | ✓ | ✓ | ✓ | ✓ | ✓ |  | ✓ |  |  |  |  |  |  |
| `work.comment.toAction` | Turn a comment into an action with an owner and a due date (E5 AC2) | ✓ | ✓ |  |  |  |  |  |  |  |  |  |  |  |
| `work.companyFeed.read` | A company's feed (D-57 (1)): the latest updates of all its projects, by country; clients: own company, client-visible items only | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  |  |  |  |
| `work.confirmation.list` | List the records waiting for a person to confirm, with their client and store, or those decided in the last seven days; each kind only for roles that may confirm it (issue 295, D-69) | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  |  |  |  |  |
| `work.decision.decide` | Answer a decision request: one of its options or another answer, with the reason (I12). Only the person it was put to; never an AI agent. | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  |  |  |  |  |
| `work.decision.list` | Decision requests: open ones by due date with the overdue marked, then the decided ones (I12). Staff only. | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  |  |  |  |  |
| `work.decision.open` | Ask for a decision (I12, D-58): the question, its options, who decides and by when; for the company, a client or a store. Internal. | ✓ | ✓ | ✓ | ✓ | ✓ |  |  |  |  |  |  |  |  |
| `work.decision.withdraw` | Withdraw a decision request that is no longer needed, with a reason: who asked, or a director (I12). | ✓ | ✓ | ✓ | ✓ | ✓ |  |  |  |  |  |  |  |  |
| `work.feed.list` | A project's feed, source on every item (E5 AC4); clients: own client-visible items only | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  |  |  | ✓ |
| `work.feedItem.hide` | Hide a feed item from the client (D-57 (3)): the client sees the project feed; staff can hide any client-visible item. | ✓ | ✓ | ✓ |  |  |  | ✓ |  |  |  |  |  |  |
| `work.feedItem.unhide` | Show a hidden feed item to the client again (D-57 (3)); the hide is kept in the history. | ✓ | ✓ | ✓ |  |  |  | ✓ |  |  |  |  |  |  |
| `work.leaver.flag` | Flag a staff member as leaving (D-34 C8): the leaving date, the successor and a handover note. R26 and R33 read the flag; a mistaken flag is withdrawn, never deleted. | ✓ |  |  |  |  |  |  |  |  |  |  |  |  |
| `work.leaver.withdraw` | Withdraw a leaving flag set by mistake (D-34 C8); what was already moved to the successor stays there. | ✓ |  |  |  |  |  |  |  |  |  |  |  |  |
| `work.leaverItems.read` | For the hourly alert run: the open actions, cases and work items still owned by a person flagged as leaving, per store (R33, D-34 C8). |  |  |  |  |  |  |  |  |  |  |  | ✓ |  |
| `work.leavers.read` | The people flagged as leaving: date, successor, handover note and how many actions, stores, cases and work items they still own (D-34 C8, E13 AC3). | ✓ |  |  |  |  |  |  |  |  |  |  |  |  |
| `work.note.archive` | Archive a project note (D-57 (2)); its history stays for staff. | ✓ | ✓ | ✓ |  |  |  | ✓ |  |  |  |  |  |  |
| `work.note.save` | Add or edit a project note (D-57 (2)): current information on a project, every save kept and shown in the feed; internal unless marked for the client. | ✓ | ✓ | ✓ |  |  |  | ✓ |  |  |  |  |  |  |
| `work.openFields.read` | What is not filled in, for one store or a client's market, in one call: the empty questions of its forms and the records it lacks (plan, dates, steps, PO, quotation, invoice, DPIA, installer quote, shipment, devices) or that wait for a person to confirm, each with its format, whether it is required, the tool that takes it and the proposals that already wait. Read it before you go through a letter or a file. | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  |  |  |  | ✓ |
| `work.owner.transfer` | Move everything a leaver owns to the successor in one audited step (D-34 C8): their open actions, the active sites where they are the PM, and their open cases and work items (E13 AC3), with the handover note. | ✓ |  |  |  |  |  |  |  |  |  |  |  |  |
| `work.projectNotes.read` | A project's notes block with each note's history (D-57 (2)); clients: notes marked for them only, no history | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  |  |  | ✓ |
| `work.proposal.create` | Propose a record for a person to accept (D-58): an AI agent names its source; nothing is live until accepted | ✓ | ✓ | ✓ | ✓ |  |  | ✓ |  |  |  |  |  | ✓ |
| `work.proposal.decide` | Accept, edit then accept, or reject an open proposal; accepting runs its command as you, with your permissions | ✓ | ✓ | ✓ | ✓ |  |  | ✓ |  |  |  |  |  |  |
| `work.proposal.list` | See the open proposals of a store or of all stores, or those decided in the last seven days (D-58, D-69) | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  |  |  |  | ✓ |
| `work.search.run` | Search device SN / MAC and PO / invoice references from the top bar; each kind only for roles that may read it | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  |  |  |  | ✓ |
| `work.site.assignEngineer` | Name the engineer of one or many stores: calibration, devices and data (active staff, not leaving; ids from work.staff.list), or null to take them off; stores that have another engineer are skipped unless replace is true (D-98) | ✓ |  |  |  |  |  |  |  |  |  |  |  |  |
| `work.site.assignPm` | Name the project manager of a store (active staff, not leaving; ids from work.staff.list), or null to leave it without one | ✓ |  |  |  |  |  |  |  |  |  |  |  |  |
| `work.site.assignPmBulk` | Name one project manager for many stores at once (active staff, not leaving); stores that have a PM are skipped unless replace is true | ✓ |  |  |  |  |  |  |  |  |  |  |  |  |
| `work.site.setExtraPm` | Add a project manager beside the main one of one or many stores, or take them off (on: false); they get the same reminders and read the restricted notes (D-89) | ✓ |  |  |  |  |  |  |  |  |  |  |  |  |
| `work.staff.list` | See active staff to @mention or assign (E5 AC2) | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  |  |  |  | ✓ |
| `work.visit.record` | Record a site visit and its action items the same day (SOP-DEL-03 §5.1) | ✓ | ✓ |  | ✓ |  |  |  |  |  |  |  |  |  |
