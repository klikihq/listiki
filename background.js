import { chromeStore } from './core/storage.js';
import { initProducts, nextVersion } from './core/products.js';
import { freeSlots, launchQueue, setStatus } from './core/tracker.js';

const store = chromeStore();
const DASHBOARD = chrome.runtime.getURL('dashboard/index.html');
const loadJson = async (path) => (await fetch(chrome.runtime.getURL(path))).json();

chrome.runtime.onInstalled.addListener(() => initProducts(store, () => loadJson('starter-profile.json')));

chrome.action.onClicked.addListener(async () => {
  const contexts = await chrome.runtime.getContexts({ contextTypes: ['TAB'] });
  const open = contexts.find((context) => context.documentUrl?.startsWith(DASHBOARD));
  if (!open) return chrome.tabs.create({ url: DASHBOARD });
  await chrome.tabs.update(open.tabId, { active: true });
  await chrome.windows.update(open.windowId, { focused: true });
});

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
  const slots = freeSlots(await pruneTabs());
  const directories = [
    ...(await loadJson('data/directories.json')),
    ...(await store.get('customDirectories', [])),
  ];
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
  }
  if (first) await chrome.tabs.update(first.id, { active: true }).catch(() => {});
  return { opened: queue.length };
}

const handlers = {
  launch: ({ productId }) => navigator.locks.request('launch', () => launch(productId)),
  prune: async () => ({ open: (await pruneTabs()).length }),
};

chrome.runtime.onMessage.addListener((message, sender, reply) => {
  if (!sender.url?.startsWith(DASHBOARD) || !Object.hasOwn(handlers, message?.type)) return;
  handlers[message.type](message).then(reply, (error) => reply({ error: error.message }));
  return true;
});
