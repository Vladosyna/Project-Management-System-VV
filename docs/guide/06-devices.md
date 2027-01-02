# 6. Devices: plan, ship, install, calibrate

[Contents](user-guide.md) · Next: [Market and installers](07-market-and-installers.md)

## 6.1 The planned devices

Store → **Devices and network → Installation plan**: the models and counts of this store, with a reference. **Edit the installation plan** makes the next version; earlier ones stay listed. The client quotation, the shipment check and the installer's page use the active version.

![Planned devices](img/store-proposal.jpg)

An open installer job that counts other sensors than the plan raises an action (R12).

## 6.2 Shipments

![Shipments](img/shipments.jpg)

1. **New shipment**: client, market, one or more stores, what it is for (installation, spares, replacement), carrier, AWB, consignee, ETA, declared value.
2. Open it. Add the devices when you have them: **Scan with the camera**, one QR code after another, read photos, or type one code per line → **Save … devices**.
3. **Confirm** the shipment. DHL status and ETA then follow by themselves, every 2 hours.
4. **Arrived today** when it is there, if the carrier did not say so.

<img src="img/form-shipment.jpg" width="420" alt="New shipment">

| Condition | What happens |
|---|---|
| No declared value | It cannot be confirmed; type the value right there |
| No device codes yet | A warning only. The list is optional and can come after the confirmation |
| **Device ID not linked** | The camera's serial number is saved. It is linked by itself once the factory list knows it |
| The shipment is confirmed | Its stores can no longer be changed |
| Held in customs | Action for the PM (R28) |
| 3 days after the ETA, not received | Action (R2) |

The QR code holds the camera's serial number; device ID, model and MAC come from the **Factory list**. OCS adds what the platform shipped in the last 14 days every night. For older days: **Factory list** → **Shipped from**, **Shipped until** → **Take the devices** → **Load**, or paste the factory's table.

A device belongs to a store only once it is installed or registered there.

## 6.3 Device check

Compares the device list in OCS, the platform and the shipments that arrived, and says what to do. A line goes away once the records agree.

A camera that is on the platform or arrived, and is not in the store's list, comes to **Decisions → AI proposals** by itself, one proposal per store: **Accept** enters it. One you reject is not proposed again for a week. Your AI agent can check the rows first: "Check the device proposals of this store".

![Device check](img/device-check.jpg)

## 6.4 Installer stock

**Commercial → Installers**, under the terms. What each installer holds and what is on its way. **Record a movement**: on its way, received, used for a store, or a corrected count with its reason. Entries are never edited. From 10 working days before an installation, missing devices raise an action (R44).

![Installer stock](img/installer-stock.jpg)

## 6.5 Installation points

Store → **Installation**: which camera hangs where.

![Installation points](img/store-installation.jpg)

**Add device point** for each place, then **Link device** when the camera is up: scan the label or type the number.

![Link a camera to a point](img/form-link-device.jpg)

| Condition | What happens |
|---|---|
| The camera is installed elsewhere, or is another model than planned | Refused |
| The camera is from a shipment for several stores | It joins this store's device list at that moment |
| A mall | One project. Its shops and entrances are zones: **Add zones**, then choose the **Zone** in each point. A zone the platform lists later is taken over; one in use cannot be taken out |

## 6.6 Device list, network, firmware

![Technical tab](img/store-technical.jpg)

- **Add a device by SN**, or **Import a device list**: paste from Excel or open a CSV → **Preview** shows what each row does → **Import**. An empty cell clears nothing.
- **Firmware and algorithm version** for the ticked devices.
- **Known firmware problem (engineer)**: one version, or a batch by the start of its serial numbers.
- **Network** groups the devices by switch and port, with those offline.

![Import a device list](img/form-import.jpg)

| Condition | What happens |
|---|---|
| The serial number is active on another project | Left out, or refused (R6). A MAC may change and is not checked |
| Offline for more than 24 hours | Action (R15) for the engineer of the store, or its PM where there is none, if **Offline alerts** is on in the store's settings |
| Cameras on the platform and in OCS differ | One action for the same person, with the serial numbers, also behind **Offline alerts** |
| The platform calls a store closed that is open in OCS | One action for the PM: close it in OCS with a reason, or ask the platform team to correct it. OCS never closes a store by itself |
| An open store has no entrance on the platform, or a camera on neither an entrance nor a zone | One action for the same person, whatever the switch says; not while the platform calls the store closed, or pending opening without cameras |
| A device of a bad batch | One action per store (R47), gone once the problem is archived |

**Projects → Cameras to check** lists the open stores with something to look at, by the last reading of the platform. An engineer filters it by **Engineer** to see their own:

![Cameras to check](img/cameras-to-check.jpg)

| Column | Meaning |
|---|---|
| **Offline** | How many cameras are offline, out of how many, and since when the first of them |
| **Platform and OCS differ** | Cameras on the platform nobody registered in OCS, and cameras registered in OCS the platform does not list |
| **Platform read** | When OCS last asked the platform (shown on a wide screen) |

A store leaves the list when its cameras are online and the two lists agree. A store without a link to the platform is never in it. Click a store to go to its Technical tab.

## 6.7 Calibration

PMs, engineers and directors plan and record calibrations. How it goes depends on the client and the size of the site:

| Site | Way |
|---|---|
| The client approves every calibration first | Store → **Devices and network → Ask for calibration** (when, in which message). The directors get the task to obtain the approval in the client's system (R51). Then **Open the access** (day, hours; 48 unless changed): the engineer of the store is told (R52). Then **Calibration is done** with day and result |
| Any other client | **Ask for calibration** to plan it (no message needed), or **Calibration is done** at once. The directors see that it is under way, the engineer is told that it can start |
| Large site (L), any client | At once, or shop by shop as they open: then name the **shop or area** each time. With the last one, untick **Other shops or areas still have to follow**; the site then leaves the list |

A director ticks the clients that approve first: **Projects → Waiting for calibration → Clients that approve every calibration first**. A director names the engineer in the store's **Settings** or for many stores on **Projects**.

| Condition | What happens |
|---|---|
| DPIA not approved | Neither access nor calibration can be recorded (R10). No way around |
| Less than 6 hours of access left | Action for the PM (R11) |
| Installed, DPIA approved, not calibrated | A reminder for the PM until it is (R50) |
| The platform calls the store pending opening and its cameras are up | An action for the engineer, or the PM: calibrate it, with the DPIA approved first (R58) |
| 7 days after the installation, not calibrated | Action for the PM (R3), in place of the reminder |

**Projects → Waiting for calibration** lists every store that is installed and not calibrated, every store the platform calls pending opening whose cameras are up (**Store opens soon, cameras are up**), and calibrations under way, grouped by status, what can be done now first:

![Stores waiting for calibration](img/calibration.jpg)

| Status | Meaning |
|---|---|
| **Can be calibrated, no approval needed** | DPIA approved, and this client or site needs no approval |
| **Can be calibrated now** | The client's access is open; **Access** shows until when and the hours left |
| **Approved, opens later** | The client approved it; **Access** shows from when |
| **Requested, not approved yet** | Asked for, no answer recorded |
| **To be asked for** | Installed, DPIA approved, nobody asked yet |
| **Access ended, ask again** | The hours passed without a calibration |
| **Waits for the DPIA** | Nothing can be approved before it |

Tick the stores, then **Requested**, **Approved** (from when, for how many hours; one approval covers the store and the role for it) or **Calibrated**. Times are in your own time zone. A calibration cannot be recorded before its access opens. A calibrated store leaves the list. Click a store to go to its Technical tab.

Never write a password or a network link here.

## 6.8 Accuracy tests and the device log

**Record a test**: the counting point or its device, what was counted, the level, from and to, system and manual count; for gender and age the counts per class. Were there several tests of the point? Press **Add another test** and choose: the last one counts, or they are summed (for example to reach twenty people). A later test takes the place of an earlier one unless you sum them; every test stays in the table. OCS shows the accuracy and, once a PM or director has **Set what the client accepts**, whether it passed.

**Load a test sheet** records all tests of a store at once: copy the sheet from Excel with its headings (counting point, level, date, start and end, system and manual count; `点位`, `点位等级`, `日期`, `开始时间`, `结束时间`, `系统人次`, `人工人次` work too), check what OCS read, and record it. Load the same sheet again when it has new lines: what is recorded already stays. Times are those of the store. Gender and age go in columns such as `Male system`, `Male manual`, `19-35 system`. Above the table stand the results per level, and the points to test again.

**Points not in operation**: name a counting point that cannot be tested yet and why (the store is closed, the sensor was taken down). The client reads the reason in the report. Press **In operation again** when it is back.

**Accuracy Test Report for the client** puts it all into one document: scope, method, the results per level with the sums, the points not in operation, the conclusion and the place to sign. Type the report number, the contract and the contact (OCS does not store them), check it, **Print or save as PDF** and send it yourself. It says that the accuracy is reached only when every point reaches what the client accepts. Serial numbers, notes and names of testers are never in it.

![Accuracy tests](img/store-accuracy.jpg)

Click a serial number for the log of that device: what was done, when, the result, photos. The log stays with the device when it moves to another store. **Take back** a wrong entry with a reason.

![Device log](img/device-log.jpg)
