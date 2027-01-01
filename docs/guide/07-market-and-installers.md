# 7. The market and the installers

[Contents](user-guide.md) · Next: [Reports and knowledge](08-reports.md)

## 7.1 Market Input

The store's forms: site data (Market Input or the Site Information Card of the client pack, CIP-S or CIP-L), readiness checklist, acceptance form, our own installation day checklist.

![Market Input of a store](img/store-form.jpg)

![The Site Information Card of a standard store](img/store-card.jpg)

The line on top says how many required questions are answered. Missing ones come first. An answer saves when you leave the field; the one before stays in the history. **TBC** is an answer that must still be settled.

**Four ways to fill it**

| Way | How |
|---|---|
| By hand | Type what the market wrote |
| AI suggestions | Your assistant reads a mail or file and suggests answers with their source. **Accept**, **Reject** (with a reason), or **Accept all N** |
| Excel | **Excel file of all stores** → send it yourself → **Load a filled Excel file** shows each change next to the answer now → **Save the ticked answers**. An answer changed in OCS after the file was made is not ticked |
| Link for the market | *Not open yet*, see 7.3 |

**A checklist item** takes one of:

| State | Needs | Holds the go/no-go? |
|---|---|---|
| **In place** | Evidence: who confirmed it and where. A photo from the market counts once confirmed | No |
| **Will be done later**, blocking | A date | Yes |
| **Will be done later**, does not block | A date, and a Vionvision PM who agrees (**Agree: does not block**) | No |
| **Not applicable** | A reason | No |
| **Not yet**, or in place without evidence | | Yes, if required |

**Set up item** (director, sponsor) switches an item off, or makes it required or optional: for this store, for the client in this country, or for the whole client, with a reason.

**Installation day checklist**: 14 items a PM answers while the crew works. It is ours only and holds no step back.

## 7.2 Submission and review

When the market has submitted, a PM or director opens the form: **Accept the form**, or **Return to the market** with what to fix per question. OCS sends no message: tell the market.

| Condition | What happens |
|---|---|
| An answer changes after submission | You must give a reason, the market may. The form shows **Changed — review needed** |
| The change touches the date, readiness, the visit or the network | Listed under **Changed since it was accepted**; action for the PM (R43) |
| Not started 3 working days after the link | Action for the PM (R34) |
| Required answers missing 20 working days before the installation | Action (R35) |
| Something promised for a day did not come | Action (R38) |
| Returned and not submitted again within 2 working days | Action (R39) |
| **Comment to the market** | The client reads it: nothing internal, no partner name |

Each submission is a revision (R1, R2…) with **Excel file** and **Print or PDF** as it was.

## 7.3 The market's own page — not open yet

Built, and closed until the server is ready for outside people (D-102). Then a PM or director issues one link per client and country with a last day and the client's e-mail domains (only people with such an address can sign in, so a forwarded link opens nothing for others), copies it (it is shown once) and sends it. People of the market sign in with their work e-mail and a one-time code, answer for all their stores, add photos and files (checked for viruses first, then **Confirm** by you), submit, and may propose a store: under **Decisions** you **Check the store** → **Create the store** or **Refuse** with a reason they read. The list shows first what the market has to do: returned stores, then the open ones by date. A form opens section by section; a section says how many required answers are missing and where you left a comment. **Sign out** ends the visit in that browser only. **Revoke the link** closes it at once. The page also shows the market's IT what the store firewall must let out, once a director or PM has chosen the list under **Admin → Network** (9.6). When you confirm the crew an installer named, the market sees who comes: names, phones and vehicles, until the visit is closed. It never sees the installer company.

## 7.4 Installer jobs

Store → **Devices and network → Installers**:

![Two quotes to compare](img/store-installers.jpg)

1. **New installer job**: scope, sensors, version of the statement of work.
2. **Add a quote** per installer, line by line. Quotes stand cheapest first in EUR.
3. **CEO approval of the chosen quote**: the quote, the approval reference, the day.
4. **Move the job on**: **Scheduled** with a date; after the visit **Done**, **Attended — site not ready** (say what was missing) or **Cancelled**.
5. **Record an invoice** → **Check against the approved quote** → **Record payment request** with the DingTalk OA reference.

| Condition | What happens |
|---|---|
| Fewer than two comparable quotes | The approval needs a **Reason** (P-12) |
| A quote is not confirmed | It cannot be chosen |
| A quote is over 20 % above the average per sensor (at least 3 to compare) | Action for the PM (R29) |
| The invoice is from another installer, the visit is not **Done**, or it is more than 10 % above the quote | The check does not pass and says why. **Dispute** with a note, or record a change |
| An approved quote is above the client's price | Action (R27) |
| An installer's invoice, and no client PO | Action: get the PO before paying (R25) |

**Changes outside the quote**: an extra day, visit or cancellation. **Record a change**; a director or the sponsor picks **Who pays** and presses **Approve** or **Refuse** with a note.

![An invoice to check and a change that waits](img/store-installers-done.jpg)

## 7.5 The page you give the installer

**Site page for the installer**: store, date, devices, site answers, what the store prepares, the firewall addresses of this client. Always in English, without prices, names or contacts. It says what is still unanswered. If no firewall list is chosen for the client in this country, choose it right there: **Use this list** sets it for all the client's stores in the country. **Print / save as PDF** and send it yourself.

Once installers have access, **Show to the installer** puts the same page into its cabinet. Read it first: the answers are the market's own words and may hold a name or a phone number. If an answer changes later, the page says so and **Show the changes** replaces what the installer sees; **Take back** ends it. The firewall addresses are always the current ones, the same your client's market sees.

![Site page for the installer](img/site-page.jpg)

## 7.6 Installers in OCS — not open yet

Built, and closed until the security review: until then OCS creates no invitation (**Admin → Partners → Invite a person of an installer**). An installer will see only the jobs of its own company. The next visit stands first. Each job opens on its own page with four parts: **Store** (the site page you showed, until the work is done), **People** (who comes to the store), **Cameras** (scanned point by point) and **Photos and papers** (photos, the signed form). Before the visit the people open first, from its day on the cameras.

For you these appear on the store: **Scanned by the installer → Confirm all**, **Who comes to the store → Confirm the crew** (or **Write the crew down** yourself), and files that wait for **Confirm**. **Refuse** needs a reason, which the installer reads. Only a confirmed camera counts as installed.
