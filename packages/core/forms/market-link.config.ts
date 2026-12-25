// D-37 decision 1, 03-engineering-rules §7. Internal security policy, not an SOP clause.
export const marketLinkPolicy = {
  /** A market link lives to the end of the rollout plus 30 days: the person gives the last day, at most this far. */
  maxDays: 365,
  /** D-99: the mail domains of the client that open the link. */
  maxDomains: 10,
  /** Anyone can have an address there, so such a domain would open the link to everybody. */
  openToAll: [
    'gmail.com',
    'googlemail.com',
    'outlook.com',
    'hotmail.com',
    'live.com',
    'yahoo.com',
    'icloud.com',
    'me.com',
    'aol.com',
    'gmx.com',
    'gmx.de',
    'proton.me',
    'protonmail.com',
    'mail.com',
    'mail.ru',
    'yandex.ru',
    'wp.pl',
    'o2.pl',
    'onet.pl',
    'qq.com',
    '163.com',
    '126.com',
  ],
  /** The one-time code (D-73): short-lived, few guesses, few codes per person and per link in an hour. */
  codeMinutes: 10,
  codeAttempts: 5,
  codesPerPersonHour: 5,
  codesPerLinkHour: 60,
  /** After the code, the person works this long before a new one. */
  sessionHours: 12,
  /** Stores one market may have waiting for a decision. Assumption, open to change. */
  openStoreProposals: 30,
} as const;

/** The files the market sends (03-engineering-rules §7, D-46): photos, plans, a zip of either. */
export const marketFilePolicy = {
  cite: '03 §7, D-46',
  /** 25 MB: a phone photo or a floor plan. Assumption, open to change. */
  maxBytes: 25 * 1024 * 1024,
  perQuestion: 20,
  perForm: 100,
  /** With the ones taken back, which stay in the store: sending and taking back cannot fill the disk. */
  sentPerForm: 200,
  /** SOP-DEL-02 §4: 02_Site Information, where the Market Input belongs. */
  sopFolder: '02',
} as const;

/**
 * D-37 decision 3: the questions whose answer is usually the same for every store of a country; the market's page offers
 * "fill for all open stores" on these alone. Address, on-site contact, opening hours, ceiling, ports, files and the
 * readiness checklist differ by store.
 */
export const marketCommonFields: ReadonlySet<string> = new Set([
  'market_contact_name',
  'market_contact_email',
  'market_contact_phone',
  'finance_contact_name',
  'finance_contact_email',
  'finance_contact_phone',
  'network_contact_name',
  'network_contact_email',
  'network_contact_phone',
  'static_ip',
  'access_requirements',
  'install_window',
  'install_allowed',
  'night_window',
  'power_solution',
  'cable_category',
]);
