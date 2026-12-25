import { IMAGE_LIMITS, IMAGE_TYPES, PRICING_MODELS, SOCIAL_LINKS, TEXT_LIMITS } from '../core/config.js';
import { cleanUrl } from '../core/url.js';
import { deleteProduct, imageKey, isUsable, saveProduct, splitList } from '../core/products.js';
import { byId, el, toast } from './dom.js';

let app;
let draft;
let timer;
let versionIndex = 0;

export async function renderProduct(state) {
  app = state;
  clearTimeout(timer);
  timer = undefined;
  draft = structuredClone(app.product);
  versionIndex = 0;
  const images = await Promise.all(['logo', 'screenshot'].map((kind) => app.store.get(imageKey(draft.id, kind))));

  byId('product-form').replaceChildren(
    section('Basics', '',
      field('Name', 'name'),
      field('Website', 'url', { type: 'url', placeholder: 'https://' }),
      selectField('Pricing model', 'pricing', PRICING_MODELS),
      listField('Categories', 'categories'),
      listField('Tags', 'tags'),
      listField('Competitors', 'competitors'),
    ),
    section('Text', 'Write up to 4 versions. Each launch uses the least-used one, so your listings are not identical.', versions()),
    section('Images', 'PNG, JPG or WebP. Uploaded exactly as they are.', imageField('Logo', 'logo', images[0]), imageField('Screenshot', 'screenshot', images[1])),
    section('Company and contact', '',
      field('Company', 'company'), field('Contact name', 'contactName'),
      field('City', 'city'), field('Country', 'country'),
      field('Email', 'email', { type: 'email' }),
    ),
    section('Social links', '', ...SOCIAL_LINKS.map(({ id, label }) => urlInput(label, draft.social, id))),
    el('div', { className: 'form-end' },
      el('span', { id: 'saved' }, 'Changes save automatically.'),
      el('button', { type: 'button', className: 'danger', onclick: remove }, 'Delete product')),
  );
  byId('product-form').onsubmit = (event) => event.preventDefault();
}

function changed() {
  clearTimeout(timer);
  byId('saved').textContent = 'Saving…';
  timer = setTimeout(() => flushProduct().catch((error) => toast(`Not saved: ${error.message}`)), 300);
}

// Saves now if anything is waiting to be saved.
export async function flushProduct() {
  if (timer === undefined) return;
  clearTimeout(timer);
  timer = undefined;
  const product = structuredClone(draft);
  await saveProduct(app.store, product);
  if (draft.id === product.id && timer === undefined) byId('saved').textContent = 'Saved.';
}
document.addEventListener('visibilitychange', () => document.hidden && flushProduct().catch(() => {}));

const section = (title, hint, ...fields) => el('fieldset', {},
  el('legend', {}, title), hint ? el('p', { className: 'hint' }, hint) : null, el('div', { className: 'grid' }, ...fields));

function input(label, target, key, props = {}) {
  return el('label', { className: 'field' }, label, el('input', {
    name: key, value: target[key], ...props,
    oninput: (event) => { target[key] = event.target.value; changed(); },
  }));
}

function urlInput(label, target, key) {
  const node = input(label, target, key, { type: 'url', placeholder: 'https://' });
  node.querySelector('input').addEventListener('change', (event) => {
    const url = cleanUrl(event.target.value);
    const bad = Boolean(event.target.value.trim()) && !url;
    event.target.setAttribute('aria-invalid', bad);
    if (bad) return toast(`${label}: that is not a web address.`);
    event.target.value = target[key] = url;
    changed();
  });
  return node;
}

const field = (label, key, props = {}) =>
  props.type === 'url' ? urlInput(label, draft, key) : input(label, draft, key, props);

const listField = (label, key) => el('label', { className: 'field' }, label, el('input', {
  name: key, value: draft[key].join(', '), placeholder: 'Separate with commas',
  oninput: (event) => { draft[key] = splitList(event.target.value); changed(); },
}));

const selectField = (label, key, options) => el('label', { className: 'field' }, label, el('select', {
  name: key, onchange: (event) => { draft[key] = event.target.value; changed(); },
}, ...['', ...options].map((value) => el('option', { value, selected: value === draft[key] }, value || 'Choose'))));

function versions() {
  const box = el('div', { className: 'versions wide' });
  const draw = () => {
    const version = draft.versions[versionIndex];
    const buttons = draft.versions.map((item, i) => el('button', {
      type: 'button', 'aria-pressed': i === versionIndex,
      onclick: () => { versionIndex = i; draw(); box.querySelectorAll('.segments button')[i].focus(); },
    }));
    const label = () => buttons.forEach((button, i) => {
      const item = draft.versions[i];
      const empty = !item.tagline && !item.short && !item.long;
      button.textContent = `Version ${i + 1}${empty ? '' : isUsable(item) ? ' ✓' : ' !'}`;
    });
    label();
    const area = (title, key, rows) => {
      const limit = TEXT_LIMITS[key];
      const count = el('span', { className: 'count' });
      const node = el(rows ? 'textarea' : 'input', {
        name: key, value: version[key], rows,
        oninput: (event) => { version[key] = event.target.value; update(); label(); changed(); },
      });
      const update = () => {
        const { length } = version[key];
        const over = limit && length > limit;
        count.textContent = over ? `${length - limit} too long. This version will not be used.` : limit ? `${length} of ${limit}` : `${length} characters`;
        count.classList.toggle('error', Boolean(over));
        node.setAttribute('aria-invalid', Boolean(over));
      };
      update();
      return el('label', { className: 'field' }, el('span', { className: 'label-row' }, title, count), node);
    };
    box.replaceChildren(
      el('div', { className: 'segments', role: 'group', 'aria-label': 'Text version' }, ...buttons),
      area('Tagline', 'tagline'), area('Short description', 'short', 2), area('Long description', 'long', 9),
    );
  };
  draw();
  return box;
}

function imageField(label, kind, saved) {
  const productId = draft.id;
  const box = el('div', { className: 'image' });
  const draw = (image) => {
    const picker = el('input', { type: 'file', accept: IMAGE_TYPES.join(','), hidden: true, name: kind, onchange: choose });
    box.replaceChildren(
      image ? el('img', { src: image.dataUrl, alt: `${label} preview` }) : el('div', { className: 'blank' }, 'None yet'),
      el('div', {}, el('strong', {}, label), el('p', { className: 'note' }, image?.name ?? `Up to ${IMAGE_LIMITS[kind] / 1024 / 1024} MB`),
        el('button', { type: 'button', onclick: () => picker.click() }, image ? 'Replace' : 'Choose file'),
        image ? el('button', {
          type: 'button', className: 'link',
          onclick: () => app.store.remove(imageKey(productId, kind)).then(() => draw(), (error) => toast(error.message)),
        }, 'Remove') : null, picker),
    );
  };
  async function choose(event) {
    const [file] = event.target.files;
    if (!file) return;
    if (!IMAGE_TYPES.includes(file.type)) return toast('Choose a PNG, JPG or WebP file.');
    if (file.size > IMAGE_LIMITS[kind]) return toast(`That file is too big. The limit is ${IMAGE_LIMITS[kind] / 1024 / 1024} MB.`);
    try {
      const dataUrl = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = () => reject(reader.error);
        reader.readAsDataURL(file);
      });
      const image = { name: file.name, type: file.type, dataUrl };
      await app.store.set(imageKey(productId, kind), image);
      draw(image);
    } catch (error) {
      toast(`Image not saved: ${error.message}`);
    }
  }
  draw(saved);
  return box;
}

async function remove() {
  if (!confirm(`Delete ${draft.name || 'this product'} and its tracker? This cannot be undone.`)) return;
  clearTimeout(timer);
  timer = undefined;
  await deleteProduct(app.store, draft.id).catch((error) => toast(error.message));
}
