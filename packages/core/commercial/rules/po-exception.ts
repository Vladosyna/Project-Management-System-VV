// R14 with an approved letter of commitment, and R46 once its PO is late. Pure.
export interface PoException {
  readonly approved: boolean;
  /** YYYY-MM-DD, the last day the client PO is in time. */
  readonly poDue: string;
}

/** One alert per store at most: R14 without an approved letter, R46 from the day after the PO was due. */
export function poGap(i: {
  readonly installed: boolean;
  readonly hasPo: boolean;
  readonly exception: PoException | undefined;
  readonly today: string;
}): { r14: boolean; r46: boolean } {
  if (i.hasPo) return { r14: false, r46: false };
  if (!i.exception?.approved) return { r14: i.installed, r46: false };
  return { r14: false, r46: i.exception.poDue < i.today };
}
