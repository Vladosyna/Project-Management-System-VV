import { expect, it } from 'vitest';
import { translate, type MessageKey } from '@ocs/i18n';
import { alertText, ruleOf } from '../alert-text.ts';
import { sourceLabel } from '../source.ts';

const say = (language: 'en' | 'zh') => (key: MessageKey, values?: Record<string, string>) =>
  translate(language, key, values);
const alert = (ref: string, title: string, projectId: string | null = 'CLIENTA-PT-LIS-001') => ({
  projectId,
  title,
  source: { kind: 'alert', ref },
});

it('an alert reads as the sentence of its rule, in the language of the screen', () => {
  const a = alert('R50:x', 'CLIENTA-PT-LIS-001: installed with an approved DPIA, not calibrated yet (R50)');
  expect(alertText(say('en'), 'en', a)).toBe('Can be calibrated: installed, DPIA approved');
  expect(alertText(say('zh'), 'zh', a)).toBe('可以校准：已安装，DPIA 已批准');
});

it('keeps the day of the installation and the case it is about', () => {
  const dated = alert('R9:x', 'CLIENTA-PT-LIS-001: installation 2099-01-05, readiness not confirmed (R9)');
  expect(alertText(say('en'), 'en', dated)).toMatch(/^Installation Mon 5 Jan 2099: /);
  const about = alert('R18:x', 'CS-0001: a camera is dark: no ETA 2 working days after it was taken (R18)');
  expect(alertText(say('en'), 'en', about)).toBe('CS-0001: a camera is dark: no ETA yet, set one');
});

it('what has facts of its own keeps them, without the Project ID and the rule', () => {
  const short = alert('R44:x', 'CLIENTA-PT-LIS-001: installation 2027-01-05, short 2 × CAM (R44)');
  expect(alertText(say('en'), 'en', short)).toMatch(/^Installation Tue 5 Jan.*: short of 2 × CAM$/);
  expect(alertText(say('en'), 'en', { ...short, source: { kind: 'manual', ref: null } })).toBe(short.title);
});

it('R53: the readiness check says which one it is and what is open, in the language of the screen', () => {
  const check = (left: string) =>
    alert(
      'R53:x:2027-01-05:14',
      `CLIENTA-PT-LIS-001: installation 2027-01-05, check readiness with the client (14 days before) — ${left} (R53)`,
    );
  expect(alertText(say('en'), 'en', check('still open: Ladder, Permits and 2 more'))).toMatch(
    /^Installation Tue 5 Jan.*, 14-day check: .* Still open: Ladder, Permits and 2 more$/,
  );
  expect(alertText(say('zh'), 'zh', check('no readiness checklist is open for the store'))).toMatch(
    /^安装日 .*提前 14 天检查：.*没有打开的就绪检查清单$/,
  );
  expect(alertText(say('en'), 'en', check('every item is settled, get the written confirmation'))).toMatch(
    /get the written confirmation$/,
  );
});

it('R54, R55: the card to check and the go/no-go to record read in the language of the screen', () => {
  const card = (left: string) =>
    alert(
      'R54:x:2026-12-03',
      `CLIENTA-PT-LIS-001: the site card came back 2026-12-03, check that it is complete and send the gaps to Sales in one list — ${left} (R54)`,
    );
  expect(alertText(say('en'), 'en', card('still missing: Address'))).toMatch(
    /^Site card back on Thu 3 Dec.* Still missing: Address$/,
  );
  expect(alertText(say('zh'), 'zh', card('no form with the site data is open in OCS'))).toMatch(/没有打开/);
  expect(alertText(say('en'), 'en', card('every required question is answered'))).toMatch(
    /record Card complete$/,
  );
  const go =
    'CLIENTA-PT-LIS-001: installation 2027-01-05, readiness is confirmed and no go/no-go is recorded';
  expect(alertText(say('en'), 'en', alert('R55:x:2027-01-05', `${go} — decide and record it (R55)`))).toMatch(
    /^Installation Tue 5 Jan.*: readiness is confirmed, record the go\/no-go$/,
  );
});

it('R57: the notice to the store names the day of the installation', () => {
  const a = alert(
    'R57:x:2027-02-10',
    'CLIENTA-PT-LIS-001: installation 2027-02-10 — tell security and the facility manager who comes, where and when (R57)',
  );
  expect(alertText(say('en'), 'en', a)).toMatch(/^Installation Wed 10 Feb.*: tell security/);
  expect(alertText(say('zh'), 'zh', a)).toMatch(/请提前通知安保/);
});

it('R56: an installation visit without a record names the day of the installation', () => {
  const a = alert(
    'R56:x:2027-01-08',
    'CLIENTA-PT-LIS-001: installed on 2027-01-08 and the installation visit has no record — record the visit under Discussion (R56)',
  );
  expect(alertText(say('en'), 'en', a)).toMatch(
    /^Installed on Fri 8 Jan.*: the installation visit has no record/,
  );
  expect(alertText(say('zh'), 'zh', a)).toMatch(/缺少安装到访记录/);
});

it('a PO that is exceeded and a store missing on the platform read in the language of the screen', () => {
  const po = (by: string) =>
    alert(
      'R41:x',
      `CLIENTA-PT-LIS-001: client PO 100.00 EUR exceeded (${by}) — check the PO or the pricing (R41)`,
    );
  expect(alertText(say('en'), 'en', po('calculated 120.00, quoted 130.00'))).toBe(
    'Client PO 100.00 EUR exceeded: its stores come to 120.00 by the price list, 130.00 quoted. Check the PO or the pricing',
  );
  expect(alertText(say('zh'), 'zh', po('quoted 130.00'))).toBe(
    '客户 PO 100.00 EUR 已超出：门店合计已报价 130.00。请检查 PO 或价格',
  );
  const closed = 'CLIENTA-PT-LIS-001: closed on the device platform, open in OCS — close it';
  expect(alertText(say('zh'), 'zh', alert('CLOSED:x', closed))).toMatch(/^设备平台上显示已关闭/);
  const setup = (gaps: string, end = '. Set it up on the platform, or ask the platform team') =>
    alert('SETUP:x:y', `CLIENTA-PT-LIS-001: not set up on the device platform — ${gaps}${end}`);
  expect(
    alertText(say('zh'), 'zh', setup('no entrance; cameras on neither an entrance nor a zone: A1, A2')),
  ).toBe(
    '设备平台上尚未设置：没有出入口；未绑定出入口或区域的摄像头：A1, A2。请在平台上设置，或联系平台团队',
  );
  // A long line is cut when it is stored: it still reads.
  expect(alertText(say('en'), 'en', setup('no camera on an entrance or a zone', ''))).toMatch(
    /^Not set up on the device platform: no camera on an entrance or a zone\. /,
  );
});

it('the source names the rule, never the key of the database', () => {
  expect(ruleOf({ kind: 'alert', ref: 'R50:abc:2026-12-01' })).toBe('R50');
  expect(sourceLabel(say('en'), { kind: 'alert', ref: 'R50:abc' })).toBe('Source: Rule R50');
  expect(sourceLabel(say('en'), { kind: 'alert', ref: 'COND:abc:def' })).toBe('Source: Alert');
  expect(sourceLabel(say('en'), { kind: 'mail', ref: 'id@example.com' })).toBe(
    'Source: Mail · id@example.com',
  );
});
