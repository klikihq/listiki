import { STATUSES, MAX_OPEN_TABS } from './config.js';
import { toCsv } from './csv.js';

// tracker = { [productId]: { [directoryId]: entry } }
export function entryFor(tracker, productId, directory) {
  return {
    status: 'todo',
    selected: directory.selectedByDefault !== false,
    listingUrl: '',
    ...tracker[productId]?.[directory.id],
  };
}

export function updateEntries(store, productId, directoryIds, change) {
  return store.update('tracker', (tracker) => {
    const entries = { ...tracker[productId] };
    for (const id of directoryIds) entries[id] = { ...entries[id], ...change };
    return { ...tracker, [productId]: entries };
  }, {});
}

export function setStatus(store, productId, directoryId, status, extra = {}) {
  if (!STATUSES.some((item) => item.id === status)) throw new Error(`Unknown status: ${status}`);
  const now = new Date().toISOString();
  const dates = { updatedAt: now };
  if (status === 'opened') dates.openedAt = now;
  if (status === 'submitted') dates.submittedAt = now;
  return updateEntries(store, productId, [directoryId], { ...extra, status, ...dates });
}

// Selected and still to do, in list order.
export const launchQueue = (directories, tracker, productId) =>
  directories.filter((directory) => {
    const entry = entryFor(tracker, productId, directory);
    return entry.selected && entry.status === 'todo';
  });

export const freeSlots = (openTabs) => Math.max(0, MAX_OPEN_TABS - openTabs.length);

// Open tabs the user is done with.
export const finishedTabs = (openTabs, tracker) =>
  openTabs.filter((tab) => !['opened', 'todo', undefined].includes(tracker[tab.productId]?.[tab.directoryId]?.status));

export function trackerCsv(directories, tracker, product) {
  const columns = ['product', 'directory', 'submitUrl', 'cost', 'login', 'category', 'status',
    'listingUrl', 'textVersion', 'openedAt', 'submittedAt', 'updatedAt', 'note'];
  return toCsv(columns, directories.map((directory) => {
    const entry = entryFor(tracker, product.id, directory);
    return {
      ...directory,
      ...entry,
      product: product.name,
      directory: directory.name,
      status: STATUSES.find((item) => item.id === entry.status).label,
      textVersion: entry.version === undefined ? '' : entry.version + 1,
    };
  }));
}
