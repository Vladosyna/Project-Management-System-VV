// SOP-DEL-02 §3 (v1.5) — "client short code (a short form of the client name, as short as it stays clear; registered
// once in the _Intake Register and never changed)", the first segment of the Project ID CLIENT-CC-CITY-NNN (D-18).
// v1.5 dropped the "up to 8 letters" cap: no length limit beyond "at least one letter". The evaluator reads only
// this config. A new SOP version updates this file.
export const clientShortCodeRule = {
  cite: 'SOP-DEL-02 §3',
  sopVersion: '1.5',
  /** Latin capitals only: the code is part of DingTalk folder names ("Latin script, without brackets or other
   * symbols") and mail subjects. */
  letters: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ',
} as const;
