// I10 (D-87): a firewall list as text, one address per line: "data; 192.0.2.10; data.example.com; 443, 1883". A list pasted
// from a table (tabs) reads the same. The API checks the values.
export interface NetworkLine {
  readonly purpose: 'data' | 'control';
  readonly hosts: readonly string[];
  readonly ip: string;
  readonly ports: readonly number[];
  readonly note?: string | null;
}
const parts = (text: string | undefined) =>
  (text ?? '')
    .split(/[\s,，]+/)
    .map((p) => p.trim())
    .filter((p) => p !== '');

/** The lines read, and the numbers of the lines that could not be. */
export function readNetworkLines(text: string): { lines: NetworkLine[]; bad: number[] } {
  const lines: NetworkLine[] = [];
  const bad: number[] = [];
  text.split('\n').forEach((raw, n) => {
    if (raw.trim() === '') return;
    const [kind, ip = '', hostText, portText, ...rest] = raw.split(/[;；\t]/).map((c) => c.trim());
    const purpose = kind?.toLowerCase();
    const hosts = parts(hostText);
    const ports = parts(portText).map(Number);
    if ((purpose !== 'data' && purpose !== 'control') || ip === '' || hosts.length === 0) bad.push(n + 1);
    else if (ports.length === 0 || !ports.every((p) => Number.isInteger(p))) bad.push(n + 1);
    else {
      const note = rest.join('; ').trim();
      lines.push({ purpose, ip, hosts, ports, ...(note ? { note } : {}) });
    }
  });
  return { lines, bad };
}
export const writeNetworkLines = (lines: readonly NetworkLine[]) =>
  lines
    .map((l) =>
      [l.purpose, l.ip, l.hosts.join(', '), l.ports.join(', '), ...(l.note ? [l.note] : [])].join('; '),
    )
    .join('\n');
