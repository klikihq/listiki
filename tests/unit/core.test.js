import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { APP_NAME, MAX_OPEN_TABS } from '../../core/config.js';
import { createStore, memoryArea } from '../../core/storage.js';
import { parseCsv, toCsv } from '../../core/csv.js';
import { cleanUrl, urlKey } from '../../core/url.js';
import { addDirectories, parseImport } from '../../core/directories.js';
import { addProduct, deleteProduct, initProducts, makeProduct, nextVersion } from '../../core/products.js';
import { freeSlots, launchQueue, setStatus, trackerCsv } from '../../core/tracker.js';

const json = async (path) => JSON.parse(await readFile(new URL(`../../${path}`, import.meta.url)));
const directories = await json('data/directories.json');
const manifest = await json('manifest.json');

test('manifest repeats the name and covers every built-in directory', () => {
  const origins = new Set(directories.map(({ submitUrl }) => `${new URL(submitUrl).origin}/*`));
  assert.deepEqual(manifest.host_permissions.filter((host) => !origins.has(host)), [], 'access that no directory needs');
  assert.equal(manifest.name, APP_NAME);
  for (const { submitUrl } of directories) {
    assert.ok(manifest.host_permissions.includes(`${new URL(submitUrl).origin}/*`), submitUrl);
  }
});

// A change here needs a good reason, new store answers and a new line in the README.
test('the extension asks for no other access, and loads no outside code', async () => {
  assert.deepEqual(manifest.permissions, ['storage', 'scripting', 'activeTab', 'contextMenus']);
  assert.deepEqual(manifest.optional_host_permissions, ['https://*/*']);
  for (const host of manifest.host_permissions) assert.match(host, /^https:\/\/[a-z0-9.-]+\.[a-z]+\/\*$/);
  for (const key of ['content_scripts', 'externally_connectable', 'web_accessible_resources', 'content_security_policy', 'optional_permissions', 'update_url', 'key']) assert.ok(!(key in manifest), key);
  const page = await readFile(new URL('../../dashboard/index.html', import.meta.url), 'utf8');
  assert.deepEqual([...page.matchAll(/<(?:script|link|iframe|img)[^>]*(?:src|href)="([^"]+)"/g)].map(([, url]) => url).filter((url) => /^(https?:)?\/\//.test(url)), []);
});

test('directory list is complete and has no duplicates', () => {
  const keys = ['id', 'name', 'submitUrl', 'cost', 'login', 'category', 'note', 'lastChecked'];
  for (const item of directories) for (const key of keys) assert.ok(key in item, `${item.id}.${key}`);
  assert.equal(new Set(directories.map((item) => item.id)).size, directories.length);
  assert.equal(new Set(directories.map((item) => urlKey(item.submitUrl))).size, directories.length);
  assert.equal(directories.find((item) => item.id === 'product-hunt').selectedByDefault, false);
  for (const item of directories) {
    assert.match(item.id, /^[a-z0-9-]+$/);
    assert.ok(item.submitUrl.startsWith('https://') && item.name && item.category, item.id);
    assert.ok(['free', 'freemium', 'paid', 'unknown'].includes(item.cost) && ['yes', 'no', 'unknown'].includes(item.login), item.id);
    // null means the page could not be opened to check it.
    assert.match(item.lastChecked ?? '2000-01-01', /^\d{4}-\d\d-\d\d$/);
    // Sites that want a badge, and sites for AI tools only, are never chosen for the user.
    if (/badge or link on your website/.test(item.note) || item.category === 'AI directory') assert.equal(item.selectedByDefault, false, item.id);
  }
});

test('csv survives quotes, commas, line breaks and formulas', () => {
  const rows = [{ name: 'A, "B"', note: 'one\r\ntwo' }, { name: '=1+1', note: '' }];
  const text = toCsv(['name', 'note'], rows);
  assert.ok(text.includes("'=1+1"));
  assert.deepEqual(parseCsv(`\uFEFF${text}`), rows);
});

test('addresses', () => {
  assert.equal(cleanUrl('example.com/submit'), 'https://example.com/submit');
  for (const bad of ['javascript:alert(1)', 'data:text/html,x', 'nonsense', '', 'https://a:b@example.com']) assert.equal(cleanUrl(bad), '', bad);
  assert.equal(cleanUrl('http://example.com', { httpsOnly: true }), '');
  assert.equal(urlKey('https://www.example.com/submit/'), urlKey('https://example.com/submit#top'));
});

test('import adds new rows, skips duplicates and bad rows, and never guesses', async () => {
  const store = createStore(memoryArea());
  const rows = parseImport('name,url,cost\nNew,https://new.example/submit,\nFazier,https://www.fazier.com/submit/,free\nBad,javascript:1,\n', 'list.csv');
  const result = await addDirectories(store, directories, rows);
  assert.deepEqual([result.added, result.duplicates, result.invalid], [1, 1, 1]);
  const [added] = await store.get('customDirectories');
  assert.deepEqual([added.cost, added.login], ['unknown', 'unknown']);
  assert.equal(parseImport('{"directories":[{"name":"x"}]}').length, 1);
  assert.throws(() => parseImport('{"a":1}'));
});

test('queue skips unselected and finished directories; slots never pass the limit', async () => {
  const store = createStore(memoryArea());
  await setStatus(store, 'p', 'fazier', 'live');
  const queue = launchQueue(directories, await store.get('tracker'), 'p').map((item) => item.id);
  assert.ok(!queue.includes('fazier') && !queue.includes('product-hunt'));
  assert.equal(queue.length, directories.filter((item) => item.selectedByDefault !== false).length - 1);
  assert.equal(freeSlots(Array(MAX_OPEN_TABS + 3)), 0);
  await assert.rejects(async () => setStatus(store, 'p', 'fazier', 'nope'));
});

test('text versions rotate, and too-long ones are not used', () => {
  const product = makeProduct({ versions: [{ tagline: 'a' }, { tagline: 'x'.repeat(61) }, { tagline: 'c' }] });
  assert.equal(nextVersion(product), 0);
  assert.equal(nextVersion(product, { a: { version: 0 } }), 2);
  assert.equal(nextVersion(product, { a: { version: 0 }, b: { version: 2 } }), 0);
  assert.equal(nextVersion(makeProduct()), undefined);
});

test('starter profile loads once only, with its images', async () => {
  const data = {};
  const store = createStore(memoryArea(data));
  const starter = async () => ({ products: [{ name: 'Fernwick Notes', logo: { name: 'l.png', dataUrl: 'data:,' } }] });
  await Promise.all([initProducts(store, starter), initProducts(store, starter)]);
  await initProducts(store, starter);
  assert.equal(data.products.length, 1);
  assert.deepEqual(Object.keys(data).filter((key) => key.startsWith('image:')), [`image:${data.products[0].id}:logo`]);
});

test('no starter gives a blank product; deleting clears tracker and images', async () => {
  const data = {};
  const store = createStore(memoryArea(data));
  await initProducts(store, () => Promise.reject(new Error('missing')));
  const product = await addProduct(store);
  await setStatus(store, product.id, 'fazier', 'opened');
  await store.set(`image:${product.id}:logo`, {});
  await deleteProduct(store, product.id);
  assert.equal(data.products.length, 1);
  assert.deepEqual(data.tracker, {});
  assert.ok(!Object.keys(data).some((key) => key.startsWith('image:')));
});

test('tracker export', () => {
  const csv = trackerCsv(directories, { p: { fazier: { status: 'live', listingUrl: 'https://fazier.com/x', version: 1 } } }, { id: 'p', name: 'Fernwick Notes' });
  const row = parseCsv(csv).find((item) => item.directory === 'Fazier');
  assert.deepEqual([row.status, row.listingUrl, row.textVersion], ['Live', 'https://fazier.com/x', '2']);
});
