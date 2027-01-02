// What the device platform answers (Q7), run by a person on the server: the names of the fields of malls, stores, gates and
// devices, to find the one that says a store is calibrated. Read only. It prints field names, and for a mall's status and
// fields whose name speaks of a calibration also how often each value occurs; never another value, a name, a serial number or a secret.
//
//   cd <OCS folder> && set -a && . ~/ocs-shared/ocs.env && set +a && node --import tsx apps/worker/src/smoke/platform-fields.ts
import { createDevicePlatform, fieldsOf } from '../adapters/device-platform/index.ts';

const need = (name: string): string => {
  const v = process.env[name];
  if (!v) {
    console.error(`missing ${name}`);
    process.exit(2);
  }
  return v;
};
/** Malls asked per address: enough to see every field, few enough not to load the platform. */
const MALLS = 25;

const account = {
  username: need('OCS_PLATFORM_USERNAME'),
  password: need('OCS_PLATFORM_PASSWORD'),
  appkey: need('OCS_PLATFORM_APPKEY'),
};
const urls = need('OCS_PLATFORM_URL')
  .split(',')
  .map((u) => u.trim())
  .filter((u) => u !== '');
for (const [n, baseUrl] of urls.entries()) {
  const seen = new Map<string, unknown[]>();
  const platform = createDevicePlatform(
    { baseUrl, ...account },
    {
      onRaw: (path, rows) => {
        const kind = path.replace(/\?.*$/, '').replace(/^.*\//, '');
        seen.set(kind, [...(seen.get(kind) ?? []), ...rows]);
      },
    },
  );
  console.log(`address ${String(n + 1)} of ${String(urls.length)}`);
  try {
    for (const mall of (await platform.malls()).slice(0, MALLS)) {
      await platform.areas(mall.plazaUnid);
      await platform.gates(mall.plazaUnid);
      await platform.devices(mall.plazaUnid);
    }
  } catch (e) {
    console.log(`  stopped: ${e instanceof Error ? e.message.replace(/\?[^:]*/, '') : 'error'}`);
  }
  for (const [kind, rows] of seen) {
    const { names, calibration } = fieldsOf(rows);
    console.log(`  ${kind} (${String(rows.length)} rows): ${names.join(', ')}`);
    for (const line of calibration) console.log(`    ${line}`);
  }
}
