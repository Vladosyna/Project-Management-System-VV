// Live smoke test of the DingTalk app (D-46, E9), run by a person on their own machine — never in CI, never on a
// server. Secrets come from the environment only and are never printed. It:
//   1. gets an app token, finds the archive folder at the space root (read);
//   2. creates the folder `_OCS_SMOKE_TEST` at the space root and uploads `ocs-smoke.txt` into it twice
//      (the second time must become version 2, not a duplicate);
//   3. reads the second version back and compares it byte for byte (D-97: needs the read permission);
//   4. sends one work notice to the given staff DingTalk userId (yourself).
// Clean-up is manual: delete `_OCS_SMOKE_TEST` in DingTalk afterwards (OCS has no delete permission by design).
//
// PowerShell:
//   $env:OCS_DT_APP_KEY="<Client ID>"; $env:OCS_DT_APP_SECRET="<Client Secret>"; $env:OCS_DT_AGENT_ID="<AgentId>"
//   $env:OCS_DT_SPACE_ID="<spaceId>"; $env:OCS_DT_OPERATOR_UNION_ID="<unionId>"; $env:OCS_DT_NOTICE_USER_ID="<userId>"
//   pnpm exec tsx apps/worker/src/smoke/dingtalk.ts   (from the repo root)
import { createHash } from 'node:crypto';
import { createDingtalkDrive, readBack } from '../adapters/dingtalk-drive/index.ts';
import { createDingtalkNotices } from '../adapters/dingtalk-notices/index.ts';

const need = (name: string): string => {
  const v = process.env[name];
  if (!v) {
    console.error(`missing ${name}`);
    process.exit(2);
  }
  return v;
};

const appKey = need('OCS_DT_APP_KEY');
const appSecret = need('OCS_DT_APP_SECRET');
const drive = createDingtalkDrive({
  appKey,
  appSecret,
  spaceId: need('OCS_DT_SPACE_ID'),
  archiveFolderName: process.env.OCS_DT_ARCHIVE_NAME ?? '3-海外连锁项目资料归档',
  operatorUnionId: need('OCS_DT_OPERATOR_UNION_ID'),
});

const step = async <T>(name: string, run: () => Promise<T>): Promise<T> => {
  try {
    const r = await run();
    console.log(`OK   ${name}`);
    return r;
  } catch (e) {
    console.log(`FAIL ${name}: ${e instanceof Error ? e.message : 'error'}`);
    process.exit(1);
  }
};

const archive = await step('find archive folder at the space root', () => drive.root());
const top = await step('list archive folder', () => drive.list(archive));
console.log(`     ${String(top.length)} entries in the archive folder`);
const folder = await step('create _OCS_SMOKE_TEST at the space root', () =>
  drive.createFolder('0', '_OCS_SMOKE_TEST'),
);
const body = (n: number) =>
  new TextEncoder().encode(`OCS smoke test, upload ${String(n)}, ${new Date().toISOString()}\n`);
const v1 = await step('upload ocs-smoke.txt', () =>
  drive.upload(folder.id, 'ocs-smoke.txt', body(1), 'text/plain'),
);
const second = body(2);
const v2 = await step('upload again (must be a new version)', () =>
  drive.upload(folder.id, 'ocs-smoke.txt', second, 'text/plain'),
);
console.log(`     same file: ${String(v1.dentryId === v2.dentryId)}, versions ${v1.version} → ${v2.version}`);
console.log(`     link: ${v2.url}`);
const back = await step('read the file back (D-97)', () =>
  readBack(drive, v2.dentryId, {
    version: v2.version,
    sha256: createHash('sha256').update(second).digest('hex'),
    sizeBytes: second.byteLength,
  }),
);
console.log(`     result: ${back.state} (must be: same)`);
if (back.state !== 'same') process.exit(1);

const userId = process.env.OCS_DT_NOTICE_USER_ID;
if (userId) {
  const origin = process.env.OCS_PUBLIC_URL ?? 'https://ocs.example.test';
  const notices = createDingtalkNotices({
    appKey,
    appSecret,
    agentId: need('OCS_DT_AGENT_ID'),
    ocsOrigin: origin,
  });
  await step('send a work notice to yourself', () =>
    notices.send({
      staffUserIds: [userId],
      title: 'OCS smoke test',
      text: 'If you see this, OCS work notices reach DingTalk.',
      url: `${origin}/`,
    }),
  );
}
console.log('Done. Delete the folder _OCS_SMOKE_TEST in DingTalk by hand.');
