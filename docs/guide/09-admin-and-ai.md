# 9. Admin and AI

[Contents](user-guide.md) · Next: [Rules, alerts, roles](10-rules.md)

## 9.1 Users & roles

![Users and roles](img/admin-users.jpg)

| Task | Who | How |
|---|---|---|
| Invite | Admin, director | **Invite a person** → e-mail, roles → **Create invitation link**. OCS mails it if e-mail is set up and says so; else copy it, it is shown once. Only an admin gives the Admin or Sponsor role |
| Change roles, reset access | Admin | **Change**. OCS always keeps at least one admin |
| End access | Admin | **End access** with a reason: signed out everywhere, AI agents too. The account stays, and **Access ended** gives it back |
| Somebody leaves | Director | **Record who is leaving**: last day, who takes over → **Hand over everything** moves actions, stores, cases and tasks. Until then there is an action per store (R33). **Not leaving** takes the record back |

## 9.2 Partners

![Partners](img/admin-partners.jpg)

Installer companies by their real name, for staff only. **Add a partner company** (director, admin). **Give a partner a letter for a client**: Partner A, B or C is all that client ever sees. **Countries of an installer** puts it first in the lists of those markets; **Languages of an installer**: check them before you send a crew.

## 9.3 Client systems (R45)

Who of us holds which role in a client's system, and until when. **Extend** it or press **Given back today**. From 7 days before the end the holder gets an action. Never a password.

![Client systems](img/admin-systems.jpg)

## 9.4 Gate and form templates

**Gate templates** (director, sponsor): which gates projects pass. **Set the gates of a scope**: all projects, a client, or a client in one country; the most specific one applies. Recorded steps never change.

![Gate templates](img/admin-gates.jpg)

**Market Input template** (director, sponsor): press each **Load…** button once: the Market Input form, the two Site Information Cards (CIP-S and CIP-L), the two acceptance forms, the installation day checklist.

![Form templates](img/admin-form.jpg)

## 9.5 Quotation settings

Director and sponsor; finance may correct. Per client: **Set up a country** (currency, hourly rate, tax, seller, buyer, bank, terms, number prefix) and **Model prices**. Saving again replaces the active settings; the old ones are kept.

![Quotation settings](img/admin-quotation.jpg)

## 9.6 Network

What a store's firewall must let the sensors reach. Paste the list per platform and region → **Save the list**, then **Which list a client uses** (a PM can also choose it on the site page for the installer, 7.5). The installer's page of these stores then shows it, and so will the market's own page when it opens (7.3). The lists are internal: pass on only the lines of one store. Plain HTTP upload ports 60806 to 60808 are refused.

![Network](img/admin-network.jpg)

## 9.7 DingTalk

Links each colleague to their DingTalk user id, so that new actions, alerts and due dates reach them there. *Notices start when the company's DingTalk app is approved.* Staff only.

![DingTalk](img/admin-dingtalk.jpg)

## 9.8 Your AI assistant

Claude, ChatGPT, Copilot and others can work in OCS **as you**: with your rights, every change under your name, marked as done by AI.

![AI agents](img/agents.jpg)

1. Bottom left → **AI agents** → **Copy** the address.
2. Add it in your assistant as a connector (MCP server); the page shows how for each one.
3. The assistant opens the OCS sign-in → sign in → **Allow**.
4. To stop it: **Disconnect**. An assistant that cannot sign in by itself takes a **personal agent token**, at most 90 days. Keep it secret.

**What a store still lacks**: the assistant sees every empty field of a store or a market in one call and proposes everything a letter or file answers at once, up to 100 entries. Send it the file and ask to fill in what it can; each entry waits for you under **Decisions** or on the form.

**Good first requests**: "What is overdue on my stores?", "Read this mail and propose the answers for Old Mill", "Prepare a table of stores without a PO in Portugal".

| An assistant may | An assistant may never |
|---|---|
| Read what you may read | Confirm records or decide proposals |
| Propose records, answers, steps, store status, case status, closing an action, always with the source | Settle which of two values is right |
| Record missed steps with an installation that took place, with its proof (D-90) | Write a reason to go around go/no-go or the PO gate |
| Prepare a text for you | Send anything to a client, market or installer; delete |

A proposal waits under **Decisions**. OCS tries it first: what a rule forbids comes back to the assistant with the rule.

**AI connections** (admin, once per installation): **Create the token-check client**, then copy the two values into the secret store.

![AI connections](img/admin-ai.jpg)
