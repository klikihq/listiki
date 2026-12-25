import { readFile } from 'node:fs/promises';
import { test, expect } from './extension.js';

// Asks Chrome which site tabs exist.
const sites = (page) => page.evaluate(async () =>
  (await chrome.tabs.query({})).filter((tab) => /^https:/.test(tab.pendingUrl || tab.url)).map(({ id, url }) => ({ id, url })));
const openTabCount = (page) => page.evaluate(async () => (await chrome.tabs.query({})).length);
const row = (page, name) => page.locator('#rows tr').filter({ has: page.getByRole('link', { name, exact: true }) });

async function fillProduct(page) {
  await page.getByRole('tab', { name: 'Product' }).click();
  await page.getByRole('textbox', { name: 'Name', exact: true }).fill('Fernwick Notes');
  await page.getByLabel('Website').fill('fernwick.example');
  await page.getByLabel(/^Tagline/).fill('Meeting notes that write themselves');
  await expect(page.locator('#saved')).toHaveText('Saved.');
}

test('launch needs a product, opens tabs, and never more than 10', async ({ page }) => {
  const before = await openTabCount(page);
  await page.getByRole('button', { name: /^Launch next/ }).click();
  await expect(page.getByRole('status')).toContainText('product name and URL');
  await fillProduct(page);
  await page.getByRole('tab', { name: 'Directories' }).click();

  // Stand in for Chrome's own permission prompt, which a test cannot click.
  await page.evaluate(() => { chrome.permissions.request = async (ask) => { window.asked = ask; return true; }; });
  await page.locator('#import-file').setInputFiles({
    name: 'more.csv', mimeType: 'text/csv',
    buffer: Buffer.from('name,url\n' + Array.from({ length: 6 }, (_, i) => `Extra ${i},https://extra${i}.example/submit`).join('\n')),
  });
  await expect(page.getByRole('status')).toHaveText('6 added.');
  await expect(page.locator('#launch')).toHaveText('Launch next 10');
  await page.locator('#launch').dblclick();
  await expect.poll(async () => await openTabCount(page) - before).toBe(10);
  await expect(page.locator('#launch')).toBeDisabled();
  await expect(page.locator('#launch-note')).toContainText('10 tabs are open');
  expect((await page.evaluate(() => window.asked)).origins).toEqual(['https://extra0.example/*']);

  // Asking the background directly cannot get round the limit.
  const answer = await page.evaluate(async () => {
    const { products } = await chrome.storage.local.get('products');
    return Promise.all([1, 2].map(() => chrome.runtime.sendMessage({ type: 'launch', productId: products[0].id })));
  });
  expect(answer).toEqual([{ opened: 0 }, { opened: 0 }]);
  expect((await sites(page)).some((site) => site.url.includes('producthunt'))).toBe(false);
  await expect(row(page, 'Fazier').getByRole('combobox')).toHaveValue('opened');

  const closing = (await sites(page)).slice(0, 3).map((site) => site.id);
  await page.evaluate((ids) => chrome.tabs.remove(ids), closing);
  await expect(page.locator('#launch')).toHaveText('Launch next 3');
  await page.locator('#launch').click();
  await expect.poll(async () => await openTabCount(page) - before).toBe(10);
  expect(page.problems).toEqual([]);
});

test('status, listing link, filter, select all and export', async ({ page }) => {
  await fillProduct(page);
  await page.getByRole('tab', { name: 'Directories' }).click();
  await expect(row(page, 'Product Hunt').getByRole('checkbox')).not.toBeChecked();
  await row(page, 'Uneed').getByRole('combobox').selectOption('live');
  await page.getByLabel('Listing link on Uneed').fill('uneed.best/tool/fernwick');
  await page.getByLabel('Listing link on Uneed').press('Tab');
  await expect(row(page, 'Uneed').getByRole('link', { name: 'Open' })).toHaveAttribute('href', 'https://uneed.best/tool/fernwick');

  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export CSV' }).click();
  const file = await download;
  expect(file.suggestedFilename()).toBe('fernwick-notes-tracker.csv');
  expect(await readFile(await file.path(), 'utf8')).toContain('https://uneed.best/tool/fernwick');

  await page.getByLabel('Filter by status').selectOption('live');
  await expect(page.locator('#rows tr')).toHaveCount(1);
  await page.getByLabel('Filter by status').selectOption('');
  await page.getByLabel('Select all shown').check();
  await expect(row(page, 'Product Hunt').getByRole('checkbox')).toBeChecked();
  expect(page.problems).toEqual([]);
});

test('add and remove a directory', async ({ page }) => {
  const add = async (name, url) => {
    await page.getByRole('textbox', { name: 'Name', exact: true }).fill(name);
    await page.getByLabel('Submit page address').fill(url);
    await page.getByRole('button', { name: 'Add', exact: true }).click();
  };
  await page.getByRole('button', { name: 'Add directory' }).click();
  await add('Bad', 'javascript:alert(1)');
  await expect(page.locator('#add-error')).toContainText('https://');
  await add('Again', 'https://www.fazier.com/submit/');
  await expect(page.locator('#add-error')).toContainText('already');
  await add('<img src=x onerror=alert(1)>', 'extra.example/submit');
  await expect(page.getByRole('link', { name: '<img src=x onerror=alert(1)>' })).toBeVisible();
  page.on('dialog', (dialog) => dialog.accept());
  await page.getByRole('button', { name: /^Remove/ }).click();
  await expect(page.locator('#rows tr')).toHaveCount(10);
  expect(page.problems).toEqual([]);
});

test('products: autosave, versions, limits, images and separate trackers', async ({ page }) => {
  await fillProduct(page);
  await page.getByLabel(/^Tagline/).fill('x'.repeat(61));
  await expect(page.getByText('1 too long')).toBeVisible();
  await page.getByRole('button', { name: 'Version 2' }).click();
  await page.getByLabel(/^Tagline/).fill('Second version');
  await page.locator('input[name=logo]').setInputFiles(new URL('../../icons/icon-128.png', import.meta.url).pathname);
  await expect(page.getByAltText('Logo preview')).toBeVisible();
  await expect(page.locator('#saved')).toHaveText('Saved.');

  await page.getByRole('button', { name: 'New product' }).click();
  await expect(page.getByRole('textbox', { name: 'Name', exact: true })).toHaveValue('');
  // Switching straight after typing must not lose the text.
  await page.getByRole('textbox', { name: 'Name', exact: true }).fill('Second product');
  await page.locator('#product-switch').selectOption({ label: 'Fernwick Notes' });
  await expect(page.getByRole('textbox', { name: 'Name', exact: true })).toHaveValue('Fernwick Notes');
  await page.reload();
  await expect(page.locator('#product-switch option')).toHaveText(['Fernwick Notes', 'Second product']);
  await page.getByRole('tab', { name: 'Product' }).click();
  await expect(page.getByLabel('Website')).toHaveValue('https://fernwick.example/');
  await expect(page.getByAltText('Logo preview')).toBeVisible();
  await page.getByRole('button', { name: 'Version 2' }).click();
  await expect(page.getByLabel(/^Tagline/)).toHaveValue('Second version');
  expect(page.problems).toEqual([]);
});

test.describe('with a starter profile', () => {
  test.use({ starter: { products: [{ name: 'Starter product', url: 'https://starter.example' }] } });
  test('loads it on first install', async ({ page }) => {
    await expect(page.locator('#product-switch option')).toHaveText(['Starter product']);
  });
});

test.describe('with the full list', () => {
  test.use({ shortList: false });
  test('filter by category, select all shown, launch 10', async ({ page }) => {
    const before = await openTabCount(page);
    const all = JSON.parse(await readFile(new URL('../../data/directories.json', import.meta.url)));
    const ai = all.filter((item) => item.category === 'AI directory');
    await expect(page.locator('#rows tr')).toHaveCount(all.length);
    await fillProduct(page);
    await page.getByRole('tab', { name: 'Directories' }).click();
    await page.getByLabel('Select all shown').check();
    await page.getByLabel('Select all shown').uncheck();
    await expect(page.locator('#launch')).toBeDisabled();
    await page.getByLabel('Filter by category').selectOption('AI directory');
    await expect(page.locator('#rows tr')).toHaveCount(ai.length);
    await page.getByLabel('Select all shown').check();
    await expect(page.locator('#launch-note')).toContainText(`${ai.length} selected and still to do.`);
    await page.locator('#launch').click();
    await expect.poll(async () => await openTabCount(page) - before).toBe(10);
    const hosts = new Set(ai.map((item) => new URL(item.submitUrl).hostname));
    for (const site of await sites(page)) expect(hosts).toContain(new URL(site.url).hostname);
    expect(page.problems).toEqual([]);
  });
});

test.describe('before the user agrees', () => {
  test.use({ agree: false, starter: { products: [{ name: 'Fernwick Notes', url: 'https://fernwick.example/' }] } });
  test('nothing is opened or filled, and the question cannot be dismissed', async ({ page, context, worker }) => {
    const consent = page.locator('#consent');
    await expect(consent).toBeVisible();
    for (let i = 0; i < 3; i++) await page.keyboard.press('Escape');
    await expect(consent).toBeVisible();
    const before = await openTabCount(page);
    const answer = await page.evaluate(async () => {
      const { products } = await chrome.storage.local.get('products');
      return chrome.runtime.sendMessage({ type: 'launch', productId: products[0].id });
    });
    expect(answer.error).toContain('Agree');
    expect(await openTabCount(page)).toBe(before);

    const tab = await context.newPage();
    await tab.goto('https://fazier.com/submit');
    const fill = () => worker.evaluate(async () => {
      const [target] = await chrome.tabs.query({ url: 'https://fazier.com/*' });
      chrome.contextMenus.onClicked.dispatch({ menuItemId: 'fill', frameId: 0, pageUrl: target.url }, target);
    });
    await fill();
    await tab.waitForTimeout(500);
    await expect(tab.locator('#site')).toHaveValue('');

    await page.getByRole('button', { name: 'Agree and continue' }).click();
    await expect(consent).toBeHidden();
    await page.reload();
    await page.locator('#rows tr').first().waitFor();
    await expect(consent).toBeHidden();
    await fill();
    await expect(tab.locator('#site')).toHaveValue('https://fernwick.example/');
  });
});
