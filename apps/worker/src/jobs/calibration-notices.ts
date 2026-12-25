// D-98: who hears about a calibration under way. R51: every director, to ask for the client's approval (P1), or only to know
// where no approval is asked (P2). R52: the engineer of the store once it can be calibrated, with the hours of access; the
// PM when the store has no engineer. Nothing before the DPIA is approved: R10 tells the PM about that.
export interface CalibrationRow {
  readonly id: string;
  readonly part: string | null;
  readonly accessFrom: string | null;
  readonly accessUntil: string | null;
  readonly state: string | null;
}
export interface CalibrationStore {
  readonly siteId: string;
  readonly projectId: string;
  readonly engineerId: string | null;
  readonly calibrations: readonly CalibrationRow[];
}
export interface Notice {
  readonly siteId: string;
  readonly ref: string;
  readonly level: 'P1' | 'P2';
  readonly title: string;
  readonly ownerId?: string;
}

const utc = (iso: string | null) => `${iso?.slice(0, 16).replace('T', ' ') ?? ''} UTC`;
/** What the directors read, by state; other states say nothing to them. */
const DIRECTOR: Partial<Record<string, readonly [string, Notice['level'], string]>> = {
  requested: [
    'ask',
    'P1',
    "ask for the client's approval of the calibration, then record the hours of access",
  ],
  access_ended: ['again', 'P1', 'the calibration access ended without a calibration: ask the client again'],
  ready: ['seen', 'P2', 'a calibration is under way, no approval of the client is needed'],
};
const ENGINEER = ['ready', 'access_planned', 'access_open'];

/** The notices that apply now, and the refs of those that do not, to be withdrawn. */
export function calibrationNotices(stores: readonly CalibrationStore[], directors: readonly string[]) {
  /** Without an engineer the PM is told, and no longer once there is one. */
  const engineers = ['pm', ...new Set(stores.flatMap((s) => s.engineerId ?? []))];
  const raise: Notice[] = [];
  const over: string[] = [];
  for (const s of stores)
    for (const c of s.calibrations) {
      const what = `${s.projectId}${c.part ? `, ${c.part}` : ''}`;
      const now = c.state === null ? undefined : DIRECTOR[c.state];
      for (const d of directors) {
        const ref = (key: string) => `R51:${c.id}:${key}:${d}`;
        if (now)
          raise.push({
            ...{ siteId: s.siteId, ref: ref(now[0]), level: now[1], ownerId: d },
            title: `${what}: ${now[2]} (R51)`,
          });
        over.push(...['ask', 'again', 'seen'].filter((key) => key !== now?.[0]).map(ref));
      }
      const tell = c.state !== null && ENGINEER.includes(c.state) ? (s.engineerId ?? 'pm') : null;
      const hours = c.accessFrom
        ? `calibrate it, access from ${utc(c.accessFrom)} to ${utc(c.accessUntil)}`
        : 'can be calibrated now, no approval of the client is needed';
      if (tell !== null)
        raise.push({
          ...{ siteId: s.siteId, ref: `R52:${c.id}:${tell}`, level: 'P1' },
          title: `${what}: ${hours}${s.engineerId ? '' : '; no engineer yet, a director names one'} (R52)`,
          ...(s.engineerId ? { ownerId: s.engineerId } : {}),
        });
      over.push(...engineers.filter((e) => e !== tell).map((e) => `R52:${c.id}:${e}`));
    }
  return { raise, over };
}
