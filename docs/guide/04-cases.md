# 4. Cases, letters, tickets, changes to live devices

[Contents](user-guide.md) · Next: [Money](05-money.md)

## 4.1 Cases

One problem, one case, from the first message to the fix.

![Cases](img/cases.jpg)

Views: **Open**, **No ETA**, **Waiting on client**, **Closed**. Filter by **Client** and **Team**.

**The way of a case**

1. **Open a case**: client, store if there is one, type, priority, accountable owner, internal title, device serial numbers, source. It starts as *New* and internal.
2. Triage: check the priority and **Move to → Save status**.
3. **Team tasks → Add a task**: one team (algorithms, platform, firmware, testing, delivery), an owner, an ETA. The latest ETA of the tasks the fix waits for is the internal ETA.
4. Write in the thread. Tell the client, if the client should know (below).
5. *Resolved*, then *Closed* with **Root cause**, **Category** and **How it was fixed**. A case that comes back can be opened again.

<img src="img/form-open-case.jpg" width="420" alt="Open a case">

![A case with its thread](img/case-open.jpg)

| Condition | What happens |
|---|---|
| R&D shall get a task | The case must name the store, a device, a version, the time window and evidence. **Facts for R&D** adds what is missing |
| Status *Waiting* | OCS asks on whom |
| A new ETA, or a rejected task | Needs a reason |
| No triage after 4 working hours (P0) or 1 working day | Action for the owner (R17) |
| A task without an ETA after 2 working days; an ETA that passed | Action for the task's owner (R18, R19); from the second slip the case owner too |

**What the client sees.** A yellow comment with an eye is seen by the client; a grey one with a lock is internal. **Open to the client** needs a **Client-facing title**; then **Publish to the client** shows a comment under its team name, never a person's name.

| Condition | What happens |
|---|---|
| The text contains a partner's name | It cannot be published |
| An open case without a published update (P0 daily, P1 twice a week, P2 weekly) | Action for the owner (R20) |
| You want to write to the client | **E-mail draft to the client**: a file for your mail program with title, status, date and published updates. You check it, add the recipient and send it. Leave the case mailbox in copy and the case number in the subject, otherwise OCS does not see your answer |
| A client's letter waits over 2 working days | Action for the owner (R30), gone once our reply is in the mailbox |

## 4.2 Letters to sort

Letters of the case mailbox that match no case. *The list stays empty until the mailbox is connected.*

A letter shows its files: press a name to open one. **Only in the mailbox** stands by a file OCS did not keep: a type it does not accept, too large, or not passed by the virus scan.

![Letters to sort](img/letters.jpg)

| The letter is | Do |
|---|---|
| About a case | Choose it (OCS may offer **Perhaps CS-…**) → **Put into the case**. The same thread goes with it, now and later |
| A new problem | **New case from this letter** |
| A job for somebody | **Make it a task** |
| Neither | **Not about a case** → **Why** → **Take off the list**. It stays on record |

A PM or director decides, never an AI agent. After one working day a letter is marked (R23). OCS answers nobody.

## 4.3 Platform tickets

Tickets of the platform's ticket centre, read every 5 minutes.

![Platform tickets](img/tickets.jpg)

Open one → **Client**, **Country**, **Store** or the whole country → **Link ticket** (PM, director). Later tickets with the same store code or device are linked by themselves; **Remove link** archives a wrong one. A linked ticket is in the store's **Open items**.

## 4.4 Changes to live devices (R22)

Firmware, settings, remote commands and swaps on devices that already work at a store (Change-management SOP).

![Changes to live devices](img/live-changes.jpg)

| Step | Who | Condition |
|---|---|---|
| **Plan a change** | PM, director, engineer | What and why, stores, day, owner, where it was tested, how to undo it |
| **Record notice** | PM, director | How the client agreed, on which day, where it is written. You tell the client yourself |
| **Record as made** | PM, director, engineer | Refused without the notice, and refused if the change is older than the notice. No way around |
| **Record outcome** | PM, director, engineer | The on-site check or platform log |
| **Withdraw** | PM, director, engineer | Only while it is not made; with a reason |

## 4.5 Team figures

One week in figures, per team and never per person. **On time** means done by the *first* date the team gave: moving the ETA does not help.

![Team figures](img/team-figures.jpg)
