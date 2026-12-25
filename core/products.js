import { SOCIAL_LINKS, TEXT_LIMITS, VERSION_COUNT } from './config.js';

export const splitList = (value) =>
  [...new Set((Array.isArray(value) ? value : String(value ?? '').split(','))
    .map((item) => String(item).trim()).filter(Boolean))];

export function makeProduct(input = {}) {
  const text = (key) => String(input[key] ?? '').trim();
  return {
    id: input.id || crypto.randomUUID(),
    name: text('name'),
    url: text('url'),
    categories: splitList(input.categories),
    tags: splitList(input.tags),
    pricing: text('pricing'),
    company: text('company'),
    country: text('country'),
    city: text('city'),
    contactName: text('contactName'),
    email: text('email'),
    social: Object.fromEntries(SOCIAL_LINKS.map(({ id }) => [id, String(input.social?.[id] ?? '').trim()])),
    competitors: splitList(input.competitors),
    versions: Array.from({ length: VERSION_COUNT }, (_, i) => ({
      tagline: '', short: '', long: '', ...input.versions?.[i],
    })),
  };
}

export const imageKey = (productId, kind) => `image:${productId}:${kind}`;

// Runs once: uses the private starter profile if there is one, else a blank product.
export async function initProducts(store, loadStarter) {
  if (await store.get('products')) return;
  const starter = await loadStarter().catch(() => null);
  const inputs = starter?.products?.length ? starter.products : [{}];
  const products = inputs.map(makeProduct);
  // Images go in first, so a dashboard that is already open finds them with the product.
  const images = [];
  for (const [i, product] of products.entries()) {
    for (const kind of ['logo', 'screenshot']) {
      if (!inputs[i][kind]?.dataUrl) continue;
      images.push(imageKey(product.id, kind));
      await store.set(images.at(-1), inputs[i][kind]);
    }
  }
  const saved = await store.update('products', (current) => current ?? products);
  if (saved[0].id !== products[0].id) await store.remove(images); // another page got there first
}

export async function addProduct(store) {
  const product = makeProduct();
  await store.update('products', (products) => [...products, product], []);
  await store.set('activeProductId', product.id);
  return product;
}

export const saveProduct = (store, product) =>
  store.update('products', (products) => products.map((item) => (item.id === product.id ? product : item)), []);

export async function deleteProduct(store, id) {
  await store.update('products', (products) => {
    const rest = products.filter((item) => item.id !== id);
    return rest.length ? rest : [makeProduct()];
  }, []);
  await store.update('tracker', ({ [id]: _removed, ...rest }) => rest, {});
  await store.remove([imageKey(id, 'logo'), imageKey(id, 'screenshot')]);
}

// A version is used only if it has text and is within the limits: text is never cut.
export const isUsable = (version) =>
  Boolean(version.tagline || version.short || version.long) &&
  version.tagline.length <= TEXT_LIMITS.tagline && version.short.length <= TEXT_LIMITS.short;

// The least-used version, so listings are not all identical. undefined if none is ready.
export function nextVersion(product, entries = {}) {
  const uses = product.versions.map(() => 0);
  for (const entry of Object.values(entries)) if (entry.version !== undefined) uses[entry.version]++;
  return product.versions
    .map((version, index) => ({ version, index }))
    .filter(({ version }) => isUsable(version))
    .sort((a, b) => uses[a.index] - uses[b.index] || a.index - b.index)[0]?.index;
}
