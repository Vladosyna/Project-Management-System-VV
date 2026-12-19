// D-66 (2), Vlad 18 Dec — amounts of installer quotes and invoices, in exact cents.

export const fmtCents = (c: bigint): string => {
  const neg = c < 0n;
  const s = (neg ? -c : c).toString().padStart(3, '0');
  return `${neg ? '-' : ''}${s.slice(0, -2)}.${s.slice(-2)}`;
};
