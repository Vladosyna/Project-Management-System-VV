// Takes the pictures of docs/guide from the real app with the invented programme of story.ts.
import { appendFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { randomBytes, randomUUID } from 'node:crypto';
import { expect, test, type Browser, type Page } from '@playwright/test';
import { inviteUser } from '@ocs/core/identity';
import { createRuntime } from '@ocs/core/runtime';
import { acceptInvite } from '../accept-invite.ts';
import { tellStory, type People, type Person } from './story.ts';

const IMG = path.resolve(import.meta.dirname, '../../../docs/guide/img');
/** The tallest picture: a longer page is cut, the text says what is below. */
const MAX_HEIGHT = 1150;
/** The bar on top stays in view while scrolling: in the picture of one block it would lie on it. */
const BAR = '.ocs-topbar { position: static !important; }';
const PASSWORD = randomUUID();
/** Made-up people; two of each kind of work are enough. */
const NAMES: Readonly<Record<Person, [name: string, role: string]>> = {
  admin: ['Ola Admin', 'admin'],
  director: ['Dina Moss', 'director'],
  pm: ['Mara Lind', 'pm'],
  pm2: ['Teo Brandt', 'pm'],
  sales: ['Ines Vale', 'sales'],
  sponsor: ['Hugo Stern', 'sponsor'],
  rnd: ['Wen Lake', 'rnd'],
  finance: ['Fay Coin', 'finance'],
};
let client = 0;
async function join(browser: Browser, token: string, name: string, picture = false): Promise<Page> {
  const context = await browser.newContext({
    ...{ deviceScaleFactor: 2, viewport: { width: 1280, height: 800 } },
    extraHTTPHeaders: { 'x-e2e-client': `10.0.2.${String(++client)}` },
  });
  const page = await context.newPage();
  await page.goto(`/accept-invitation#${token}`);
  if (picture) await take(page, 'sign-up');
  await acceptInvite(page, name, PASSWORD);
  return page;
}

type Do = (page: Page) => Promise<unknown>;
/** The whole page, or only the block with this heading. */
type Shot = [file: string, who: Person, path: string, before?: Do | null, block?: string | RegExp];
const button = (name: string | RegExp) => (page: Page) => page.getByRole('button', { name }).first().click();
const tab = (name: string) => (page: Page) => page.getByRole('tab', { name, exact: true }).click();
const fold = (name: string) => (page: Page) => page.locator('summary', { hasText: name }).first().click();
/** Picks the client (and country) of a screen that starts empty. */
const choose =
  (...picks: [label: string, option: number][]): Do =>
  async (page) => {
    for (const [label, index] of picks) {
      await page.getByLabel(label, { exact: true }).first().selectOption({ index });
      await page.waitForLoadState('networkidle');
    }
  };
const openHistory: Do = async (page) => {
  await button('History')(page);
  await fold('What changed')(page);
};
const select: Do = async (page) => {
  for (const name of ['CLIENTA-PT-OPO-001', 'CLIENTA-PT-BRG-001'])
    await page.getByRole('row').filter({ hasText: name }).getByRole('checkbox').check();
};

async function take(page: Page, file: string, block?: string | RegExp) {
  await page.waitForLoadState('networkidle');
  if (process.env.GUIDE_TEXT)
    await appendFile(process.env.GUIDE_TEXT, `\n#### ${file}\n${await page.locator('body').innerText()}\n`);
  if (block) {
    const part = page
      .getByRole('region', { name: block })
      .or(page.getByRole('complementary', { name: block }))
      .first();
    await part.screenshot({
      path: path.join(IMG, `${file}.jpg`),
      type: 'jpeg',
      quality: 60,
      animations: 'disabled',
      style: BAR,
    });
    return;
  }
  const height = await page.evaluate(() => document.documentElement.scrollHeight);
  const { width } = page.viewportSize() ?? { width: 1280 };
  await page.screenshot({
    ...{
      path: path.join(IMG, `${file}.jpg`),
      type: 'jpeg',
      quality: 60,
      fullPage: true,
      animations: 'disabled',
    },
    clip: { x: 0, y: 0, width, height: Math.min(height, MAX_HEIGHT) },
  });
}

test('pictures of the guide', async ({ browser }) => {
  await mkdir(IMG, { recursive: true });
  const rt = createRuntime({
    databaseUrl: process.env.OCS_E2E_DATABASE_URL ?? '',
    auth: { secret: randomBytes(32).toString('hex'), baseURL: 'http://localhost' },
  });
  const pages = {} as Record<Person, Page>;
  const people = {} as Record<Person, string>;
  const idOf = async (page: Page) =>
    ((await (await page.request.get('/api/me')).json()) as { id: string }).id;
  pages.admin = await join(browser, process.env.OCS_E2E_INVITE_TOKEN ?? '', NAMES.admin[0]);
  people.admin = await idOf(pages.admin);
  const inviter = { id: people.admin, kind: 'staff' as const, clientIds: [], roles: ['admin' as const] };
  for (const who of Object.keys(NAMES) as Person[]) {
    if (who === 'admin') continue;
    const [name, role] = NAMES[who];
    const email = `${name.split(' ')[0]?.toLowerCase() ?? ''}@example.test`;
    const { token } = await rt.kernel.execute(inviteUser, inviter, { email, roles: [role] }, 'test');
    pages[who] = await join(browser, token, name, who === 'pm');
    people[who] = await idOf(pages[who]);
  }
  const ids = await tellStory(rt, people satisfies People);
  const site = (id: string, part: string) => `/sites/${id}/${part}`;
  const shots: Shot[] = [
    ['today', 'pm', '/'],
    ['today-team', 'director', '/actions'],
    ['blockers', 'director', '/blockers'],
    ['projects', 'director', '/projects'],
    ['projects-selected', 'director', '/projects', select],
    ['column-filter', 'director', '/projects', button(/^Filter: Project ID/)],
    ['mark-installed', 'director', '/projects', (p) => select(p).then(() => button(/^Mark as installed/)(p))],
    ['new-store', 'admin', '/projects', (page) => page.getByRole('button', { name: 'Add a store' }).click()],
    ['schedule', 'pm', '/installation-schedule'],
    ['decisions', 'pm', '/proposals'],
    ['decisions-records', 'director', '/proposals?tab=records'],
    ['decisions-decided', 'director', '/proposals?tab=decided', fold('more')],
    ['decisions-questions', 'director', '/proposals?tab=questions'],
    ['cases', 'pm', '/cases'],
    ['case-open', 'pm', `/cases?case=${ids.caseId}`],
    ['letters', 'pm', '/case-mail', (p) => p.getByText('Old Mill: ladder and access').first().click()],
    ['tickets', 'pm', '/tickets', (p) => p.getByText('Report shows no data for Sunday').first().click()],
    ['live-changes', 'pm', '/live-changes'],
    ['team-figures', 'pm', '/team-figures'],
    ['commercial', 'director', '/commercial'],
    ['client-quotations', 'director', '/client-quotations'],
    ['country-compliance', 'director', '/country-compliance', choose(['Client', 1])],
    ['installation-costs', 'director', '/installation-costs?country=PT'],
    ['shipments', 'pm', '/shipments', (p) => p.getByText('EXAMPLE-AWB-2').first().click()],
    ['device-check', 'director', '/device-check'],
    ['installer-stock', 'pm', '/installers', null, 'Installer stock'],
    ['installer-terms', 'director', '/installers', null, 'Installer terms'],
    ['weekly-report', 'director', '/weekly-report', choose(['Client', 1])],
    ['client-overview', 'director', '/client-overview', choose(['Client', 1])],
    ['company-feed', 'director', '/company-feed', choose(['Company', 1])],
    ['intake-register', 'director', '/intake-register'],
    ['wiki', 'pm', '/knowledge'],
    ['wiki-article', 'pm', '/knowledge/w/G6S%20sensor'],
    ['wiki-history', 'rnd', '/knowledge/w/Store%20network', openHistory],
    ['knowledge', 'pm', '/capabilities'],
    ['agents', 'pm', '/agents'],
    ['store-overview', 'pm', site(ids.mill, 'overview')],
    ['store-installation', 'pm', site(ids.mill, 'installation')],
    ['store-technical', 'pm', site(ids.harbour, 'technical')],
    ['store-commercial', 'pm', site(ids.harbour, 'commercial')],
    ['store-open', 'pm', site(ids.mill, 'open')],
    ['store-discussion', 'pm', site(ids.harbour, 'discussion')],
    ['store-files', 'pm', site(ids.harbour, 'files')],
    ['store-lifecycle', 'pm', site(ids.mill, 'lifecycle')],
    ['store-intake-review', 'director', site(ids.cedar, 'intake')],
    ['store-intake-draft', 'sales', site(ids.windmill, 'intake')],
    ['store-intake-conditions', 'sponsor', site(ids.mill, 'intake')],
    ['store-form', 'pm', site(ids.mill, 'forms')],
    ['store-card', 'pm', site(ids.windmill, 'forms')],
    ['store-settings', 'director', site(ids.mill, 'overview'), null, 'Settings'],
    ['device-log', 'rnd', site(ids.harbour, `devices/${ids.sn1}`)],
    ['site-page', 'pm', `/installer-page/${ids.mill}`],
    ['form-open-case', 'pm', '/cases', button('Open a case'), 'Open a case'],
    ['form-shipment', 'pm', '/shipments', button('New shipment'), 'New shipment'],
    ['form-quotation', 'director', '/client-quotations', button('New quotation')],
    ['form-costs', 'director', '/installation-costs', button('Record a quote or invoice')],
    ['form-schedule', 'pm', '/installation-schedule', button('Plan a store')],
    ['form-correct', 'pm', site(ids.mill, 'lifecycle'), button(/^Correct/)],
    ['form-step', 'pm', site(ids.mill, 'lifecycle'), button('Record a step')],
    [
      'form-card-complete',
      'pm',
      site(ids.windmill, 'lifecycle'),
      (p) =>
        button('Record a step')(p).then(async () => {
          await p.getByLabel('Step', { exact: true }).selectOption('card_complete');
        }),
      'Record a step',
    ],
    ['form-date', 'pm', site(ids.arcade, 'lifecycle'), button('Plan the date')],
    ['form-visit', 'pm', site(ids.mill, 'discussion'), button('Record a visit')],
    ['form-import', 'pm', site(ids.harbour, 'technical'), button('Import a device list')],
    ['form-link-device', 'pm', site(ids.mill, 'installation'), button('Link device')],
    ['store-proposal', 'pm', site(ids.mill, 'technical'), null, 'Installation plan'],
    ['store-installers', 'pm', site(ids.mill, 'technical'), null, 'Installers'],
    ['store-installers-done', 'director', site(ids.harbour, 'technical'), null, 'Installers'],
    ['store-accuracy', 'pm', site(ids.harbour, 'technical'), null, 'Accuracy tests'],
    ['store-letter', 'pm', site(ids.lantern, 'commercial'), null, /^Letter of commitment/],
    ['store-values', 'pm', site(ids.mill, 'overview'), null, 'Values to check'],
    ['store-notes', 'pm', site(ids.mill, 'overview'), null, /notes/i],
    ['store-installed', 'director', site(ids.harbour, 'lifecycle')],
    ['admin-users', 'admin', '/admin'],
    ['admin-partners', 'director', '/admin', tab('Partners')],
    ['admin-systems', 'director', '/admin', tab('Client systems')],
    ['admin-gates', 'director', '/admin', tab('Gate templates')],
    ['admin-form', 'director', '/admin', tab('Market Input template')],
    [
      'admin-quotation',
      'director',
      '/admin',
      (p) => tab('Quotation settings')(p).then(() => choose(['Client', 1])(p)),
    ],
    ['admin-network', 'admin', '/admin', tab('Network')],
    ['admin-dingtalk', 'admin', '/admin', tab('DingTalk')],
    ['admin-ai', 'admin', '/admin', tab('AI connections')],
  ];
  const out = await browser.newPage({ deviceScaleFactor: 2, viewport: { width: 1000, height: 640 } });
  await out.goto('/login');
  await take(out, 'sign-in');
  // Four pages at a time, whoever they belong to.
  const failed: string[] = [];
  const queue = [...shots];
  const work = async () => {
    for (let next = queue.shift(); next; next = queue.shift()) {
      const [file, who, to, before, block] = next;
      const page = await pages[who].context().newPage();
      page.setDefaultTimeout(8000);
      try {
        await page.goto(to);
        await page.waitForLoadState('networkidle');
        if (before) await before(page);
        await take(page, file, block);
      } catch (e) {
        failed.push(`${file}: ${e instanceof Error ? (e.message.split('\n')[0] ?? '') : String(e)}`);
      }
      await page.close();
    }
  };
  await Promise.all([work(), work(), work(), work()]);
  const phone = pages.pm;
  await phone.setViewportSize({ width: 390, height: 800 });
  for (const [file, to] of [
    ['phone-today', '/'],
    ['phone-store', site(ids.mill, 'overview')],
  ] as const) {
    await phone.goto(to);
    await take(phone, file);
  }
  await ids.tellCalibrations();
  await rt.close();
  await pages.rnd.setViewportSize({ width: 1500, height: 800 });
  await pages.rnd.goto('/projects?view=calibration');
  await expect(pages.rnd.getByText('Can be calibrated now').first()).toBeVisible();
  await take(pages.rnd, 'calibration');
  await pages.rnd.goto('/projects?view=cameras');
  await expect(pages.rnd.getByText('2 not on the platform').first()).toBeVisible();
  await take(pages.rnd, 'cameras-to-check');
  expect(failed).toEqual([]);
});
