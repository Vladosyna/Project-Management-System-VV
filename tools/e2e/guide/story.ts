// The invented programme the user guide shows: one client in three countries, stores at different stages. Every name, number
// and amount is made up (CLAUDE.md §3 rule 3). It is written through the commands of core, so the rules hold here too.
import type { Actor } from '@ocs/contracts';
import { acceptanceFormS, installationChecklist, marketInputV2, siteCardL, siteCardS } from '@ocs/core/forms';
import { systemActor, type Command } from '@ocs/core/kernel';
import { operations, type Runtime } from '@ocs/core/runtime';

export type Person = 'admin' | 'director' | 'pm' | 'pm2' | 'sales' | 'sponsor' | 'rnd' | 'finance';
export type People = Readonly<Record<Person, string>>;
type Input = Record<string, unknown>;
type Answer = Record<string, string>;

/** A day from today, never a weekend: rules count working days. */
export const day = (offset: number) => {
  const d = new Date(Date.now() + offset * 86_400_000);
  while (d.getUTCDay() % 6 === 0) d.setUTCDate(d.getUTCDate() + (offset < 0 ? -1 : 1));
  return d.toISOString().slice(0, 10);
};
const at = (offset: number, hour: number) => `${day(offset)}T${String(hour).padStart(2, '0')}:00:00Z`;

export async function tellStory(rt: Runtime, people: People) {
  const ops = new Map(operations().map((o) => [o.name, o.operation]));
  const actor = (who: Person, via?: string): Actor => ({
    id: people[who],
    kind: 'staff',
    clientIds: [],
    roles: [who === 'pm2' ? 'pm' : who],
    ...(via ? { via } : {}),
  });
  const run = async (who: Person | Actor, name: string, input: Input): Promise<Answer> => {
    const by = typeof who === 'string' ? actor(who) : who;
    try {
      return (await rt.kernel.execute(ops.get(name) as Command, by, input, 'test')) as Answer;
    } catch (e) {
      throw new Error(`${name}: ${e instanceof Error ? e.message : String(e)}`, { cause: e });
    }
  };
  const agent = actor('pm', 'mcp:assistant');
  const system = systemActor('guide');

  // The client, its stores, the installers.
  const { id: clientId = '' } = await run('admin', 'org.client.create', {
    shortCode: 'CLIENTA',
    name: 'Client A',
  });
  const store = async (
    countryCode: string,
    cityCode: string,
    cityName: string,
    name: string,
    standard = 'S',
  ) =>
    (await run('director', 'org.site.create', { clientId, countryCode, cityCode, cityName, name, standard }))
      .id ?? '';
  const harbour = await store('PT', 'LIS', 'Lisbon', 'Harbour Street');
  const mill = await store('PT', 'OPO', 'Porto', 'Old Mill');
  const arcade = await store('PT', 'BRG', 'Braga', 'River Arcade');
  const sunfield = await store('PT', 'FAO', 'Faro', 'Sunfield');
  const lantern = await store('ES', 'MAD', 'Madrid', 'Lantern Square');
  const cedar = await store('ES', 'SVQ', 'Seville', 'Cedar Gate');
  const windmill = await store('ES', 'VLC', 'Valencia', 'Windmill Corner');
  const kestrel = await store('DE', 'HAM', 'Hamburg', 'Kestrel Centre', 'L');
  await run('director', 'work.site.assignPmBulk', {
    siteIds: [harbour, mill, arcade, sunfield, lantern, windmill],
    pmId: people.pm,
  });
  await run('director', 'work.site.assignPmBulk', { siteIds: [cedar, kestrel], pmId: people.pm2 });
  await run('director', 'work.site.setExtraPm', { siteIds: [kestrel], userId: people.pm, on: true });
  const partner = async (realName: string, countryCode: string) => {
    const { id: partnerId = '' } = await run('director', 'org.partner.create', { realName, countryCode });
    await run('director', 'org.partner.assign', { clientId, partnerId });
    return partnerId;
  };
  const crewOne = await partner('Installer Company 01', 'PT');
  const crewTwo = await partner('Installer Company 02', 'ES');
  await run('director', 'org.partner.setCountries', { partnerId: crewOne, countries: ['ES'] });
  await run('director', 'org.partner.setLanguages', { partnerId: crewOne, languages: ['pt', 'en'] });
  const templates: Record<string, string> = {};
  for (const t of [marketInputV2, siteCardS, siteCardL, acceptanceFormS, installationChecklist])
    templates[t.name] = (await run('director', 'forms.template.create', t)).id ?? '';

  // Quotation settings, plans, a sent quotation and what the client ordered.
  const party = (name: string) => ({ name, address: 'Example Street 1', vat: 'EXAMPLE-VAT' });
  for (const countryCode of ['PT', 'ES'])
    await run('director', 'quotations.config.save', {
      ...{ clientId, countryCode, currency: 'EUR', hourlyRate: '41.00', taxMode: 'reverse_charge' },
      ...{ seller: party('Vionvision Example GmbH'), buyer: party(`Client A ${countryCode}`) },
      ...{
        bank: { iban: 'EXAMPLE-IBAN' },
        terms: ['Payment within 30 days'],
        numberPrefix: `QA-${countryCode}`,
      },
    });
  await run('director', 'quotations.price.save', {
    clientId,
    model: 'G6S',
    unitPrice: '137.00',
    currency: 'EUR',
  });
  await run('director', 'quotations.price.save', {
    clientId,
    model: 'CBox',
    unitPrice: '219.00',
    currency: 'EUR',
  });
  const plan = (siteId: string, count: number) =>
    run('pm', 'quotations.proposal.save', {
      siteId,
      proposalRef: 'PRO-1',
      items: [
        { code: 'G6S-W', count },
        { code: 'CBOX', count: 1 },
      ],
    });
  const plans: Record<string, string> = {};
  for (const [siteId, n] of [
    [harbour, 4],
    [mill, 6],
    [arcade, 5],
    [lantern, 3],
    [windmill, 4],
    [cedar, 4],
    [kestrel, 12],
  ] as const)
    plans[siteId] = (await plan(siteId, n)).id ?? '';
  const quotation = { clientId, countryCode: 'PT', title: 'Portugal, first wave', issueDate: day(-40) };
  const stores = [harbour, mill, arcade].map((siteId) => ({ siteId, scope: 'full' }));
  const { id: quotationId = '' } = await run('director', 'quotations.quotation.draft', {
    ...quotation,
    stores,
  });
  await run('director', 'quotations.quotation.markSent', { quotationId });
  await run('director', 'quotations.quotation.draft', {
    ...{ clientId, countryCode: 'ES', title: 'Spain, first wave', issueDate: day(-3) },
    stores: [{ siteId: windmill, scope: 'full' }],
  });
  const { id: po = '' } = await run('director', 'commercial.record.propose', {
    ...{
      siteId: harbour,
      kind: 'client_po',
      status: 'received',
      reference: 'PO-EXAMPLE-7',
      recordDate: day(-30),
    },
    money: { amount: '3950.00', currency: 'EUR' },
  });
  await run('director', 'commercial.record.linkSites', { recordId: po, siteIds: [mill] });
  await run('director', 'commercial.record.propose', {
    ...{
      siteId: harbour,
      kind: 'dpia',
      status: 'approved',
      reference: 'DPIA-EXAMPLE-1',
      recordDate: day(-28),
    },
  });
  await run(agent, 'commercial.record.propose', {
    ...{
      siteId: windmill,
      kind: 'client_po',
      status: 'received',
      reference: 'PO-EXAMPLE-9',
      recordDate: day(-1),
    },
    ...{ money: { amount: '1310.00', currency: 'EUR' }, sourceRef: 'Message 0142' },
  });
  await run('director', 'commercial.record.propose', {
    ...{
      siteId: arcade,
      kind: 'client_quote',
      status: 'issued',
      reference: 'Q-EXAMPLE-1',
      recordDate: day(-20),
    },
    money: { amount: '1396.00', currency: 'EUR' },
  });
  await run('director', 'commercial.record.propose', {
    ...{
      siteId: harbour,
      kind: 'client_invoice',
      status: 'issued',
      reference: 'INV-EXAMPLE-1',
      recordDate: day(-9),
    },
    money: { amount: '1177.00', currency: 'EUR' },
  });
  await run('director', 'commercial.country.propose', {
    ...{
      clientId,
      countryCode: 'PT',
      kind: 'lpa',
      status: 'approved',
      reference: 'LPA-EXAMPLE-PT',
      recordDate: day(-35),
    },
  });
  await run('pm', 'commercial.poException.request', {
    siteId: lantern,
    letterRef: 'E-mail of the client, example',
    poDue: day(12),
  });

  // Intake: the handover card of one store is accepted, one waits for the director, one is still a draft.
  const value = (v: string) => ({ value: v });
  const said: Record<string, string> = {
    A1: 'Framework contract, folder 01',
    A2: 'No other contract',
    A3: 'Client pays cabling, we pay the crew',
    A4: 'Opening in spring',
    A5: '24 months',
    A6: '95 % on people in',
    A7: '50 % on order, 50 % on acceptance',
    A8: 'Cabling',
  };
  const codes = [
    'A1',
    'A2',
    'A3',
    'A4',
    'A5',
    'A6',
    'A7',
    'A8',
    'B1',
    'B2',
    'B3',
    'B4',
    'C1',
    'C2',
    'C3',
    'C4',
    'C5',
    'C6',
    'D1',
    'D2',
    'D3',
    'E1',
    'E2',
    'E3',
    'E4',
    'E5',
    'E6',
    'F1',
    'F2',
    'F3',
    'F4',
    'F5',
    'G1',
  ];
  const card = (projectName: string, missing: readonly string[] = []) => ({
    installsOrConfigures: true,
    newClientOrPlace: true,
    content: {
      identification: {
        projectName,
        projectType: 'new',
        salesOwnerId: people.sales,
        folderPack: 'S',
        siteAddresses: 'Example Street 12',
      },
      commercial: {
        governingContract: value('Framework contract'),
        scopeOfSupply: value('4 sensors, 1 CBox'),
      },
      stakeholders: [
        { role: 'decision_maker', name: 'Person A', title: 'Retail director', language: 'English' },
      ],
      openItems: { items: [{ question: 'Who supplies the ladder?', ownerId: people.pm, due: day(6) }] },
    },
    items: codes
      .filter((c) => !missing.includes(c))
      .map((code) => ({
        code,
        status: 'provided',
        ...(code.startsWith('F') ? {} : { value: said[code] ?? 'In the project folder' }),
      })),
  });
  const conditions = [{ itemCode: 'E2', text: 'Floor plan with ceiling heights', deadline: day(4) }];
  const decision = { folderStandard: 'S', assignedPmId: people.pm };
  await run('sales', 'intake.handoverCard.save', { siteId: harbour, ...card('Harbour Street') });
  await run('sales', 'intake.handoverCard.submit', { siteId: harbour });
  await run('director', 'intake.review.decide', {
    siteId: harbour,
    decision: 'accepted',
    conditions: [],
    ...decision,
  });
  await run('sales', 'intake.handoverCard.save', { siteId: cedar, ...card('Cedar Gate') });
  await run('sales', 'intake.handoverCard.submit', { siteId: cedar });
  await run('sales', 'intake.handoverCard.save', { siteId: mill, ...card('Old Mill') });
  await run('sales', 'intake.handoverCard.submit', { siteId: mill });
  await run('director', 'intake.review.decide', {
    siteId: mill,
    decision: 'accepted_with_conditions',
    conditions,
    ...decision,
  });
  await run('sales', 'intake.handoverCard.save', {
    siteId: windmill,
    ...card('Windmill Corner', ['C2', 'D1', 'E4']),
  });
  await run('sales', 'intake.restrictedNote.add', {
    siteId: harbour,
    itemCode: 'F1',
    body: 'Example: a second visit was promised on the phone.',
  });

  const gates = [
    { key: 'site_readiness', name: 'Site readiness', readinessDays: 2 },
    { key: 'dpia', name: 'DPIA / LPA' },
    { key: 'po', name: 'PO' },
  ];
  await run('director', 'lifecycle.gateTemplate.save', {
    clientId,
    countryCode: null,
    name: 'Client A, all countries',
    gates,
  });

  // Lifecycle: one store is accepted, one is close to its day, one is late, one is on hold.
  const step = (siteId: string, name: string, on: number, more: Input = {}) =>
    run('pm', 'lifecycle.step.record', {
      siteId,
      step: name,
      doneOn: day(on),
      evidence: 'E-mail from the market',
      evidenceKind: 'email',
      ...more,
    });
  for (const siteId of [harbour, mill, arcade, lantern, kestrel]) {
    await step(siteId, 'card_received', -36);
    await step(siteId, 'card_complete', -34);
  }
  for (const [siteId, on] of [
    [harbour, -20],
    [mill, 9],
    [arcade, 30],
    [lantern, -3],
    [kestrel, 22],
  ] as const)
    await run('pm', 'lifecycle.installation.plan', { siteId, date: day(on) });
  await run('pm', 'lifecycle.installation.agree', { siteId: mill });
  await step(harbour, 'readiness_confirmed', -23);
  await step(harbour, 'go_no_go', -21);
  await step(harbour, 'installed', -20);
  await run('pm', 'lifecycle.storeFact.record', {
    ...{
      siteId: mill,
      fact: 'sensor_count',
      value: '5',
      sourceKind: 'email',
      sourceRef: 'Market, e-mail of last week',
      statedOn: day(-5),
    },
  });
  await run('director', 'org.site.setStatus', {
    siteId: sunfield,
    status: 'on_hold',
    reason: 'The client moved the opening',
  });

  // A store whose client has no form of its own: the Site Information Card of CIP-S.
  const { id: cardId = '' } = await run('pm', 'forms.request.open', {
    siteId: windmill,
    templateId: templates[siteCardS.name],
    dueOn: day(9),
  });
  await run('pm', 'forms.answer.save', {
    requestId: cardId,
    answers: [
      { field: 'store_name', value: 'Windmill Corner' },
      { field: 'entrance_count', value: 2 },
      { field: 'ip_assignment', value: 'Static' },
    ],
  });

  // The market's form.
  const { id: requestId = '' } = await run('pm', 'forms.request.open', {
    siteId: mill,
    templateId: templates[marketInputV2.name],
    dueOn: day(5),
  });
  const answers = {
    ...{
      store_name: 'Old Mill',
      country: 'Portugal',
      city: 'Porto',
      street: 'Example Street 3',
      opening_hours: '10:00-20:00',
    },
    ...{
      store_type: 'Boutique',
      store_size: 'Medium',
      in_mall: 'no',
      poe_available: 'yes',
      free_ports: 8,
      ceiling_height_m: 3.2,
    },
    ...{ install_allowed: 'Outside opening hours only' },
    c_ladder: { done: true, evidence: 'Photo from the market' },
    c_static_ips: { done: false, later: { on: day(6), blocks: true } },
  };
  await run('pm', 'forms.answer.save', {
    requestId,
    answers: Object.entries(answers).map(([field, v]) => ({ field, value: v })),
  });
  const { ids: accepted = [] } = await run(agent, 'forms.answer.propose', {
    ...{ requestId, sourceMessage: 'Message 0149, e-mail of the market' },
    answers: [
      { field: 'ceiling_height_m', value: 3.4 },
      { field: 'opening_hours', value: '09:00-21:00' },
      { field: 'store_size', value: 'Large' },
      { field: 'free_ports', value: 12 },
      { field: 'street', value: 'Example Street 5' },
    ],
  });
  for (const proposalId of accepted)
    await run('pm', 'forms.proposal.decide', { proposalId, decision: 'accepted' });
  await run(agent, 'forms.answer.propose', {
    ...{ requestId, sourceMessage: 'Message 0151, e-mail of the market' },
    answers: [
      { field: 'bandwidth_mbps', value: 100 },
      { field: 'access_requirements', value: 'Badge from the front desk' },
    ],
  });
  await run('pm', 'forms.request.open', {
    siteId: harbour,
    templateId: templates[installationChecklist.name],
  });

  // Installers: two quotes, a job done and its invoice, a change outside the quote, terms and stock.
  const quote = (jobId: string, partnerId: string, perUnit: string, who: Person | Actor = 'pm') =>
    run(who, 'installers.quote.propose', {
      ...{
        jobId,
        partnerId,
        currency: 'EUR',
        fxDate: day(-8),
        source: { kind: 'mail', ref: 'Message 0120' },
      },
      lines: [
        { kind: 'unit', description: 'Install one sensor', quantity: 6, unitPrice: perUnit },
        { kind: 'travel', description: 'Travel', quantity: 1, unitPrice: '55.00' },
      ],
    });
  const { id: millJob = '' } = await run('pm', 'installers.job.create', {
    siteId: mill,
    scope: 'full',
    sensorCount: 6,
    sowVersion: 'v1.0',
  });
  await quote(millJob, crewOne, '61.00');
  await quote(millJob, crewTwo, '74.00', agent);
  const { id: harbourJob = '' } = await run('pm', 'installers.job.create', {
    siteId: harbour,
    scope: 'full',
    sensorCount: 4,
    sowVersion: 'v1.0',
  });
  const { id: quoteId = '' } = await quote(harbourJob, crewOne, '58.00');
  await run('director', 'installers.approval.record', {
    ...{
      jobId: harbourJob,
      quoteId,
      approvalRef: 'OA-EXAMPLE-3',
      approvedOn: day(-26),
      singleQuoteReason: 'Only one installer in the region',
    },
  });
  await run('pm', 'installers.job.setStatus', {
    jobId: harbourJob,
    status: 'scheduled',
    scheduledOn: day(-20),
  });
  await run('pm', 'installers.job.setStatus', { jobId: harbourJob, status: 'done' });
  await run('pm', 'installers.supplierInvoice.record', {
    ...{
      jobId: harbourJob,
      partnerId: crewOne,
      reference: 'INV-EXAMPLE-5',
      invoiceDate: day(-12),
      amount: '403.00',
      currency: 'EUR',
      fxDate: day(-12),
    },
  });
  await run('pm', 'installers.change.record', {
    ...{
      siteId: harbour,
      partnerId: crewOne,
      kind: 'extra_visit',
      description: 'Second visit, no power on the first day',
    },
    ...{ amount: '90.00', currency: 'EUR', fxDate: day(-18), reason: 'The store had no power' },
  });
  await run('director', 'installers.terms.record', {
    ...{
      partnerId: crewOne,
      currency: 'EUR',
      creditLimit: 4000,
      paymentDays: 30,
      advancePercent: 20,
      validFrom: day(-90),
      sourceRef: 'Agreement, example',
    },
  });
  await run('pm', 'installers.stock.record', {
    partnerId: crewOne,
    itemCode: 'G6S-W',
    kind: 'received',
    quantity: 5,
  });
  await run('pm', 'installers.stock.record', {
    partnerId: crewOne,
    itemCode: 'CBOX',
    kind: 'in_transit',
    quantity: 2,
  });
  const document = (kind: string, reference: string, on: number, unitPrice: string, more: Input = {}) =>
    run('director', 'installers.document.propose', {
      ...{
        clientId,
        countryCode: 'PT',
        partnerId: crewOne,
        kind,
        reference,
        documentDate: day(on),
        currency: 'EUR',
        fxDate: day(on),
      },
      sites: [harbour, mill].map((siteId) => ({
        siteId,
        ...(kind === 'invoice' ? { outcome: siteId === harbour ? 'done' : 'skipped' } : {}),
      })),
      lines: [
        { siteId: harbour, kind: 'unit', description: 'Installation', quantity: 4, unitPrice },
        ...(kind === 'quote'
          ? [{ siteId: mill, kind: 'unit', description: 'Installation', quantity: 6, unitPrice }]
          : []),
        { siteId: null, kind: 'travel', description: 'Travel', quantity: 1, unitPrice: '80.00' },
      ],
      ...more,
    });
  const { id: marketQuote } = await document('quote', 'Q-EXAMPLE-2', -25, '60.00');
  await document('invoice', 'INV-EXAMPLE-6', -10, '66.00', { quoteId: marketQuote });

  // Devices, points, calibration, accuracy, a live change.
  const sn = (n: number) => `EXAMPLE${String(n).padStart(4, '0')}`;
  await run('pm', 'devices.device.import', {
    ...{ siteId: harbour, source: 'Installation report' },
    rows: [1, 2, 3, 4].map((n) => ({
      sn: sn(n),
      model: 'G6S',
      firmware: n < 3 ? '2.4.1' : '2.3.9',
      switchName: 'SW-1',
      switchPort: String(n),
      status: 'installed',
    })),
  });
  await run('rnd', 'devices.firmwareIssue.record', {
    model: 'G6S',
    firmware: '2.3.9',
    summary: 'Counts stop after a restart',
    severity: 'degraded',
    source: 'Firmware team',
  });
  await run('pm', 'org.site.setDeviceAlerts', {
    siteId: harbour,
    platformRef: 'example-mall-1',
    alertsEnabled: true,
  });
  await run(system, 'devices.platform.syncDevices', {
    siteId: harbour,
    devices: [1, 2, 3, 4].map((n) => ({
      sn: sn(n),
      model: 'G6S',
      status: n === 4 ? 'offline' : 'online',
      channels: [{ no: 1, gateRef: null }],
    })),
  });
  await run('pm', 'devices.zone.plan', { siteId: mill, kind: 'gate', name: 'Main entrance', entrance: true });
  for (const [pointNo, location] of [
    [1, 'Main entrance'],
    [2, 'Stairs, first floor'],
    [3, 'Cash desks'],
  ] as const)
    await run('pm', 'lifecycle.installationPoint.save', {
      siteId: mill,
      proposalId: plans[mill],
      id: null,
      revision: null,
      pointNo,
      model: 'G6S',
      location,
    });
  for (const [siteId, status, on] of [
    [mill, 'confirmed', 9],
    [arcade, 'tentative', 30],
    [kestrel, 'tentative', 22],
  ] as const)
    await run('pm', 'lifecycle.installationSchedule.save', {
      ...{
        siteId,
        revision: null,
        status,
        date: day(on),
        localTime: '08:00',
        owner: 'Mara Lind',
        installer: 'Installer Company 01',
        nextStep: 'Confirm access',
        source: 'E-mail of the market',
      },
    });
  await run('pm', 'lifecycle.calibration.request', {
    siteId: harbour,
    requestedOn: day(-15),
    requestRef: 'E-mail to the market',
  });
  await run('pm', 'lifecycle.calibration.openAccess', { siteId: harbour, from: at(-13, 8), hours: 48 });
  await run('rnd', 'lifecycle.calibration.complete', {
    siteId: harbour,
    doneOn: day(-12),
    result: 'All four points calibrated',
  });
  await run('director', 'devices.accuracyThreshold.set', {
    clientId,
    metric: 'people_in',
    minPercent: 95,
    sourceRef: 'Contract, annex 2',
  });
  for (const [n, counted] of [
    [1, 486],
    [2, 441],
  ] as const)
    await run('rnd', 'devices.accuracyTest.record', {
      siteId: harbour,
      sn: sn(n),
      metric: 'people_in',
      windowFrom: at(-11, 10),
      windowTo: at(-11, 12),
      systemCount: counted,
      manualCount: 490,
    });
  await run('rnd', 'devices.deviceRecord.add', {
    siteId: harbour,
    sn: sn(1),
    kind: 'calibration',
    happenedAt: at(-12, 9),
    note: 'Counting line moved 20 cm to the door',
  });
  await run('pm', 'devices.liveChange.plan', {
    ...{
      siteIds: [harbour],
      kind: 'firmware',
      description: 'Firmware 2.4.1 on the two older sensors',
      plannedOn: day(4),
      ownerId: people.rnd,
    },
    ...{ signOffRef: 'Tested in the lab, example', rollbackPlan: 'Go back to 2.3.9' },
  });
  await run('rnd', 'devices.capability.record', {
    feature: 'Counting of groups',
    model: 'G6S',
    status: 'beta',
    note: 'Up to 5 people',
    evidence: 'Release note, example',
    ownerId: people.rnd,
    answeredOn: day(-9),
  });
  await run('rnd', 'devices.capability.record', {
    feature: 'Staff excluded from counts',
    model: 'G6S',
    firmware: '2.4',
    status: 'available',
    evidence: 'Test report, example',
    ownerId: people.rnd,
    answeredOn: day(-20),
  });
  await run('admin', 'devices.network.save', {
    platform: 'store',
    region: 'eu',
    lines: [{ purpose: 'data', hosts: ['data.example.test'], ip: '192.0.2.10', ports: [443] }],
  });

  // Shipments: one arrived, one on its way with customs, one an assistant found in a mail.
  const parcel = (awb: string, siteIds: readonly string[], more: Input = {}, who: Person | Actor = 'pm') =>
    run(who, 'shipments.shipment.propose', {
      ...{
        carrier: 'DHL',
        awb,
        countryCode: 'PT',
        consignee: 'Installer Company 01',
        items: siteIds.map((siteId) => ({ siteId })),
      },
      ...{ declared: { amount: '640.00', currency: 'EUR' }, eta: day(3), ...more },
    });
  const track = (awb: string, status: string, description: string, deliveredOn: string | null = null) =>
    run(system, 'shipments.shipment.recordTracking', {
      carrier: 'DHL',
      awb,
      key: awb,
      status,
      eta: day(3),
      deliveredOn,
      description,
      at: at(-1, 9),
    });
  await parcel('EXAMPLE-AWB-1', [harbour]);
  await track('EXAMPLE-AWB-1', 'delivered', 'Delivered', day(-22));
  await parcel('EXAMPLE-AWB-2', [mill, arcade]);
  await track('EXAMPLE-AWB-2', 'customs_hold', 'Clearance event');
  await parcel('EXAMPLE-AWB-3', [arcade], { sourceRef: 'Message 0160' }, agent);

  // Cases, letters, tickets.
  const { id: caseId = '' } = await run('pm', 'cases.case.open', {
    ...{
      clientId,
      siteId: harbour,
      type: 'data',
      priority: 'P1',
      ownerId: people.pm,
      title: 'Counts too low at the main door',
    },
    ...{ clientTitle: 'Visitor counts lower than expected', devices: [sn(1)], firmwareVersion: '2.3.9' },
    ...{
      windowFrom: at(-4, 8),
      windowTo: at(-3, 18),
      evidence: 'Manual count of Monday',
      source: { kind: 'mail', ref: 'Message 0133' },
    },
  });
  await run('pm', 'cases.caseStatus.set', { caseId, status: 'triaged' });
  await run('pm', 'cases.workItem.add', {
    caseId,
    team: 'FW',
    title: 'Check the restart log',
    ownerId: people.rnd,
    eta: day(5),
  });
  await run('pm', 'cases.caseVisibility.set', { caseId, visibility: 'client', committedClientDate: day(8) });
  const { id: commentId = '' } = await run('pm', 'cases.caseComment.add', {
    caseId,
    team: 'delivery',
    body: 'We found the cause and are testing the new firmware.',
  });
  await run('pm', 'cases.caseComment.publish', { commentId });
  await run('rnd', 'cases.caseComment.add', {
    caseId,
    team: 'firmware',
    body: 'Restart at 03:00 every night, the log is attached to the task.',
  });
  await run('pm2', 'cases.case.open', {
    clientId,
    siteId: kestrel,
    type: 'network',
    priority: 'P2',
    ownerId: people.pm2,
    title: 'Fixed addresses not given yet',
    source: { kind: 'manual' },
  });
  const letter = (messageId: string, subject: string, body: string) => ({
    messageId,
    direction: 'in',
    fromAddress: 'market@example.test',
    fromName: 'Person B',
    subject,
    body,
    sentAt: at(-1, 8),
  });
  await run(system, 'cases.mail.receive', {
    letters: [
      letter(
        '<0170@example.test>',
        'Old Mill: ladder and access',
        'The ladder is there. The crew must sign in at the front desk before 9:00.',
      ),
      letter(
        '<0171@example.test>',
        'CLIENTA-PT-BRG-001: new opening date',
        'The opening moved by a week. Can you confirm the installation?',
      ),
    ],
  });
  const ticket = (externalId: string, title: string, storeName: string) => ({
    ...{
      externalId,
      title,
      storeName,
      description: null,
      category: null,
      priority: 'P1',
      status: 'ASSIGNED',
      platformName: null,
    },
    ...{
      accountName: 'account-a',
      storeRef: null,
      storeCode: null,
      deviceSn: null,
      handlerName: null,
      reopenCount: 0,
      deadline: null,
    },
    ...{ ticketCreatedAt: at(-2, 7), ticketResolvedAt: null, ticketClosedAt: null },
  });
  await run(system, 'tickets.platform.syncTickets', {
    center: 'eu',
    tickets: [
      ticket('9001', 'Report shows no data for Sunday', 'Harbour Street'),
      ticket('9002', 'New user for the dashboard', 'Lantern Square'),
    ],
  });

  // Work: tasks, notes, comments, a visit, a question, an assistant's proposals, a leaver.
  const task = (siteId: string, title: string, owner: Input, due: number, more: Input = {}) =>
    run('pm', 'work.action.create', {
      siteId,
      title,
      owner,
      due: day(due),
      source: { kind: 'manual' },
      ...more,
    });
  await task(mill, 'Confirm the crew with the market', { userId: people.pm }, 2, { nextStep: true });
  await task(mill, 'Send the floor plan', { name: 'Person B (market)' }, 3, { visibility: 'client' });
  await task(lantern, 'Agree a new installation date', { userId: people.pm }, -2, { nextStep: true });
  await task(arcade, 'Order the ladder', { userId: people.pm }, 6);
  await task(kestrel, 'Ask for the fixed addresses', { userId: people.pm2 }, 4);
  await run('pm', 'work.note.save', {
    siteId: mill,
    body: 'Installation only before 10:00. Badge at the front desk.',
    visibility: 'internal',
  });
  await run('pm', 'work.comment.add', {
    siteId: mill,
    body: 'The market confirmed eight free ports on the switch.',
  });
  await run('pm', 'work.visit.record', {
    ...{
      siteId: harbour,
      type: 'installation',
      visitDate: day(-20),
      summary: 'Four sensors installed, power checked.',
    },
    ...{
      attendees: [
        { name: 'Mara Lind', side: 'vv' },
        { name: 'Person B', side: 'client' },
      ],
      coverage: { done: 4, total: 4 },
    },
  });
  await run('pm', 'work.decision.open', {
    question: 'Do we send two crews to Porto?',
    options: ['One crew, two days', 'Two crews, one day'],
    deciderId: people.director,
    due: day(2),
    clientId,
    siteId: mill,
  });
  const propose = (siteId: string, targetCommand: string, input: Input, label: string) =>
    run(agent, 'work.proposal.create', {
      siteId,
      targetCommand,
      input: { siteId, ...input },
      source: { kind: 'mail', ref: `message-${label}`, label },
    });
  await propose(
    arcade,
    'org.site.setStatus',
    { status: 'on_hold', reason: 'The opening moved' },
    'Opening of River Arcade',
  );
  await propose(
    mill,
    'work.action.create',
    {
      title: 'Tell the crew to bring badges',
      owner: { userId: people.pm },
      due: day(5),
      source: { kind: 'mail', ref: 'Message 0170' },
    },
    'Ladder and access',
  );
  await propose(mill, 'work.note.save', { body: 'The front desk opens at 8:30.' }, 'Ladder and access');
  await run('director', 'org.systemAccess.record', {
    clientId,
    system: 'Client portal, example',
    role: 'Viewer',
    holderId: people.pm,
    grantedOn: day(-60),
    expiresOn: day(5),
  });
  // The wiki, and what R&D answered about a model.
  const articles = [
    [
      'Mounting on a beam',
      'installation',
      '',
      '## Before you start\nYou need:\n- a ladder and a level\n- the plan of the entrance\n\n## Steps\n1. Mark the middle of the entrance.\n2. Fix the bracket, then the sensor: see [[G6S sensor]].\n3. Check the height: [[Ceiling height]].',
    ],
    [
      'G6S sensor',
      'devices',
      'G6S',
      'A sensor for one entrance.\n\n## Where it fits\n\n| Ceiling | Entrance |\n|---|---|\n| 2.4 to 4 m | up to 3 m wide |\n\n## Power\nPoE from the switch of the store: [[Power over Ethernet]].',
    ],
    [
      'Power over Ethernet',
      'installation',
      '',
      'One cable carries the data and the power.\n\nWithout a PoE switch, use an injector next to the switch.',
    ],
    [
      'Go-live day',
      'processes',
      '',
      'What happens on the day a store starts to count: first [[Mounting on a beam]], then the check of the figures.',
    ],
  ] as const;
  for (const [title, section, deviceModel, body] of articles)
    await run('rnd', 'knowledge.article.save', {
      title,
      section,
      body,
      ...(deviceModel ? { deviceModel } : {}),
    });
  const { id: change = '' } = await run('rnd', 'knowledge.article.save', {
    ...{ title: 'Store network', section: 'platform', body: 'The sensor sends its figures by HTTPS.' },
  });
  await run('pm', 'knowledge.article.save', {
    ...{ articleId: change, basedOn: 1, title: 'Store network', section: 'platform' },
    body: 'The sensor sends its figures by HTTPS, port 443.\n\nThe store opens nothing towards the inside.',
    summary: 'Named the port',
  });
  await run('director', 'work.leaver.flag', {
    userId: people.pm2,
    leftOn: day(15),
    successorId: people.pm,
    handoverNote: 'Kestrel Centre first',
  });
  /** Five more stores for the picture of the calibration list; told last, so that no other picture changes. */
  const tellCalibrations = async () => {
    const hour = (offset: number) => new Date(Date.now() + offset * 3_600_000).toISOString();
    const names = ['Tulip Court', 'Canal House', 'Clock Tower', 'Bridge Street', 'North Gate'];
    const cities = ['AMS', 'RTM', 'UTC', 'HAG', 'ANR'];
    const towns = ['Amsterdam', 'Rotterdam', 'Utrecht', 'The Hague', 'Antwerp'];
    const added: string[] = [];
    for (const [i, name] of names.entries()) {
      const id = await store(i < 4 ? 'NL' : 'BE', cities[i] ?? '', towns[i] ?? '', name);
      await step(id, 'installed', -4 - i, { withEarlier: true });
      added.push(id);
    }
    await run('director', 'org.calibrationApproval.set', { clientId, required: true });
    await run('director', 'work.site.assignPmBulk', { siteIds: added, pmId: people.pm });
    for (const siteId of added.slice(0, 4))
      await run('director', 'commercial.record.propose', {
        ...{ siteId, kind: 'dpia', status: 'approved', reference: 'DPIA-EXAMPLE-2', recordDate: day(-15) },
      });
    for (const siteId of added.slice(0, 3))
      await run('pm', 'lifecycle.calibration.request', {
        ...{ siteId, requestedOn: day(-3), requestRef: 'Request in the client system, example' },
      });
    for (const [i, from] of [-6, 26].entries())
      await run('director', 'lifecycle.calibration.openAccess', { siteId: added[i], from: hour(from) });
    // D-98: what the platform says of three of them: offline, not in OCS, not on the platform.
    await run('director', 'work.site.assignEngineer', { siteIds: added.slice(0, 4), engineerId: people.rnd });
    for (const [i, statuses] of [
      ['offline', 'offline', 'online'],
      ['online'],
      ['offline', 'online'],
    ].entries()) {
      const siteId = added[i] ?? '';
      const serial = (n: number) => `EXAMPLE1${String(i)}${String(n)}`;
      await run('pm', 'org.site.setDeviceAlerts', {
        ...{ siteId, platformRef: `example-mall-${String(i + 2)}`, alertsEnabled: false },
      });
      await run('pm', 'devices.device.import', {
        ...{ siteId, source: 'Installation report' },
        // The second has two cameras more in OCS than on the platform, the third one less.
        rows: Array.from({ length: [3, 3, 1][i] ?? 0 }, (_, n) => ({
          ...{ sn: serial(n), model: 'G6S', status: 'installed' },
        })),
      });
      await run(system, 'devices.platform.syncDevices', {
        siteId,
        devices: statuses.map((status, n) => ({ sn: serial(n), model: 'G6S', status, channels: [] })),
      });
    }
  };
  return {
    tellCalibrations,
    clientId,
    harbour,
    mill,
    arcade,
    cedar,
    windmill,
    kestrel,
    lantern,
    caseId,
    crewOne,
    millJob,
    sn1: sn(1),
    requestId,
  };
}
