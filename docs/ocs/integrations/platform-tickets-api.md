# Platform ticket centre ↔ OCS — integration contract (v1.0)

Status: **in force**, 16 Dec 2026, basis D-65 (changes D-52). Replaces the proposal v0.1 (29 Nov): the platform team does not build a dedicated sync API, so OCS uses the API their own website uses.
Facts below were checked by **read-only** calls on 15 Dec 2026. Points marked **unconfirmed** wait for the platform team; nothing that depends on them is switched on.

## 1. What they have

| System | Content | OCS |
|---|---|---|
| European ticket centre | Client tickets of the European platforms | **Connected** |
| Domestic ticket centre | Client tickets in China | Not connected |
| Internal task list (任务管理) | Tasks raised by our own people and by clients, domestic and overseas. Our own tasks stay inside the company, with DingTalk notices | Planned: projects outside China only |

No webhook and no test environment (platform team, 15 Dec). So OCS polls, and tests run against a fake only.

## 2. Access

1. The appkey is exchanged for a token (valid 2 hours), sent as the header `Token`.
2. With that token OCS asks for the list of ticket centres; each comes with its address and its own token (valid 8 hours).
3. Ticket calls go through the platform gateway with three headers: `Token`, `ticket-authorization: Bearer <centre token>`, `Ticket-Server: <centre address>`.

The gateway address and the appkey come from the secret store, never from code, documents, chat or logs. The appkey belongs to Vlad's account, by his decision of 16 Dec: everything OCS writes appears there under his name. OCS therefore records the real author in its own audit and shows it next to the entry. If a new appkey is generated on the platform, the old one stops working and OCS shows the sync as failed until the new one is in the secret store.

## 3. Reading (PR 1)

- `GET …/tickets/ops/list?scope=all&page&pageSize` → `{ records, total, current, size }`. OCS reads all pages every 5 minutes. There is no "changed since" filter.
- Stored: ticket id, title, description, category, priority, status, platform, account, store (id, name, code), device SN, handler, deadline, created / resolved / closed times, reopen count.
- Not used: `title` and `accountId` are always empty (the title is `ticketTitle`, the account is known by name only); `updatedAt` is marked UTC but runs 2 hours ahead, the other times are correct.
- **Never stored as fields: contact name, phone, e-mail.** The adapter drops those fields before anything leaves it. Staff see them on the ticket centre's own site.
- **Free text is stored as written.** If the client writes a name, phone or e-mail into the title or description, OCS reads and stores it unchanged; there is no masking (Vlad, 16 Dec). The ticket list is internal only (RLS), and these texts are never copied into anything client-facing or into DingTalk by OCS.
- Statuses: `UNASSIGNED`, `ASSIGNED`, `PROCESSING`, `PENDING_FEEDBACK`, `RESOLVED`, `CLOSED`, `REOPENED`, `OVERDUE`. Priorities: `P0`–`P3`. Categories: `system_data`, `device_fault`, `api`, `platform_func`, `requirement`, `point_adjust`, `other`. An unknown value is kept as text, so a new status on their side does not stop the sync.
- A failed read changes no ticket. OCS keeps the time of the last good read and the last error, and the screen shows them: old data is never presented as current.
- A ticket missing from a complete read is kept; business records are never deleted.

## 4. Linking to clients and projects (kept in OCS)

The ticket centre knows accounts and its own stores, not OCS Project IDs. The link therefore lives in OCS. It is set in one of three ways (Vlad, 16 Dec):

- **Automatically, from history or when it is unambiguous** (Vlad, 16 Dec: do not ask again for what was already approved):
  - **History first.** An identifier of the ticket — account, store code or device SN — that a person already linked or confirmed for a client (a link that is still active) is linked the same way again, to the same client and the same project or country, without asking.
  - Otherwise, the ticket's store code matches exactly one active store of the client its account is linked to.
  - **The account names the client only** (one account serves many stores): the store comes from the device SN or the store code. Only a ticket with neither follows its account to a store or country, and only when a person linked such a ticket before and that account always went to one place.
  - OCS has no field for the client's own store code, so the code is compared with the Project ID and the store name; a code a person linked once is known from then on.
  - A ticket that ever had a link, an archived one included, is never linked automatically again.
  - Two historical matches that disagree (e.g. the account points to Client A, the device SN to Client B) are not linked automatically: the ticket goes to a person with both candidates shown.
  - An automatic link is audited as made by the system, names the earlier link it followed, and can be archived by a person; an archived link is no longer history.
- **On a new link, the ticket enters the project's feed** (D-57) and a notice reaches the project's PM in OCS. The notice carries the ticket number, title, status and project only — no description, no contact data — and nothing is sent to DingTalk or to the client by this.
- **By an AI proposal**: an agent may propose a client, country or project from context OCS holds (meeting notes, internal notes, earlier tickets). The proposal goes through the normal approval (D-05): a person accepts or rejects it; nothing is linked before that.
- **By a person** directly.

Tickets already in OCS when linking goes live go through the same three ways once.

1. **Client first.** A ticket belongs to one client at most. Without a client it waits in the list of unlinked tickets.
2. **Then country, then project.** A ticket links to any number of countries of that client, and in each country to a project or to the country as a whole.
3. **Many to many.** One ticket may concern several projects; one project may have many tickets.
4. The database refuses a link whose client differs from the ticket's client.
5. A sync never changes or removes a link. A wrong link is archived, not deleted.

## 5. Writing (PR 3)

**The client sees ticket messages.** Vlad, 16 Dec: this is accepted; internal discussion stays in DingTalk, tickets carry only updates a client may read.

- **Comment:** `POST …/tickets/ops/{ticketId}/messages`. The client is told by the platform only when the ticket is completed, through WeChat if they subscribed; internal hand-overs are not visible to them (platform team, 16 Dec).
- **Create:** a person creates an internal task in the task list, never a ticket in the ticket centre. The API route is **unconfirmed**: the platform team advised against creating through the API on 15 Dec.
- A person writes or edits the text, sees a preview saying that the client will see it, and presses Send. Never automatic, never triggered by a sync, a rule or an AI agent (CLAUDE.md §3 rule 4).
- Never in a ticket: prices, PO or invoice data, installer names, client contact details, passwords (CLAUDE.md §3 rules 5–7). Existing OCS case comments are never copied to a ticket by themselves.
- A send is recorded before the call and is not repeated after an unclear answer: a person checks the ticket first, so a client never gets the same message twice.
- Status, handler and deadline are changed on the ticket centre's site, not from OCS.

- The comment is stored in OCS first (`platform_ticket_message`: queued → sending → sent, failed or unclear). OCS refuses one with an installer's name, a price or an e-mail address, and the same words twice on one ticket.
- The request body of the comment call is **unconfirmed**: there is no test environment and a trial would reach a client, so sending stays off until the format is known.

## 6. Open questions for the platform team

1. May OCS create tasks in the task list through the API, by which route and with which required fields? If not, why?
2. What is the request body of `POST …/tickets/ops/{ticketId}/messages`, and what does a good answer look like?
