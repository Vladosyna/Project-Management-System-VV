# OCS user guide

How to use OCS today, with pictures: what is there, where to click, what a step asks for and who may do it. Button and menu names are exactly as on screen in English; **中文** at the top right switches the language.

Last updated: 25 Dec 2026. Every store, person, number and amount in the pictures is invented.

## Contents

| | Chapter | Read it when you want to |
|---|---|---|
| 1 | [Getting started](01-getting-started.md) | Sign in, find your way, learn the words |
| 2 | [The way of a store](02-store-journey.md) | Take a store from handover to acceptance |
| 3 | [Every day](03-every-day.md) | Work with Today, Projects, a store, the schedule, Decisions |
| 4 | [Cases](04-cases.md) | Solve a problem, sort letters, link tickets, change live devices |
| 5 | [Money](05-money.md) | Quotations, POs, invoices, DPIA and LPA, installer costs |
| 6 | [Devices](06-devices.md) | Plan, ship, install, calibrate, test |
| 7 | [Market and installers](07-market-and-installers.md) | Collect store data, compare installers |
| 8 | [Reports and knowledge](08-reports.md) | Friday reports, the client's sheet, the wiki, "can we?" |
| 9 | [Admin and AI](09-admin-and-ai.md) | People, templates, your AI assistant |
| 10 | [Rules, alerts, roles](10-rules.md) | Find out why OCS refuses or reminds you |

**Start here by role.** PM: 1, 2, 3, then 10. Sales: 1, 2.2, 5.4. Engineer: 1, 4, 6.6 to 6.8, 8.5. Finance: 1, 5, 7.4. Sponsor: 1, 2.2, 3.5. Admin: 1, 9.

## Not available yet

| What | State |
|---|---|
| Link for the market, accounts for installers | Built and closed: the market until the server is ready, installers until their security review ([7.3](07-market-and-installers.md#73-the-markets-own-page--not-open-yet), [7.6](07-market-and-installers.md#76-installers-in-ocs--not-open-yet)) |
| Letters from the case mailbox | Built, waits for the mailbox access |
| Notices in DingTalk | Built, wait for the company's DingTalk app. Cards to answer inside DingTalk are planned |
| A central AI agent that reads letters and forms and proposes | Built, waits for the contract with an AI provider; a person confirms everything it proposes |
| Monday pack | Planned. Use **Weekly report**, **Client overview** and **Today → Blockers** |
| Import of old trackers | No screen: let your AI assistant propose the records with their source |
| Client portal, phone app for installers, link to accounting, monthly service report | Planned |

## Keeping this guide current

Every PR that changes what a person sees or does updates its chapter in the same PR. Write only what is merged and works. Button names come from `packages/i18n/src/catalog/en.ts`.

The pictures are taken by a script from an invented programme, never from real data: `cd tools/e2e && OCS_GUIDE=1 npx playwright test -c guide` (needs Docker, about one minute). The programme is told in `tools/e2e/guide/story.ts`, the list of pictures is in `tools/e2e/guide/shots.spec.ts`.
