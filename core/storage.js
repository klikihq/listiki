// A small key-value store. The extension uses chrome.storage.local; anything
// else (tests, a future MCP server) can pass its own area and lock.
//   area: { get(key), set(object), remove(keys) }, shaped like chrome.storage.local
//   lock: runs one async function at a time, so read-then-write is never interleaved
export function createStore(area, lock = queueLock()) {
  const read = async (key, fallback) => (await area.get(key))[key] ?? fallback;
  return {
    get: read,
    set: (key, value) => lock(() => area.set({ [key]: value })),
    remove: (keys) => lock(() => area.remove(keys)),
    // Do not call the store from inside `change`: the lock is already held.
    update: (key, change, fallback) =>
      lock(async () => {
        const next = change(await read(key, fallback));
        await area.set({ [key]: next });
        return next;
      }),
  };
}

export function chromeStore() {
  // Web Locks are shared by the dashboard and the service worker.
  return createStore(chrome.storage.local, (work) => navigator.locks.request('store', work));
}

export function memoryArea(data = {}) {
  return {
    get: async (key) => (key in data ? { [key]: structuredClone(data[key]) } : {}),
    set: async (values) => void Object.assign(data, structuredClone(values)),
    remove: async (keys) => [].concat(keys).forEach((key) => delete data[key]),
  };
}

function queueLock() {
  let last = Promise.resolve();
  return (work) => {
    const result = last.then(work);
    last = result.catch(() => {});
    return result;
  };
}
