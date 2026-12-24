# 1. Getting started

[Contents](user-guide.md) · Next: [The way of a store](02-store-journey.md)

## 1.1 First time: you are invited

There is no self sign-up. An admin or director invites you; the link comes by e-mail or from them, works for 7 days and only once.

1. Open the link → **Your name**, **Password** (at least 12 characters), **Repeat password** → **Create account**.
2. **Set up two-factor authentication**: enter your password → **Continue** → scan the QR code with an authenticator app → type the 6-digit **Code from your authenticator app** → **Confirm**.

![Set up the account](img/sign-up.jpg)

## 1.2 Every day

**Sign in** with e-mail and password, then the 6-digit code. After **Add a passkey** (bottom left) you can use **Sign in with a passkey**: fingerprint, face or device PIN.

![Sign in](img/sign-in.jpg)

| Situation | What to do |
|---|---|
| The invitation link is too old or used | Ask an admin or director for a new one |
| You lost the phone with the codes, or forgot the password | An admin opens **Admin → Users & roles → Change** on your line and resets your access |
| Your access was ended | You are signed out everywhere at once, AI agents too. Only an admin gives it back |

## 1.3 The screen

![Today, the first screen of a project manager](img/today.jpg)

| Where | What |
|---|---|
| Left menu | **Today**, **Projects**, **Installation schedule**, **Decisions**, **Cases**, **Commercial**, **Reports**, **Knowledge**, **Guide** (this guide), **Admin** |
| Numbers in the menu | **Today**: what is late for you. **Decisions**: what waits for a person. **Cases**: open cases |
| Search, top | Part of a Project ID, store, city, client, case, device SN or MAC, PO or invoice number, AWB, person. Key `/` jumps there, Enter opens the first result. It finds only what your role may see |
| Clocks, **中文**, bell | Time in Beijing, Madrid and London; language; what is late for you (opens **Today**) |
| Bottom left | Your name and role, **AI agents**, **Add a passkey**, **Sign out** |

You see only what your role may see: a menu item, tab or button that is missing is not yours. [Who may do what](10-rules.md#103-who-may-do-what).

## 1.4 On a phone

The page comes first; **Menu** opens the menu. A wide table scrolls inside its own card.

<img src="img/phone-today.jpg" width="300" alt="Today on a phone"> <img src="img/phone-store.jpg" width="300" alt="A store on a phone">

## 1.5 Words used everywhere

| Word | Meaning |
|---|---|
| **Project**, **store**, **site** | The same thing: one place we deliver to, with one Project ID such as `CLIENTA-PT-OPO-001` (client, country, city, number). A mall is one project |
| **Standard S / L** | S: a standard store. L: a large site such as a mall; when in doubt, L. It decides the folder structure and the acceptance document |
| **Step** | One of seven fixed points in the life of a store: card requested, card received, card complete, readiness confirmed, go/no-go, installed, accepted |
| **Gate** | A condition of this client on top of the steps, for example **PO** or **DPIA / LPA** |
| **Action** | A task with an owner and a date. OCS raises some by itself (alerts) and removes them when the gap is closed |
| **Case** | One problem from the first message to the fix |
| **To confirm** | Entered by an AI agent, a market or an installer. It does not count until a person confirms it |

## 1.6 Rules that hold on every screen

- **Nothing is deleted.** Wrong records are archived with a reason, and stay in the history.
- **OCS sends nothing to a client, market or installer.** It prepares a draft, a PDF or a text; you send it. The only e-mails OCS sends are sign-in codes and access links.
- **Installers are Partner A, B or C for the client.** Never write a partner's real name in a text the client can read.
- **No passwords in OCS**, neither ours nor the client's.
- **Filter in a column**: the funnel in the head of a column lists its values with their numbers. Tick one or several; filters in several columns work together. The line above the list says how many rows are shown and clears them. A phone has no column heads: use the filters above the list there.
- **Red message with Try again**: the page could not load everything. An empty list without that message really is empty.
- **A refusal names the rule.** Read it: it says what is missing. [All rules](10-rules.md).

![A filter in the head of a column](img/column-filter.jpg)