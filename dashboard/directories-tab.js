import { MAX_OPEN_TABS, STATUSES } from '../core/config.js';
import { cleanUrl, originPattern } from '../core/url.js';
import { addDirectories, parseImport, removeDirectory } from '../core/directories.js';
import { entryFor, finishedTabs, freeSlots, launchQueue, setStatus, trackerCsv, updateEntries } from '../core/tracker.js';
import { byId, el, toast } from './dom.js';

const COST_LABELS = { free: 'Free', freemium: 'Free + paid', paid: 'Paid', unknown: 'Cost not verified' };
const LOGIN_LABELS = { yes: 'Login', no: 'No login', unknown: 'Login not verified' };
let app;
let launching = false;

export function renderDirectories(state) {
  app = state;
  const shown = visible();
  // Rows are rebuilt on every change, so put the keyboard focus back afterwards.
  const focused = document.activeElement?.dataset?.key;
  const typed = document.activeElement?.type === 'url' ? document.activeElement.value : undefined;
  byId('rows').replaceChildren(...shown.map(row));
  if (focused) {
    const target = document.querySelector(`[data-key="${CSS.escape(focused)}"]`);
    if (target && typed !== undefined) target.value = typed;
    target?.focus();
  }
  byId('empty').hidden = shown.length > 0;

  const selected = shown.filter((item) => entry(item).selected).length;
  byId('select-all').checked = shown.length > 0 && selected === shown.length;
  byId('select-all').indeterminate = selected > 0 && selected < shown.length;
  renderFilter();
  renderLaunch();
}

const entry = (directory) => entryFor(app.tracker, app.product.id, directory);

function visible() {
  const search = byId('search').value.trim().toLowerCase();
  const status = byId('filter').value;
  const category = byId('category').value;
  return app.directories.filter((item) =>
    (!status || entry(item).status === status) &&
    (!category || item.category === category) &&
    `${item.name} ${item.note} ${item.category}`.toLowerCase().includes(search));
}

function renderFilter() {
  const filter = byId('filter');
  const { value } = filter;
  const count = (id) => app.directories.filter((item) => entry(item).status === id).length;
  filter.replaceChildren(
    el('option', { value: '' }, `All (${app.directories.length})`),
    ...STATUSES.map(({ id, label }) => el('option', { value: id }, `${label} (${count(id)})`)),
  );
  filter.value = value;

  const category = byId('category');
  const chosen = category.value;
  const names = [...new Set(app.directories.map((item) => item.category).filter(Boolean))].sort();
  category.replaceChildren(el('option', { value: '' }, 'All categories'), ...names.map((name) => el('option', { value: name }, name)));
  category.value = names.includes(chosen) ? chosen : '';
}

function renderLaunch() {
  const waiting = launchQueue(app.directories, app.tracker, app.product.id).length;
  const slots = freeSlots(app.openTabs);
  const count = Math.min(waiting, slots);
  const button = byId('launch');
  button.disabled = launching || count === 0;
  button.textContent = launching ? 'Opening…' : count ? `Launch next ${count}` : 'Launch';
  const finished = finishedTabs(app.openTabs, app.tracker).length;
  byId('close-finished').hidden = !finished;
  byId('close-finished').textContent = `Close ${finished} finished ${finished === 1 ? 'tab' : 'tabs'}`;
  byId('launch-note').textContent =
    !waiting ? 'Nothing left to launch. Select a directory that is marked To do.'
    : !slots ? `${MAX_OPEN_TABS} tabs are open. Close some to launch more.`
    : `${waiting} selected and still to do.${app.openTabs.length ? ` ${app.openTabs.length} of ${MAX_OPEN_TABS} tabs open.` : ''}`;
}

function row(directory) {
  const item = entry(directory);
  const save = (status, extra) => setStatus(app.store, app.product.id, directory.id, status, extra).catch(showError);
  const listing = cleanUrl(item.listingUrl);
  return el('tr', { data: { id: directory.id } },
    el('td', { className: 'check' }, el('input', {
      type: 'checkbox', checked: item.selected, 'aria-label': `Select ${directory.name}`,
      data: { key: `select:${directory.id}` },
      onchange: (event) => updateEntries(app.store, app.product.id, [directory.id], { selected: event.target.checked }).catch(showError),
    })),
    el('td', {},
      el('a', { href: directory.submitUrl, target: '_blank', rel: 'noreferrer', className: 'name' }, directory.name),
      el('p', { className: 'note', title: directory.note }, directory.note || directory.category || ''),
    ),
    el('td', {}, el('div', { className: 'tags' },
      el('span', { className: `tag cost-${directory.cost}` }, COST_LABELS[directory.cost]),
      el('span', { className: `tag login-${directory.login}` }, LOGIN_LABELS[directory.login]),
      directory.custom ? el('button', {
        type: 'button', className: 'link', 'aria-label': `Remove ${directory.name}`,
        onclick: () => confirm(`Remove ${directory.name} from your list?`) &&
          removeDirectory(app.store, directory.id).catch(showError),
      }, 'Remove') : null,
    )),
    el('td', { className: 'status' },
      el('select', {
        className: `state state-${item.status}`, 'aria-label': `Status of ${directory.name}`,
        data: { key: `status:${directory.id}` },
        onchange: (event) => save(event.target.value),
      }, ...STATUSES.map(({ id, label }) => el('option', { value: id, selected: id === item.status }, label))),
      item.status === 'live' ? el('div', { className: 'listing' },
        el('input', {
          type: 'url', value: item.listingUrl, placeholder: 'Listing link', 'aria-label': `Listing link on ${directory.name}`,
          data: { key: `listing:${directory.id}` },
          onchange: (event) => {
            const url = cleanUrl(event.target.value);
            if (event.target.value.trim() && !url) return toast('That is not a web address.');
            updateEntries(app.store, app.product.id, [directory.id], { listingUrl: url }).catch(showError);
          },
        }),
        listing ? el('a', { href: listing, target: '_blank', rel: 'noreferrer' }, 'Open') : null,
      ) : null,
    ),
  );
}

const showError = (error) => toast(error.message);

async function launch() {
  if (!app.product.name || !app.product.url) {
    app.showTab('product');
    return toast('Add your product name and URL first.');
  }
  launching = true;
  renderLaunch();
  try {
    // Ask only for sites the user added. This must come first: Chrome needs the click.
    const next = launchQueue(app.directories, app.tracker, app.product.id).slice(0, freeSlots(app.openTabs));
    const origins = [...new Set(next.filter((item) => item.custom).map((item) => originPattern(item.submitUrl)))];
    const allowed = !origins.length || await chrome.permissions.request({ origins });
    const result = await chrome.runtime.sendMessage({ type: 'launch', productId: app.product.id });
    if (result.error) throw new Error(result.error);
    toast(`Opened ${result.opened} ${result.opened === 1 ? 'tab' : 'tabs'}.${allowed ? '' : ' The sites you added were opened without access.'}`);
  } catch (error) {
    showError(error);
  } finally {
    launching = false;
    renderLaunch();
  }
}

function report({ added, duplicates, invalid }) {
  const parts = [`${added} added`];
  if (duplicates) parts.push(`${duplicates} already in the list`);
  if (invalid) parts.push(`${invalid} skipped (each needs a name and an https:// address)`);
  toast(`${parts.join(', ')}.`);
}

export function setupDirectories(state) {
  app = state;
  byId('launch').addEventListener('click', launch);
  byId('close-finished').addEventListener('click', () => chrome.runtime.sendMessage({ type: 'closeFinished' }).catch(showError));
  byId('search').addEventListener('input', () => renderDirectories(app));
  byId('filter').addEventListener('change', () => renderDirectories(app));
  byId('category').addEventListener('change', () => renderDirectories(app));
  byId('select-all').addEventListener('change', (event) =>
    updateEntries(app.store, app.product.id, visible().map((item) => item.id), { selected: event.target.checked }).catch(showError));

  const dialog = byId('add-dialog');
  const form = byId('add-form');
  byId('add-open').addEventListener('click', () => {
    form.reset();
    byId('add-error').textContent = '';
    dialog.showModal();
  });
  byId('add-cancel').addEventListener('click', () => dialog.close());
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    try {
      const result = await addDirectories(app.store, app.builtIn, [Object.fromEntries(new FormData(form))]);
      if (!result.added) {
        byId('add-error').textContent = result.error || 'This page is already in the list.';
        return;
      }
      dialog.close();
      report(result);
    } catch (error) {
      byId('add-error').textContent = error.message;
    }
  });

  const file = byId('import-file');
  byId('import').addEventListener('click', () => file.click());
  file.addEventListener('change', async () => {
    const [chosen] = file.files;
    if (!chosen) return;
    try {
      report(await addDirectories(app.store, app.builtIn, parseImport(await chosen.text(), chosen.name)));
    } catch (error) {
      toast(`Could not import: ${error.message}`);
    } finally {
      file.value = '';
    }
  });

  byId('export').addEventListener('click', () => {
    const url = URL.createObjectURL(new Blob(['\uFEFF', trackerCsv(app.directories, app.tracker, app.product)], { type: 'text/csv' }));
    const slug = app.product.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'product';
    el('a', { href: url, download: `${slug}-tracker.csv` }).click();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  });
}
