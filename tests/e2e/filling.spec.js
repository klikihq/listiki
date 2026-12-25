import { readFileSync } from 'node:fs';
import { test, expect } from './extension.js';

const icon = `data:image/png;base64,${readFileSync(new URL('../../icons/icon-128.png', import.meta.url)).toString('base64')}`;
const product = {
  name: 'Fernwick Notes', url: 'https://fernwick.example/', categories: ['Productivity', 'Writing'], tags: ['notes', 'meetings', 'writing', 'teams'],
  pricing: 'Freemium', company: 'Fernwick Studio', country: 'New Zealand', city: 'Wellington', contactName: 'Robin Vale', email: 'hello@fernwick.example',
  social: { x: 'https://x.com/fernwick' }, competitors: ['Paperlark', 'Inkwell Desk'],
  versions: [{
    tagline: 'Meeting notes that write themselves for you',
    short: 'Fernwick turns meetings into tidy notes, so teams remember what they agreed and who does what next, every time.',
    long: 'Fernwick turns meetings into tidy notes. Record a call and get a summary.\n\nEvery decision is kept with its owner. Search across all of your notes in a second. Share them with one link, and keep everyone in step without another meeting.',
  }],
  logo: { name: 'logo.png', type: 'image/png', dataUrl: icon }, screenshot: { name: 'screen.png', type: 'image/png', dataUrl: icon },
};
test.use({ starter: { products: [product] } });

// Launches just the named directories and returns their pages.
async function launch(page, context, ...names) {
  await page.evaluate(async (wanted) => {
    const { products } = await chrome.storage.local.get('products');
    const directories = await (await fetch('/data/directories.json')).json();
    const entries = directories.map(({ id, name }) => [id, { selected: wanted.includes(name) }]);
    await chrome.storage.local.set({ tracker: { [products[0].id]: Object.fromEntries(entries) } });
  }, names);
  const opened = [];
  context.on('page', (tab) => opened.push(tab));
  await page.getByRole('button', { name: `Launch next ${names.length}` }).click();
  await expect.poll(() => opened.length).toBe(names.length);
  for (const tab of opened) await tab.locator('#listiki-panel').waitFor({ state: 'attached' });
  return opened;
}
const state = (tab, id) => tab.locator(`#${id}`).getAttribute('data-listiki');

test('simple form: right values, limits, uploads, outlines and nothing submitted', async ({ page, context, sites }) => {
  const [tab] = await launch(page, context, 'Fazier');
  await expect(tab.getByLabel('Startup name')).toHaveValue('Fernwick Notes');
  await expect(tab.locator('#site')).toHaveValue('https://fernwick.example/');
  await expect(tab.locator('#line')).toHaveValue('Meeting notes that write themselves for you');
  await expect(tab.locator('#brief')).toHaveValue('Meeting notes that write themselves for you');
  const about = await tab.locator('#about').inputValue();
  expect(about.length).toBeLessThanOrEqual(200);
  expect(about).toMatch(/^Fernwick turns meetings into tidy notes\. .*in a second\.$/s);
  await expect(tab.locator('#tags')).toHaveValue('notes, meetings, writing');
  await expect(tab.locator('#category')).toHaveValue('2');
  await expect(tab.locator('#pricing')).toHaveValue('Free & Paid');
  await expect(tab.locator('#country')).toHaveValue('us'); // already had an answer
  await expect(tab.locator('#twitter')).toHaveValue('@fernwick');
  await expect(tab.locator('#person')).toHaveValue('Robin Vale');
  await expect(tab.locator('#email')).toHaveValue('hello@fernwick.example');
  for (const id of ['logo', 'shot']) expect(await tab.locator(`#${id}`).evaluate((node) => node.files.length)).toBe(1);
  expect(await tab.locator('#logo').evaluate((node) => node.files[0].size)).toBe(Buffer.from(icon.split(',')[1], 'base64').length);
  expect(await state(tab, 'site')).toBe('filled');
  await expect(tab.locator('#site')).toHaveCSS('outline-color', 'rgb(10, 143, 90)');
  await expect(tab.locator('#listiki-panel')).toContainText('submit it yourself');
  expect(sites.submitted).toEqual([]);
});

test('every "must never" rule', async ({ page, context, sites }) => {
  const [tab] = await launch(page, context, 'Launching Next');
  await expect(tab.locator('#website')).toHaveValue('https://fernwick.example/');
  const check = async () => {
    for (const id of ['news-email', 'line', 'sum', 'captcha', 'pass', 'otp', 'card', 'coupon', 'mine', 'video', 'demo', 'colour', 'title', 'trap1', 'trap2', 'trap3']) {
      await expect(tab.locator(`#${id}`), id).toHaveValue('');
    }
    await expect(tab.locator('[name=q]')).toHaveValue('');
    await expect(tab.locator('#news [name=name]')).toHaveValue('');
    expect(await tab.locator('input:checked').count()).toBe(0);
    expect(sites.submitted).toEqual([]);
  };
  await check();
  for (const id of ['line', 'sum', 'captcha', 'pass', 'otp', 'card', 'mine', 'video', 'demo', 'colour']) expect(await state(tab, id), id).toBe('needs');
  expect(await tab.locator('label:has(#terms), #terms').evaluateAll((nodes) => nodes.some((node) => node.dataset.listiki === 'needs'))).toBe(true);
  for (const id of ['news-email', 'updates', 'trap1', 'trap2', 'trap3']) expect(await state(tab, id), id).toBeNull();

  // What the user typed stays, including after "Fill again", and an emptied field is not refilled on its own.
  await tab.locator('#typed').fill('My own name');
  await tab.locator('#about').fill('');
  await tab.locator('#main').evaluate((form) => form.append(document.createElement('p')));
  await tab.waitForTimeout(700);
  await expect(tab.locator('#about')).toHaveValue('');
  await tab.getByRole('button', { name: 'Fill again' }).click();
  await expect(tab.locator('#about')).toHaveValue(/^Fernwick/);
  await expect(tab.locator('#typed')).toHaveValue('My own name');
  await check();
});

const HARD = ['words', 'hint', 'answer', 'new-pass', 'code', 'card-name', 'card', 'billing', 'digest', 'search', 'unknown', 'footer-email'];
async function checkHardRules(tab, sites) {
  for (const id of HARD) await expect(tab.locator(`#${id}`), id).toHaveValue('');
  for (const box of await tab.locator('.digit').all()) await expect(box).toHaveValue('');
  for (const id of ['terms', 'privacy']) await expect(tab.locator(`#${id}`)).not.toBeChecked();
  await expect(tab.locator('#ticked')).toBeChecked();
  await expect(tab.locator('#switch')).toHaveAttribute('aria-checked', 'false');
  expect(sites.submitted).toEqual([]);
}

test('harder versions of every "must never" rule', async ({ page, context, sites }) => {
  const [tab] = await launch(page, context, 'AlternativeTo');
  await expect(tab.locator('#website')).toHaveValue('https://fernwick.example/');
  await checkHardRules(tab, sites);
  for (const id of ['words', 'hint', 'answer', 'new-pass', 'code', 'card-name', 'card', 'billing', 'unknown']) expect(await state(tab, id), id).toBe('needs');
  await expect(tab.locator('#listiki-panel')).toContainText('CAPTCHA');
  expect(await tab.evaluate(() => window.acted)).toEqual([]);
  await tab.getByRole('button', { name: 'Fill again' }).click();
  await tab.waitForTimeout(500);
  await checkHardRules(tab, sites);
});

test('text typed before filling starts is kept', async ({ page, context, worker, sites }) => {
  const tab = await context.newPage();
  await tab.goto('https://fazier.com/submit');
  await tab.locator('#site').fill('https://typed-by-hand.example/');
  await tab.locator('#line').fill('My own line');
  await worker.evaluate(async () => {
    const [target] = await chrome.tabs.query({ url: 'https://fazier.com/*' });
    chrome.contextMenus.onClicked.dispatch({ menuItemId: 'fill', frameId: 0, pageUrl: target.url }, target);
  });
  await expect(tab.getByLabel('Startup name')).toHaveValue('Fernwick Notes');
  await expect(tab.locator('#site')).toHaveValue('https://typed-by-hand.example/');
  await expect(tab.locator('#line')).toHaveValue('My own line');
  expect(sites.submitted).toEqual([]);
});

test('product details are never sent anywhere, and only launched sites are opened', async ({ page, context, sites }) => {
  await launch(page, context, 'Fazier', 'AlternativeTo');
  await page.waitForTimeout(1000);
  expect(sites.requests.length).toBeGreaterThan(0);
  expect(sites.requests.filter(({ text }) => /fernwick|robin vale/i.test(text))).toEqual([]);
  // Chrome itself calls Google in the background. Nothing else may be contacted.
  const hosts = new Set(sites.requests.map(({ hostname }) => hostname).filter((name) => !/(^|\.)(google|googleapis|gvt1|gstatic)\.com$/.test(name)));
  expect([...hosts].sort()).toEqual(['alternativeto.net', 'captcha.example', 'fazier.com']);
});

test('three steps: fills fields as they appear', async ({ page, context, sites }) => {
  const [tab] = await launch(page, context, 'Startup Buffer');
  await expect(tab.locator('#name')).toHaveValue('Fernwick Notes');
  await tab.getByRole('button', { name: 'Next', exact: true }).click();
  await expect(tab.locator('#tagline')).toHaveValue(/^Meeting notes/);
  await tab.getByRole('button', { name: 'Next', exact: true }).click();
  await expect(tab.locator('#rivals')).toHaveValue('Paperlark, Inkwell Desk');
  expect(await tab.locator('#shot').evaluate((node) => node.files.length)).toBe(1);
  expect(sites.submitted).toEqual([]);
});

test('odd markup seen on real sites', async ({ page, context, sites }) => {
  const [tab] = await launch(page, context, 'SoftwareSuggest');
  await expect(tab.locator('[name=startupname]')).toHaveValue('Fernwick Notes');
  await expect(tab.locator('[name=startupurl]')).toHaveValue('https://fernwick.example/'); // started as "https://"
  await expect(tab.locator('[name=description]')).toHaveValue('Meeting notes that write themselves for you');
  await expect(tab.locator('#full')).toHaveValue(product.versions[0].long);
  await expect(tab.locator('[name=tags]')).toHaveValue('');  // asks for 5-10 tags, the product has 4
  await expect(tab.locator('[name=user]')).toHaveValue('Robin Vale');
  await expect(tab.locator('[name=email]')).toHaveValue('hello@fernwick.example');
  await expect(tab.locator('[name=math]')).toHaveValue('');
  await expect(tab.locator('#person')).toHaveValue(''); // a bare "Name" beside an email could be a person
  await expect(tab.locator('#work')).toHaveValue('hello@fernwick.example');
  await expect(tab.locator('#org')).toHaveValue('Fernwick Studio');
  await expect(tab.locator('#address')).toHaveValue('https://fernwick.example/');
  expect(sites.submitted).toEqual([]);
});

test('React form keeps the values, and a logo is uploaded once', async ({ page, context, sites }) => {
  const [tab] = await launch(page, context, 'Uneed');
  const read = async () => JSON.parse(await tab.locator('#state').textContent());
  await expect.poll(read).toEqual({
    name: 'Fernwick Notes', website: 'https://fernwick.example/', tagline: 'Meeting notes that write themselves for you', pricing: 'fm', files: 1,
  });
  await tab.getByRole('button', { name: 'Fill again' }).click();
  await tab.waitForTimeout(700);
  expect((await read()).files).toBe(1);
  expect(sites.submitted).toEqual([]);
});

test('upload boxes: clear ones are filled, unclear ones are left', async ({ page, context, worker, sites }) => {
  const [tab] = await launch(page, context, 'Peerlist Launchpad');
  const file = (on, id) => on.locator(`#${id}`).evaluate((node) => [...node.files].map(({ name }) => name));
  expect(await file(tab, 'browse')).toEqual(['logo.png']);
  expect(await file(tab, 'beside')).toEqual(['screen.png']);
  for (const id of ['cover', 'press', 'plain', 'either', 'later']) expect(await file(tab, id), id).toEqual([]);
  for (const id of ['cover', 'press', 'plain', 'either']) expect(await state(tab, id), id).toBe('needs');

  const other = await context.newPage();
  await other.goto('https://peerlist.io/launchpad?other');
  await worker.evaluate(async () => {
    const [target] = await chrome.tabs.query({ url: 'https://peerlist.io/*other' });
    chrome.contextMenus.onClicked.dispatch({ menuItemId: 'fill', frameId: 0, pageUrl: target.url }, target);
  });
  await expect.poll(() => file(other, 'silent')).toEqual(['logo.png']);
  expect(await file(other, 'both')).toEqual(['screen.png']);
  expect(sites.submitted).toEqual([]);
});

test('Dropzone upload: filled once, when its step opens', async ({ page, context, sites }) => {
  const [tab] = await launch(page, context, 'Product Hunt');
  await expect(tab.locator('#website')).toHaveValue('https://fernwick.example/');
  await expect(tab.locator('#got')).toHaveText('');
  await tab.locator('#next').click();
  await expect(tab.locator('#got')).toHaveText('screen.png');
  await expect(tab.locator('#listiki-panel .filled')).toContainText('Screenshot');
  await tab.getByRole('button', { name: 'Fill again' }).click();
  await tab.waitForTimeout(600);
  await expect(tab.locator('#got')).toHaveText('screen.png');
  expect(sites.submitted).toEqual([]);
});

test('login page: waits, then fills once the user is back', async ({ page, context, sites }) => {
  const [tab] = await launch(page, context, 'PeerPush');
  await expect(tab.locator('#listiki-panel')).toContainText('Log in first');
  await expect(tab.locator('#email')).toHaveValue('');
  await expect(tab.locator('#password')).toHaveValue('');
  await tab.getByRole('link').click();
  await expect(tab.locator('#site')).toHaveValue('https://fernwick.example/');
  expect(sites.submitted).toEqual([]);
});

test('by-hand sites are not filled, and details can be copied', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  const [tab] = await launch(page, context, 'SaaSHub');
  await expect(tab.locator('#listiki-panel')).toContainText('by hand');
  await expect(tab.locator('#site')).toHaveValue('');
  await tab.bringToFront();
  await tab.getByRole('button', { name: 'Copy', exact: true }).nth(1).click();
  await expect(tab.getByRole('button', { name: 'Copied' })).toBeVisible();
  expect(await tab.evaluate(() => navigator.clipboard.readText())).toBe('https://fernwick.example/');
});

test('"Submitted, next" and "Skip" update the tracker and move on; finished tabs can be closed', async ({ page, context, sites }) => {
  const [first, second] = await launch(page, context, 'Startup Buffer', 'Fazier');
  const active = () => page.evaluate(async () => (await chrome.tabs.query({ active: true, currentWindow: true }))[0].url);
  // The page cannot press the panel's buttons itself.
  await first.evaluate(() => [...document.querySelector('#listiki-panel').shadowRoot.querySelectorAll('button')].forEach((button) => button.click()));
  await first.waitForTimeout(300);
  await expect(page.getByLabel('Status of Startup Buffer')).toHaveValue('opened');

  await first.getByRole('button', { name: 'Submitted, next' }).click();
  await expect(page.getByLabel('Status of Startup Buffer')).toHaveValue('submitted');
  await expect.poll(active).toContain('fazier.com');
  await second.getByRole('button', { name: 'Skip' }).click();
  await expect(page.getByLabel('Status of Fazier')).toHaveValue('skipped');
  await expect.poll(active).toContain('dashboard/index.html');
  await second.reload();
  await second.waitForTimeout(500);
  await expect(second.locator('#site')).toHaveValue('');
  await page.getByRole('button', { name: 'Close 2 finished tabs' }).click();
  await expect.poll(() => first.isClosed() && second.isClosed()).toBe(true);
  expect(sites.submitted).toEqual([]);
  expect(page.problems).toEqual([]);
});

test('right-click action fills a page that was not launched', async ({ page, context, worker }) => {
  const tab = await context.newPage();
  await tab.goto('https://fazier.com/submit');
  await expect(tab.locator('#site')).toHaveValue('');
  await worker.evaluate(async () => {
    const [target] = await chrome.tabs.query({ url: 'https://fazier.com/*' });
    chrome.contextMenus.onClicked.dispatch({ menuItemId: 'fill', frameId: 0, pageUrl: target.url }, target);
  });
  await expect(tab.locator('#site')).toHaveValue('https://fernwick.example/');
  await expect(tab.getByRole('button', { name: 'Submitted, next' })).toHaveCount(0);
});
