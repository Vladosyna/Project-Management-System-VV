# Platform storage-out list → OCS shipments and factory list — facts (v0.1)

Status: **in use** for the factory list (Shipments → Factory list → Take it from the platform). Adapter: `apps/worker/src/adapters/platform-storage`; not tried against the live platform from OCS yet. Checked by **read-only** calls on 23 Dec 2026 (Vlad asked whether the device serial numbers
on the platform's Storage → 出库管理 page can be read).

**Confirmed by Vlad, 23 Dec 2026:** the code printed on the device label is the **serial number** (`serialNum`); OCS must show
the **device ID** (`deviceId`, `1A2B-3C4D-5E6F-7A8B`), because the platform shows the device under that ID. A label number
looked up with the `serialNum` filter found exactly one shipped row, and nothing under `deviceId` or `mac`. This page is
where one turns into the other. Serves D-77 and E14: the list that pairs the serial number on the label with the
device ID, MAC address and model. No values are copied here (rule 3); shapes only, invented.

## 1. What the page is

The platform team's operations site keeps one row per device that left the warehouse: the contract it was sold under, the
device's serial number, MAC address and ID, the material code and the shipping date. On 23 Dec 2026 it held **39,277** shipped
devices. The newest 2,000 rows covered 26 Nov–22 Dec 2026 and **123 contracts**.

## 2. Access

The same appkey and gateway as the ticket centre (`platform-tickets-api.md` §2): the appkey is exchanged for a token, sent as
the header `Token`. No centre token is needed. Gateway address and appkey come from the secret store only. A newly generated
appkey cancels the old one at once (seen 23 Dec 2026).

## 3. Reading

`GET …/api/device?status=2&pageNum=<n>&pageSize=<m>` → `{ records, total, size, current, pages }`.

| Field | Shape (invented example) | Meaning | OCS (D-77) |
|---|---|---|---|
| `id` | number | Row id on the platform | Idempotency key of the row |
| `contractNo` | `SC2026120001` (2 letters, 10 digits), never empty | Sales contract | Link to the project, see §5 |
| `contractName` | free text, often holds the client and the store | Contract title | Shown to staff only, not used for matching |
| `serialNum` | 19 characters, letters and digits | Serial number of the camera, **the code on the label** | What a scan gives |
| `deviceId` | `1A2B-3C4D-5E6F-7A8B` (4 × 4 hex) | Device ID, the name of the device on the platform | **What OCS shows** for the device |
| `mac` | `aa-bb-cc-dd-ee-ff` or `AA:BB:…`, both spellings | MAC address | `device_code.mac` after `normaliseMac` (all 2,000 sampled rows pass) |
| `materialNum` | `04.X.00000` | Material code (product model) | `device_code.model` |
| `prodSector` | Chinese text | Producing department | Not used |
| `status` | `2` shipped; `1` another list of 1,987 rows (probably in stock, **unconfirmed**) | | Read `2` only |
| `recDate` | `YYYY-MM-DD` | Shipping date | Shown with the shipment; date filter for reading |
| `createTime`, `updateTime` | `YYYY-MM-DD HH:mm:ss`, local time, no zone | Row times | `updateTime` is later than `createTime` on every row |
| `remark`, `logList` | empty in the list | | Not used |

No person's name, phone or e-mail is in these rows.

**Filters** (query parameters, with `status=2`): `serialNum`, `deviceId`, `mac` find one row; a part of a serial number matches
many rows (a "contains" search, so match full values only); `contractNo` gives the rows of one contract; `recDate` gives one day.
Without `status` the server answers HTTP 500.

**Paging is not stable.** Newest first by `recDate`, but rows of the same day come in no fixed order between pages: reading
10 pages of 200 gave 2,000 rows with only 1,512 distinct `id`s, so others were missed. A reader therefore reads **one day
(`recDate`) or one contract (`contractNo`) at a time**, pages until `total` distinct `id`s are seen, and removes repeats by `id`.

**Never called:** the page's import, manual storage-out, batch return (退库) and export actions. OCS only reads.

## 4. What it gives D-77

D-77 (text of 23 Dec) assumes the label holds a CPU number and the factory list pairs it with the serial number. Vlad's
check shows the reverse: **the label holds the serial number, and the number OCS needs is the device ID.** D-77 and the
open shipment PRs (#518–#520) need that correction (a decision entry, Vlad). This page is the pairing list, kept by the
platform team, plus the contract and the shipping date. Read daily, it would:

1. pair serial number ↔ device ID ↔ MAC ↔ model without a file, so a scanned label shows its device ID on the same day, in
   shipments already sent too; a single scan can also be looked up at once with the `serialNum` filter;
2. remove the "MAC missing" warning for every device the platform has a MAC for;
3. tell, per contract, how many devices left the factory and when: a check against what OCS expects for the project.

The conflict rules of `shipments.deviceCode.import` stay: a known pair is unchanged, a clash is reported, never overwritten.

## 5. Contract → project

The platform knows contracts, not OCS Project IDs. A contract is linked to an OCS client and project in OCS, the same way as
tickets (D-65): by a person, or automatically once a person linked that contract before. One contract can cover several
stores; one project can have several contracts.

## 6. Open before building

1. ~~Which number is on the label?~~ Answered 23 Dec: the serial number; OCS shows the device ID. D-77 to be corrected.
2. **Who imports.** A person: they take the days they need from the platform and press Load. A daily read without a
   person would need Vlad's decision to allow the system actor (a decision entry).
3. What `status=1` is (platform team).
4. Where the contract ↔ project link lives in OCS (with the commercial module's contracts, or its own table).
