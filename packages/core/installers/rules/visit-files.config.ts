/** PC AC4: what an installer may send for one job. The limits are assumptions, open to change. */
export const visitFilePolicy = {
  cite: '03 §7, D-46',
  /** 25 MB, as for the market's files: a phone photo or a signed form. */
  maxBytes: 25 * 1024 * 1024,
  perJob: 200,
  /** With the ones taken back, which stay in the store: sending and taking back cannot fill the disk. */
  sentPerJob: 400,
  /** SOP-DEL-02 §4: 06_Installation, "installer work reports, photos". */
  sopFolder: '06',
} as const;
