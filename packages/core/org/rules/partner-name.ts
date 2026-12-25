// Partners are anonymous to clients (CLAUDE.md §3 rule 5): finds an installer's real name in a text the client will
// read. The legal form may be missing or written another way, so it is left out of the comparison.
const LEGAL =
  / (ltd|limited|llc|inc|plc|gmbh|ag|kg|bv|nv|oy|ab|as|aps|srl|spa|sas|sarl|sa|sl|slu|sp z oo|uab|sia|kft|doo)$/;
/** Shorter names would be found inside ordinary sentences. */
const SHORTEST = 4;

const plain = (text: string) =>
  text
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/(?<!\p{L})(\p{L})\.(?=\p{L}(?!\p{L}))/gu, '$1') // S.L. is SL
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();

/** The first of `names` that one of `texts` holds as whole words. */
export function partnerNamed(names: readonly string[], texts: readonly string[]): string | undefined {
  const read = texts.map((t) => ` ${plain(t)} `);
  return names.find((name) => {
    const core = plain(name).replace(LEGAL, '');
    return core.length >= SHORTEST && read.some((t) => t.includes(` ${core} `));
  });
}
