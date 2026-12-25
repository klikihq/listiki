// Turns a recognised field into a value, and puts it in the page.
(() => {
  const app = (globalThis.listiki ??= {});
  const { fit, detect } = app;

  const same = (text) => text.toLowerCase().replace(/&/g, 'and').replace(/[^\p{L}\p{N}]+/gu, ' ').trim().replace(/s$/, '');
  const ALIASES = {
    freemium: ['freemium', 'free and paid', 'free paid', 'free with paid plans'],
    'free trial': ['free trial', 'paid with free trial'],
    'united state': ['united states', 'united states of america', 'usa', 'us'],
    'united kingdom': ['united kingdom', 'uk', 'great britain'],
  };
  const namesFor = (value) => (ALIASES[same(value)] ?? [value]).map(same);

  // Only an option that means the same thing. Nothing is chosen because it looks close.
  const matchOptions = (select, values) => values
    .map((value) => [...select.options].find((option) => !option.disabled && option.value !== '' && namesFor(value).includes(same(option.textContent))))
    .filter(Boolean);

  // Returns { value } or { options } or { file }, or { reason } when it should be left to the user.
  function valueFor(field, details) {
    const { element, key, info } = field;
    const { product, versions, images } = details;
    const missing = { reason: 'Not in your product details' };
    const tooStrict = { reason: 'None of your text fits the limit' };
    const unsure = { reason: 'Not sure what this is' };
    if (key === detect.UNSURE || !key) return unsure;

    if (element.type === 'file') {
      const image = images[key];
      if (!['logo', 'screenshot'].includes(key)) return unsure;
      if (!image) return { reason: `Add a ${key} to your product details` };
      if (!accepts(element.accept, image)) return { reason: `This needs another file type (${element.accept})` };
      const limit = info.hints.match(/(?:max|up to|under|less than|limit)\D{0,20}?(\d+(?:\.\d+)?)\s*(kb|mb)/i);
      if (limit && bytes(image).length > limit[1] * (limit[2].toLowerCase() === 'mb' ? 1048576 : 1024)) return { reason: `Your ${key} is larger than ${limit[1]} ${limit[2]}` };
      return { file: image };
    }
    if (key === 'logo' || key === 'screenshot') return unsure;
    if (element.isContentEditable) return { reason: 'Rich text box: paste this one from Copy details' };
    if (['number', 'date', 'datetime-local', 'month', 'week', 'time', 'color', 'range', 'tel'].includes(element.type)) return unsure;

    const limits = fit.readLimits(info.hints, element);
    const lists = { categories: product.categories, tags: product.tags, competitors: product.competitors };

    if (element.tagName === 'SELECT') {
      const wanted = lists[key] ?? { pricing: [product.pricing], country: [product.country], city: [product.city] }[key];
      if (!wanted) return unsure;
      if (!wanted.filter(Boolean).length) return missing;
      const options = matchOptions(element, wanted).slice(0, element.multiple ? limits.items.max : 1);
      return options.length ? { options } : { reason: 'No option matches your details' };
    }
    // A suggestion box needs a real choice from its list.
    if (element.getAttribute('role') === 'combobox' || element.getAttribute('aria-haspopup') === 'listbox' ||
        ['list', 'both'].includes(element.getAttribute('aria-autocomplete')) || element.list) return { reason: 'Choose from the list' };

    if (['tagline', 'short', 'long'].includes(key)) {
      if (!versions.length) return { reason: 'Add a text version to your product details' };
      const singleLine = element.tagName !== 'TEXTAREA';
      return check(element, fit.pickText(key, versions, limits, singleLine), tooStrict);
    }
    if (lists[key]) {
      if (!lists[key].length) return missing;
      const single = key === 'categories' && /category/i.test(info.name) && !/categories/i.test(info.name);
      return check(element, fit.pickItems(single ? lists[key].slice(0, 1) : lists[key], limits).join(', '), tooStrict);
    }

    const person = product.contactName.split(/\s+/);
    let value = {
      productName: product.name, url: product.url, company: product.company, contactName: product.contactName,
      email: product.email, city: product.city, country: product.country,
      location: [product.city, product.country].filter(Boolean).join(', '),
      firstName: person.length === 2 ? person[0] : '', lastName: person.length === 2 ? person[1] : '',
      ...product.social,
    }[key];
    if (key === 'pricing') return /model|type/i.test(info.name) && product.pricing ? check(element, product.pricing, tooStrict) : unsure;
    if (!value) return missing;
    if (detect.SOCIAL.includes(key) && element.type !== 'url' && (/handle|user ?name/i.test(info.hints) || /^@/.test(info.placeholder))) {
      const handle = new URL(value).pathname.split('/').filter(Boolean);
      if (handle.length !== 1) return unsure;
      value = `@${handle[0].replace(/^@/, '')}`;
    }
    return check(element, value, tooStrict, limits);
  }

  function check(element, value, otherwise, limits) {
    if (!value) return otherwise;
    if (limits && value.length > limits.chars.max) return otherwise;
    if (element.type === 'url' && !/^https?:/.test(value)) return { reason: 'Not sure what this is' };
    if (element.type === 'email' && !/^\S+@\S+$/.test(value)) return { reason: 'Not sure what this is' };
    return { value };
  }

  const accepts = (accept, { type, name }) => !accept || accept.split(',').map((item) => item.trim().toLowerCase()).some((item) =>
    item === type || item === '*/*' || (item.endsWith('/*') && type.startsWith(item.slice(0, -1))) || (item.startsWith('.') && name.toLowerCase().endsWith(item)));
  const bytes = ({ dataUrl }) => Uint8Array.from(atob(dataUrl.split(',')[1]), (char) => char.charCodeAt(0));

  // React and Vue listen for these events; the native setter gets past React's own value tracking.
  function put(element, { value, options, file }) {
    if (file) {
      const transfer = new DataTransfer();
      transfer.items.add(new File([bytes(file)], file.name, { type: file.type }));
      element.files = transfer.files;
    } else if (options) {
      if (element.multiple) for (const option of options) option.selected = true;
      else Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(element, options[0].value);
    } else {
      const type = element.tagName === 'TEXTAREA' ? HTMLTextAreaElement : HTMLInputElement;
      Object.getOwnPropertyDescriptor(type.prototype, 'value').set.call(element, value);
    }
    for (const name of ['input', 'change']) element.dispatchEvent(new Event(name, { bubbles: true }));
    if (!file) element.dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
  }

  app.fill = { valueFor, put };
})();
