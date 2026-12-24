# 07 — Integrations

All adapters live in `apps/worker/adapters/<system>/` and follow the pattern in 02-architecture.md §6: idempotency key, retries with backoff, dead-letter table, fake implementation for tests, rate limits, inbound → commands, never client-facing sends. Credentials from the secret store only. Build fakes first; real connections only when the access in Q5–Q8 is granted.

## Aliyun enterprise mail (case mailbox) — V1
- Dedicated mailbox (e.g. `cases@<company domain>`) — Q6.
- Read: IMAP (IDLE or polling every 2 min) or the Aliyun Mail open-platform API if available. Key: Message-ID. Store raw `.eml` reference + extracted text; attachments as FileRef.
- Built: `apps/worker/src/adapters/case-mailbox` (`imapflow`, `mailparser`) and `jobs/case-mail.ts`: INBOX every 2 minutes over TLS, opened read only; the last 14 days again after a restart, 50 letters a run. Kept: plain text and the names of attachments, not the `.eml`; and the files themselves (D-95) when the worker has `OCS_FILE_STORE_DIR` and `OCS_CLAMAV_HOST`: accepted types only, checked by name and first bytes and scanned; none of a letter over 40 MB. A file the scanner could not check comes when the letter is read again, after a restart. With `OCS_S3_BUCKET` the worker keeps names only: it has no S3 store yet. A letter from `OCS_OWN_MAIL_DOMAINS` counts as our answer. Off without `OCS_CASE_IMAP_*`.
- Match: `[CS-nnnn]` in subject → attach; Project ID in subject + known thread (In-Reply-To/References) → attach; else inbox item with suggestion.
- Plus-addressing (`cases+CS-0412@`) only if Aliyun supports it — verify, don't assume (D-08).
- Drafts for client updates: IMAP APPEND to the user's own Drafts folder (requires the user's app password / authorisation, stored per user in the secret store) or `.eml` download. Never SMTP send to clients.
- Outbound timing to Europe: drafts suggest scheduled send 14:00–15:00 Beijing (communication norms §1).

## DingTalk — V1 one-way, Jan interactive
Internal enterprise app (Q5). Permissions to request: work notifications, robot/bot, interactive cards, contacts read (unionId lookup), Storage read (`Storage.DownloadInfo.Read`) and write (upload info + commit, D-46), knowledge-base node read, OA approval events (V2), Minutes read.
- **Server credentials ≠ personal dws login (28 Nov).** OCS runs as its own internal enterprise app (Client ID / Client Secret / AgentId → app access token), never on a person's `dws` OAuth token: that token acts as the person, lives 30 days and stays on their machine. Personal dws/MCP connectors are for people's own agents only. Upload flow (official docs): `POST /v1.0/storage/spaces/{spaceId}/files/uploadInfos/query?unionId=` (HEADER_SIGNATURE, multipart only >5 GB) → PUT to the signed URL → submit file; the operator `unionId` is a dedicated service account (`OCS Bot`, 28 Nov) with edit rights on the project space only and no client chats; the person who confirmed the file is recorded in the OCS audit and in the file description. The service account's password is never given to OCS: the server authenticates with the app credentials and uses only the account's unionId (config, not a secret). API reference for agents: `https://open.dingtalk.com/llms.txt`.
- **V1 work notices**: new work item, ETA due, alert hit — to staff only; deep link to OCS. Adapter: `apps/worker/src/adapters/dingtalk-notices` (action card via `asyncsend_v2`, ≤100 staff ids per call, link must be the OCS origin, fake first).
- **Jan interactive cards**: accept / ask / reassign / set ETA (+ reason). Callback → command as that user (map DingTalk unionId → OCS user).
- **Group messages**: bot likely receives only messages where it is @mentioned — verify; design for "@OCS attach CS-0412" and forwarding.
- **Minutes (Action Record)**: read minutes whose Conference Theme starts with a Project ID → link to visit/meeting; extract action items as proposals (assignee is often empty → AI proposes owner, person confirms).
- **Drive / knowledge base (Jan index, V1.1 extraction)**: team space `0交付中心项目文档 / 3-海外连锁项目资料归档`; list dentries, version list, download info (URL valid ~15 min, Range supported). Change events exist (`storage_dentry_create/update/delete`, need the file-change subscription API as well as the console switch); until subscribed, poll by modified time every 10–15 min. Map folder number 00–11 / slot prefix → doc type. Read old phase layout via SOP-DEL-02 §4.1 mapping too. Originals stay in DingTalk; OCS stores FileRef (+ a copy in the deployment's object storage for files attached in OCS, D-46/D-48).
- Official DingTalk MCP server (open-dingtalk/dingtalk-mcp) covers contacts, robot, todo, calendar, Teambition — not Drive; use OpenAPI for Drive.
- Data direction: read from DingTalk into EU OCS is fine; do not auto-push client personal data into DingTalk (D-09).

## Device platform (VION Footfall 2.0 OpenAPI v2) — read-only
Adapter: `apps/worker/src/adapters/device-platform` (client, zod schemas, fake). EU endpoints `https://eu.vion-cloud.com/openapi` and `https://retail.europe.vion-cloud.com/openapi`; one account (username, password, 24-byte appkey) from the secret store — never in the repo. `OCS_PLATFORM_URL` takes one address or several separated by commas: the worker asks the address that lists the store's mall (`many.ts`); an address that is down leaves only its malls unsynced for that run. Once a day (`mall-match`, Vlad 24 Dec) the worker matches stores not linked yet to malls nobody uses, by name without brand, kind of store, case, spacing and brackets: one store and one mall with the same name are linked by the system with alerts off, if the brand in the mall's name is also in the store's name or on malls already linked for that client; any other likely pair becomes a P2 action for the store's PM to check and link on the store page.
- **Login** `POST /api/v2/user/login`: password AES-192-ECB/PKCS7 with the appkey, Base64 → `atoken`, sent as `Authorization`; on 401 log in once more.
- **Hierarchy**: mall (`/base/plazaInfo`) → floors (`/base/floorInfo`) → stores/areas (`/base/areaInfo?plazaUnid=<mall>`) → gates (`/base/gateInfo?plazaUnid=`, `isMallGate`) → devices (`/base/device?plazaUnid=<mall or store>`). OCS mapping (Vlad, 3 Nov): **a project/site = a mall**; zones = its stores/areas and gates.
- **Device**: `serialnum` (identity, D-29), `mac` (last seen, not unique), `status` 0 offline / 1 online / 3 disabled, `localIp`, `hardware` (model), `bindTime`, `modifyTime`, `channelList[]` → `site.gateUnid` (a device can watch several gates).
- **No last-seen field**: OCS polls and records when it first saw a device offline; R15 (offline > 24 h) counts from there.
- **Job** (`apps/worker`, `jobs/device-platform.ts`, scheduled with pg-boss (P-05) every `OCS_DEVICE_SYNC_MINUTES`, default 15, one run per tick across all worker instances; pg-boss keeps its tables in schema `pgboss`, created on first start by the role in `OCS_QUEUE_DATABASE_URL`, default `OCS_DATABASE_URL`): for each project linked to a mall (`site.platform_ref`) — sync zones, sync devices, withdraw the R15 action of devices back online; with the project's alerts checkbox on, one reconciliation action per centre (on the platform but not registered by SN, and the other way round), replaced when the lists change. Then R15: an internal "find the cause" action, owner the project PM, for each device offline > 24 h. Credentials only from the environment / secret store: `OCS_PLATFORM_URL`, `OCS_PLATFORM_USERNAME`, `OCS_PLATFORM_PASSWORD`, `OCS_PLATFORM_APPKEY`. Logs carry counts only.
- Live read-only smoke run (3 Nov, Vlad's authorisation, from the Claude sandbox — not the EU deployment; nothing stored): login and every response parsed against the schemas. Regular sync runs only from the EU deployment (Q4).
No writes to the platform from OCS until the change calendar (V1.1) with client-notice gate exists.

## Kingdee ERP — V2 read-only
Stock, shipments, invoices (Q8). Until then: PO, DPIA and invoice data per site entered by agents with PM confirmation (D-34 N2).

## Future adapters (D-34)
Added in `apps/worker/adapters/<system>/` as soon as the system offers an open API; each replaces agent extraction for its data, **never the PM confirmation of money data**. Until then the same data comes in through AI agents via MCP/REST (08-ai-and-mcp.md, N5 table).

| System | Data | Replaces |
|---|---|---|
| Kingdee | Client PO, invoices, stock | Agent extraction from client mails/portals |
| DingTalk OA | Payment requests, CEO quote approvals (P-05, P-11) | Reference typed by a person |
| Carriers (UPS…) | Shipment status, ETA, customs holds | Agent extraction from carrier mails/tracking pages; DHL has its own job: `apps/worker/src/jobs/dhl-tracking.ts` asks DHL's Shipment Tracking API every 2 hours for up to 20 open shipments, 5 seconds apart (`OCS_DHL_API_KEY`; without it the job is off) |
| Installer portals | Quotes, schedules, invoices | Agent extraction from installer mails, PDF/XLSX, WhatsApp |

## Platform ticket centre — read, link, comment (D-65)
OCS reads the platform team's European ticket centre every 5 minutes through the API of their own site (contract: `integrations/platform-tickets-api.md`). Adapter `apps/worker/src/adapters/platform-tickets` (fake first), inbound → commands. No webhook, no test environment. Links to clients, countries and projects: automatic from earlier approved links (account, store code, device SN) or when unambiguous, otherwise by a person or an AI proposal a person accepts. Comments are written and sent by a person; the client sees them. Our own tasks go to the internal task list, not seen by clients. A newly linked ticket goes to the project feed and the PM's notices. Contact fields are not stored; free text is stored as written.

## Platform storage-out list — devices shipped (D-77, facts only)
The platform team's operations site lists every device that left the warehouse: contract, serial number, device ID, MAC, material code, shipping date. It is readable with the same appkey as the ticket centre. The label on a device carries its serial number; this list gives the device ID the platform shows (Vlad, 23 Dec), so it can pair the two for D-77 without a file. Facts, paging caveat and open points: `integrations/platform-storage-out-api.md`. Built: a person takes days on the Factory list; `apps/worker/src/jobs/device-list.ts` reads the last 14 days once a day at 22:00 UTC (D-86), with `OCS_TICKETS_URL` and `OCS_TICKETS_APPKEY`.

## Excel trackers and KB — imports (V1)
Idempotent importers with dry-run diff and PM confirmation; credentials detected and dropped (D-20); sources recorded on every imported record. The knowledge base and Vlad's DingTalk-Archive (chats, minutes, mail, team-files snapshot) are the seed sources; they are personal-account based — production ingestion must use the organisation app, not personal tokens.
