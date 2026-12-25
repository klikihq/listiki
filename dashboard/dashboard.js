import { APP_NAME, APP_SUBTITLE, PRIVACY_URL } from '../core/config.js';
import { chromeStore } from '../core/storage.js';
import { addProduct, initProducts } from '../core/products.js';
import { byId, el, toast } from './dom.js';
import { setupDirectories, renderDirectories } from './directories-tab.js';
import { flushProduct, renderProduct } from './product-tab.js';

const store = chromeStore();
const loadJson = async (path) => (await fetch(chrome.runtime.getURL(path))).json();

const app = {
  store,
  builtIn: [], directories: [], products: [], product: null, tracker: {}, openTabs: [],
  showTab,
};

async function load() {
  const [products, activeId, custom, tracker, openTabs] = await Promise.all([
    store.get('products', []), store.get('activeProductId'), store.get('customDirectories', []),
    store.get('tracker', {}), store.get('openTabs', []),
  ]);
  const previous = app.product?.id;
  Object.assign(app, { products, tracker, openTabs, directories: [...app.builtIn, ...custom] });
  app.product = products.find((item) => item.id === activeId) ?? products[0];
  renderSwitcher();
  renderDirectories(app);
  if (app.product.id !== previous) await renderProduct(app);
}

function renderSwitcher() {
  byId('product-switch').replaceChildren(...app.products.map((product) =>
    el('option', { value: product.id, selected: product.id === app.product.id }, product.name || 'Untitled product')));
}

function showTab(name) {
  for (const id of ['directories', 'product']) {
    const active = id === name;
    byId(id).hidden = !active;
    byId(`tab-${id}`).setAttribute('aria-selected', active);
    byId(`tab-${id}`).tabIndex = active ? 0 : -1;
  }
}

document.title = APP_NAME;
byId('app-name').textContent = APP_NAME;
byId('app-subtitle').textContent = APP_SUBTITLE;

for (const id of ['directories', 'product']) {
  byId(`tab-${id}`).addEventListener('click', () => showTab(id));
  byId(`tab-${id}`).addEventListener('keydown', (event) => {
    if (!['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
    const other = id === 'product' ? 'directories' : 'product';
    showTab(other);
    byId(`tab-${other}`).focus();
  });
}

byId('product-switch').addEventListener('change', async (event) => {
  const { value } = event.target;
  await flushProduct();
  await store.set('activeProductId', value);
});
byId('product-add').addEventListener('click', async () => {
  await flushProduct();
  await addProduct(store);
  showTab('product');
});

// Nothing can be entered or filled until the user agrees. background.js checks this too.
byId('privacy-link').href = PRIVACY_URL;
const consent = byId('consent');
if (!await store.get('agreedAt')) consent.showModal();
consent.addEventListener('close', async () => {
  if (!await store.get('agreedAt')) consent.showModal(); // closed with Escape
});
byId('agree').addEventListener('click', async () => {
  await store.set('agreedAt', new Date().toISOString());
  consent.close();
});

app.builtIn = await loadJson('data/directories.json');
await initProducts(store, () => loadJson('starter-profile.json'));
await load();
setupDirectories(app);

// Loads run one after another, so an older read can never overwrite a newer one.
let loading = Promise.resolve();
chrome.storage.onChanged.addListener(() => {
  loading = loading.then(load).catch((error) => toast(error.message));
});
chrome.runtime.sendMessage({ type: 'prune' }).catch(() => {});
