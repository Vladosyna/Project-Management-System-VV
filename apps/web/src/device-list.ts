// E4 AC2: a device list as people have it — copied from Excel (tabs) or a CSV file (commas or semicolons, RFC 4180 quotes) —
// into the rows the import takes. The first line names the columns; a column OCS does not know is named, never guessed.
export type DeviceListRow = Partial<Record<DeviceField, string>> & { sn: string };
type DeviceField =
  'sn' | 'labelCode' | 'model' | 'mac' | 'firmware' | 'switchName' | 'switchPort' | 'ip' | 'status';

const COLUMNS: Record<DeviceField, readonly string[]> = {
  sn: ['sn', 'serial', 'serial number', 'serial no', 's/n', '序列号'],
  /** The CPU number in the QR code, in a factory list (D-77). */
  labelCode: [
    'cpu',
    'cpu id',
    'cpu no',
    'cpu number',
    'cpu sn',
    'qr',
    'qr code',
    'cpu号',
    'cpu编号',
    'cpu序列号',
    '二维码',
  ],
  model: ['model', 'device model', '型号', '设备型号'],
  mac: ['mac', 'mac address', 'mac地址', 'mac 地址'],
  firmware: ['firmware', 'firmware version', '固件', '固件版本'],
  switchName: ['switch', 'switch name', '交换机'],
  switchPort: ['port', 'switch port', '端口', '交换机端口'],
  ip: ['ip', 'ip address', 'ip地址', 'ip 地址'],
  status: ['status', '状态'],
};

function cells(line: string, separator: string): string[] {
  const out: string[] = [];
  let cell = '';
  let quoted = false;
  for (let n = 0; n < line.length; n += 1) {
    const c = line[n] ?? '';
    if (quoted && c === '"' && line[n + 1] === '"') {
      cell += '"';
      n += 1;
    } else if (c === '"' && (quoted || cell === '')) quoted = !quoted;
    else if (c === separator && !quoted) {
      out.push(cell.trim());
      cell = '';
    } else cell += c;
  }
  return [...out, cell.trim()];
}

export interface DeviceList {
  readonly rows: readonly DeviceListRow[];
  /** Columns left out. */
  readonly unknown: readonly string[];
  /** 'no_sn': no column with the serial number; lines without one are counted, not imported. */
  readonly problem: 'empty' | 'no_sn' | null;
  readonly withoutSn: number;
}

export function readDeviceList(text: string): DeviceList {
  const lines = text
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)
    .filter((l) => l.trim() !== '');
  const [head, ...body] = lines;
  const none = { rows: [], unknown: [], withoutSn: 0 };
  if (head === undefined || body.length === 0) return { ...none, problem: 'empty' };
  const separator = ['\t', ';', ','].find((s) => head.includes(s)) ?? '\t';
  const names = cells(head, separator);
  const fields = names.map((name) =>
    (Object.keys(COLUMNS) as DeviceField[]).find((f) => COLUMNS[f].includes(name.toLowerCase())),
  );
  if (!fields.includes('sn')) return { ...none, problem: 'no_sn' };
  const rows = body.map((line) => {
    const row: Partial<Record<DeviceField, string>> = {};
    cells(line, separator).forEach((value, n) => {
      const field = fields[n];
      if (field && value !== '') row[field] = field === 'status' ? value.toLowerCase() : value;
    });
    return row;
  });
  const usable = rows.filter((r): r is DeviceListRow => r.sn !== undefined);
  return {
    rows: usable,
    unknown: names.filter((name, n) => name !== '' && fields[n] === undefined),
    problem: null,
    withoutSn: rows.length - usable.length,
  };
}
