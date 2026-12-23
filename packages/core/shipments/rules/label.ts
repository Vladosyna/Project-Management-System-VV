// D-77: what a QR code on a box says. A label may hold the bare code, or a link or a line with the code, the serial number
// and the MAC among other words. Every word that could be a code is looked up, so a new label layout needs no change here.

/** The whole text first, then its words, upper case; at most 20. */
export function codeWords(raw: string): string[] {
  const text = raw.trim().toUpperCase();
  const words = text.split(/[\s,;|&?=/#"'(){}<>[\]]+/).flatMap((w) => [w, w.replace(/^[A-Z ]{1,6}:/, '')]);
  return [...new Set([text, ...words])].filter((w) => w.length >= 4 && w.length <= 100).slice(0, 20);
}
