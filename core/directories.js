import { cleanUrl, urlKey } from './url.js';
import { parseCsv } from './csv.js';

const COSTS = ['free', 'freemium', 'paid'];

// Turns one typed or imported row into a directory. Unknown stays "unknown": never guessed.
export function makeDirectory(input) {
  const fields = Object.fromEntries(
    Object.entries(input ?? {}).map(([key, value]) => [key.toLowerCase().replace(/[\s_-]/g, ''), value]),
  );
  const text = (value) => String(value ?? '').trim();
  const name = text(fields.name ?? fields.directory);
  const submitUrl = cleanUrl(fields.submiturl ?? fields.url, { httpsOnly: true });
  if (!name) return { error: 'Add a name.' };
  if (!submitUrl) return { error: 'Add a web address that starts with https://' };
  const cost = text(fields.cost).toLowerCase();
  const login = text(fields.login).toLowerCase();
  return {
    directory: {
      id: `custom-${crypto.randomUUID()}`,
      name,
      submitUrl,
      cost: COSTS.includes(cost) ? cost : 'unknown',
      login: { yes: 'yes', true: 'yes', no: 'no', false: 'no' }[login] ?? 'unknown',
      category: text(fields.category),
      note: text(fields.note),
      lastChecked: text(fields.lastchecked) || null,
      custom: true,
    },
  };
}

export function parseImport(text, fileName = '') {
  const isJson = /\.json$/i.test(fileName) || /^\s*[[{]/.test(text);
  if (!isJson) return parseCsv(text);
  const data = JSON.parse(text);
  const rows = Array.isArray(data) ? data : data?.directories;
  if (!Array.isArray(rows)) throw new Error('The file has no list of directories.');
  return rows;
}

// Adds rows to the user's own list and says what happened to each.
export async function addDirectories(store, builtIn, rows) {
  const result = { added: 0, duplicates: 0, invalid: 0, error: '' };
  await store.update('customDirectories', (current) => {
    const seen = new Set([...builtIn, ...current].map((item) => urlKey(item.submitUrl)));
    const next = [...current];
    for (const row of rows) {
      const { directory, error } = makeDirectory(row);
      if (error) { result.invalid++; result.error ||= error; continue; }
      const key = urlKey(directory.submitUrl);
      if (seen.has(key)) { result.duplicates++; continue; }
      seen.add(key);
      next.push(directory);
      result.added++;
    }
    return next;
  }, []);
  return result;
}

export const removeDirectory = (store, id) =>
  store.update('customDirectories', (current) => current.filter((item) => item.id !== id), []);
