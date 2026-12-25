import { chromeStore } from './core/storage.js';
import { APP_NAME } from './core/config.js';
import { imageKey, initProducts, isUsable, nextVersion } from './core/products.js';
import { entryFor, finishedTabs, freeSlots, launchQueue, setStatus } from './core/tracker.js';
import { sameSite } from './core/url.js';

const store = chromeStore();
const DASHBOARD = chrome.runtime.getURL('dashboard/index.html');
const loadJson = async (path) => (await fetch(chrome.runtime.getURL(path))).json();

const loadDirectories = async () => [
  ...(await loadJson('data/directories.json')),
  ...(await store.get('customDirectories', [])),
];

chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.removeAll(() => chrome.contextMenus.create({
    id: 'fill', title: 'Fill this form with my product', contexts: ['page', 'editable', 'selection', 'link', 'image'],
    documentUrlPatterns: ['http://*/*', 'https://*/*'],
  }));
  return initProducts(store, () => loadJson('starter-profile.json'));
});

chrome.action.onClicked.addListener(openDashboard);
async function openDashboard() {
  const contexts = await chrome.runtime.getContexts({ contextTypes: ['TAB'] });
  const open = contexts.find((context) => context.documentUrl?.startsWith(DASHBOARD));
  if (!open) return chrome.tabs.create({ url: DASHBOARD });
  await chrome.tabs.update(open.tabId, { active: true });
  await chrome.windows.update(open.windowId, { focused: true });
}

// openTabs = [{ tabId, productId, directoryId }], the tabs this extension opened.
chrome.runtime.onStartup.addListener(() => store.set('openTabs', [])); // tab ids change on restart
chrome.tabs.onRemoved.addListener((tabId) =>
  store.update('openTabs', (tabs) => tabs.filter((tab) => tab.tabId !== tabId), []));
chrome.tabs.onReplaced.addListener((newId, oldId) =>
  store.update('openTabs', (tabs) => tabs.map((tab) => (tab.tabId === oldId ? { ...tab, tabId: newId } : tab)), []));

async function pruneTabs() {
  const existing = new Set((await chrome.tabs.query({})).map((tab) => tab.id));
  return store.update('openTabs', (tabs) => tabs.filter((tab) => existing.has(tab.tabId)), []);
}

// Decides what to open itself, so the 10-tab limit holds whoever asks.
async function launch(productId) {
  if (!await store.get('agreedAt')) throw new Error('Agree to how your details are used first.');
  const slots = freeSlots(await pruneTabs());
  const directories = await loadDirectories();
  const product = (await store.get('products', [])).find((item) => item.id === productId);
  if (!product) throw new Error('Product not found.');
  const queue = launchQueue(directories, await store.get('tracker', {}), productId).slice(0, slots);

  let first;
  for (const directory of queue) {
    const tab = await chrome.tabs.create({ url: directory.submitUrl, active: false });
    first ??= tab;
    await store.update('openTabs', (tabs) => [...tabs, { tabId: tab.id, productId, directoryId: directory.id }], []);
    const version = nextVersion(product, (await store.get('tracker', {}))[productId]);
    await setStatus(store, productId, directory.id, 'opened', version === undefined ? {} : { version });
    // The page may have finished loading before the tab was recorded.
    if ((await chrome.tabs.get(tab.id).catch(() => null))?.status === 'complete') await fillLaunched(tab.id);
  }
  if (first) await chrome.tabs.update(first.id, { active: true }).catch(() => {});
  return { opened: queue.length };
}

const FILES = ['safety', 'fit-text', 'detect', 'fill', 'panel', 'main'].map((name) => `content/${name}.js`);

async function inject(tabId, options, frameId = 0) {
  if (!await store.get('agreedAt')) throw new Error('The user has not agreed yet.');
  const target = { tabId, frameIds: [frameId] };
  await chrome.scripting.insertCSS({ target, files: ['content/page.css'] });
  await chrome.scripting.executeScript({ target, files: FILES });
  await chrome.scripting.executeScript({ target, func: (value) => globalThis.listiki.start(value), args: [options] });
}

async function fillOptions(product, version, extra) {
  const chosen = product.versions[version];
  return {
    appName: APP_NAME,
    product,
    // The chosen text first; the others only if it does not fit a field.
    versions: [chosen, ...product.versions.filter((item) => item !== chosen)].filter((item) => item && isUsable(item)),
    images: {
      logo: await store.get(imageKey(product.id, 'logo'), null),
      screenshot: await store.get(imageKey(product.id, 'screenshot'), null),
    },
    ...extra,
  };
}

// Everything known about a tab this extension opened, or null.
async function launched(tabId) {
  const tab = (await store.get('openTabs', [])).find((item) => item.tabId === tabId);
  if (!tab) return null;
  const [directories, products, tracker] = await Promise.all([loadDirectories(), store.get('products', []), store.get('tracker', {})]);
  const directory = directories.find((item) => item.id === tab.directoryId);
  const product = products.find((item) => item.id === tab.productId);
  return directory && product ? { directory, product, entry: entryFor(tracker, product.id, directory) } : null;
}

async function fillLaunched(tabId, { loose = false } = {}) {
  const found = await launched(tabId);
  if (found?.entry.status !== 'opened') return false;
  const { directory, product, entry } = found;
  // The address is visible only on sites we have access to, so other sites are never touched.
  const { url } = await chrome.tabs.get(tabId);
  if (!url || !sameSite(url, directory.submitUrl)) return false;
  await inject(tabId, await fillOptions(product, entry.version ?? nextVersion(product), {
    title: directory.name, manual: Boolean(directory.manualOnly), tracked: true, loose,
    submitPath: new URL(directory.submitUrl).pathname,
  }));
  return true;
}

chrome.tabs.onUpdated.addListener((tabId, change) => {
  if (change.status === 'complete') fillLaunched(tabId).catch(() => {}); // no access to this page, or the tab has gone
});

chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  try {
    if (!await store.get('agreedAt')) return openDashboard();
    if (await fillLaunched(tab.id, { loose: true })) return;
    const products = await store.get('products', []);
    const activeId = await store.get('activeProductId');
    const product = products.find((item) => item.id === activeId) ?? products[0];
    if (!product?.name) return openDashboard();
    const byHand = (await loadDirectories()).some((item) => item.manualOnly && sameSite(info.pageUrl, item.submitUrl));
    const options = await fillOptions(product, nextVersion(product), { title: product.name, manual: byHand, tracked: false, loose: true, submitPath: '' });
    await inject(tab.id, options, info.frameId).catch(() => inject(tab.id, options));
  } catch (error) {
    console.warn('Could not fill this page:', error.message); // Chrome blocks its own pages and the Web Store
  }
});

// "Submitted, next" and "Skip": save the status, then go to the next tab still waiting.
async function finish(tabId, status) {
  if (!['submitted', 'skipped'].includes(status)) throw new Error('Unknown status.');
  const found = await launched(tabId);
  if (!found) throw new Error('This tab is no longer tracked. Update its status in the dashboard.');
  await setStatus(store, found.product.id, found.directory.id, status);
  const tabs = await pruneTabs();
  const at = tabs.findIndex((tab) => tab.tabId === tabId);
  const tracker = await store.get('tracker', {});
  const next = [...tabs.slice(at + 1), ...tabs.slice(0, at)]
    .find((tab) => tracker[tab.productId]?.[tab.directoryId]?.status === 'opened');
  if (!next) return void await openDashboard();
  const tab = await chrome.tabs.update(next.tabId, { active: true });
  await chrome.windows.update(tab.windowId, { focused: true });
}

const fromDashboard = {
  launch: ({ productId }) => navigator.locks.request('launch', () => launch(productId)),
  prune: async () => ({ open: (await pruneTabs()).length }),
  closeFinished: async () => {
    const ids = finishedTabs(await pruneTabs(), await store.get('tracker', {})).map((tab) => tab.tabId);
    await chrome.tabs.remove(ids);
    return { closed: ids.length };
  },
};
const fromPage = { finish: ({ status }, sender) => finish(sender.tab.id, status) };

chrome.runtime.onMessage.addListener((message, sender, reply) => {
  const handlers = sender.url?.startsWith(DASHBOARD) ? fromDashboard : sender.tab ? fromPage : {};
  if (!Object.hasOwn(handlers, message?.type)) return;
  handlers[message.type](message, sender).then((result) => reply(result ?? {}), (error) => reply({ error: error.message }));
  return true;
});
