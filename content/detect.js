// Works out what each field on the page is asking for. When unsure, it says so.
(() => {
  const app = (globalThis.listiki ??= {});
  const { safety } = app;
  const UNSURE = 'unsure';

  const tidy = (text) => String(text ?? '').replace(/\s+/g, ' ').trim();
  // "productName", "product_name" and "product[name]" all become "product name".
  const words = (text) => tidy(String(text ?? '').replace(/([a-z])([A-Z])/g, '$1 $2').replace(/[_\-[\].:]+/g, ' ')).toLowerCase();

  const PRODUCT = '(?:product|app|application|tool|start ?up|software|service|project|saas|website|site|listing|solution|launch)';
  const NOT_OURS = /pricing (page|url|link)|video|demo\b|funding|revenue|\bmrr\b|problem|audience|team size|founded|\bdate\b|promo|coupon|discount|\boffer|hear about|referr|feature|\bwhy\b|\bhow\b|comment|message|\bnote|slug|user ?name|display name|feedback|question|testimonial|address|phone|\bzip\b|postal|\bblog\b|\bdocs?\b|documentation|\brss\b|app store|play store|affiliate|backlink|badge|changelog|\bsize\b|\bstage\b|job title|\brole\b|\b(starting|public) pric|pricing (explanation|details)|\bstore (url|link)\b|implementation|\bgeo\b/;
  // Sites the product profile has no place for.
  const OTHER_SITES = /discord|telegram|tik ?tok|reddit|mastodon|\bthreads\b|blue ?sky|pinterest|\bslack\b|calendly|product ?hunt|crunchbase|\bmedium (url|link|profile)\b/;
  const PERSONAL = /\b(your|founder|maker|personal|author|submitter)\b/;

  // First match wins, so the most specific come first.
  const RULES = [
    ['x', /\btwitter\b|\bx\.com\b|^x( \(?(url|link|handle|profile|account)\)?)?$/],
    ['linkedin', /linked ?in/], ['instagram', /instagram/], ['facebook', /facebook/],
    ['youtube', /you ?tube/], ['github', /git ?hub/],
    ['email', /email|\be[- ]mail/],
    ['firstName', /\b(first|given) name\b/], ['lastName', /\b(last|family) name\b|surname/],
    ['contactName', /\b(your|full|contact|founder|maker|submitter|author)('?s)?( full)? name\b|contact person|submitted by/],
    ['screenshot', /screen ?shots?|product images?|gallery/],
    ['logo', /\blogo\b|\bicon\b/],
    ['productName', new RegExp(`\\b${PRODUCT}('?s)? (name|title)\\b|\\bname of ((your|the) )?${PRODUCT}\\b|\\bai agent name\\b|\\bcompany or ${PRODUCT} name\\b`)],
    ['tagline', /tag ?line|slogan|one[- ]?liner|\bheadline\b|catch ?phrase|(one|single) (line|sentence)|elevator pitch/],
    ['short', /(short|brief|quick) (\w+ )?(description|desc|summary|intro|pitch)|description \(?(short|brief)|\bsummary\b|meta description/],
    ['long', /description|\bdescribe\b/],
    ['competitors', /competitors?|\balternatives?\b|similar (products|tools|apps)/],
    ['categories', /categor(y|ies)/],
    ['tags', /\btags?\b|\bkeywords?\b|\btopics?\b/],
    ['pricing', /\bpricing\b|\bprice\b|business model/],
    ['url', /\b(website|web site|home ?page|url|link|site|domain|landing page)\b/],
    ['company', /^(company|organi[sz]ation|business|legal)( (or )?(organi[sz]ation|entity))?( name)?$/],
    ['location', /\blocation\b|headquarters|\bhq\b|based in|city.*country/],
    ['city', /^(city|town)( name)?$/], ['country', /\bcountry\b/],
    ['long', new RegExp(`^(about|overview|details|about (your|the) ${PRODUCT}|tell us about (your|the) ${PRODUCT})$`)],
    ['name', /^name$/],
  ];
  const SOCIAL = ['x', 'linkedin', 'instagram', 'facebook', 'youtube', 'github'];
  const LISTING = ['productName', 'url', 'tagline', 'short', 'long', 'logo', 'screenshot', 'categories', 'tags'];

  // Returns a key from RULES, 'unsure', or null when the text says nothing useful.
  function recognise(text) {
    const clean = tidy(words(text)
      .replace(/\([^)]*\)/g, ' ').replace(/[*:?]/g, ' ').replace(/\b(required|optional)\b/g, ' ')
      .replace(/\be[- ]?mail address\b/g, 'email').replace(/\b(web|website|site|product|app) address\b/g, 'website')
      .replace(/^(enter|add|provide|what is|what's|upload)( (your|the|a))?\b/, ' '));
    if (!clean) return null;
    if (clean.length > 100) return UNSURE;
    const key = RULES.find(([, pattern]) => pattern.test(clean))?.[0] ?? null;
    if (NOT_OURS.test(clean) || OTHER_SITES.test(clean)) return UNSURE;
    // "X or LinkedIn" does not say which one it wants.
    if (SOCIAL.includes(key) && /^x (or|and|\/) (?!twitter)/.test(clean)) return UNSURE;
    // "Your Twitter" is a person's profile, not the product's.
    if (SOCIAL.includes(key) && PERSONAL.test(words(text))) return UNSURE;
    if (key === 'url' && /pricing|logo|image|social|profile|privacy|terms|personal/.test(clean)) return UNSURE;
    return key;
  }

  // Upload boxes: the button often says only "Browse", so the text around it decides.
  const PLAIN_UPLOAD = /\b(browse|upload|choose|select|add|drop|drag|click|tap|or|and|to|here|your|the|an?|new|from|computer|device|files?|images?|photos?|pictures?|png|jpe?g|webp|svg|gif)\b|[^a-z]/g;
  const OTHER_IMAGE = /video|badge|founder|avatar|profile|\bteam\b|\byour photo\b|cover|banner|thumbnail/;
  function imageKind(text) {
    const clean = words(text);
    const logo = /\blogos?\b|\bicon\b/.test(clean);
    const screenshot = /screen ?shots?|product images?|gallery/.test(clean);
    if (logo && screenshot) return UNSURE;
    if (logo || screenshot) return logo ? 'logo' : 'screenshot';
    return OTHER_IMAGE.test(clean) ? UNSURE : null;
  }
  function identifyImage(info) {
    const own = imageKind(info.visible);
    if (own) return own;
    // A real label that names something else, such as "Press kit", is not ours.
    if (info.visible && words(info.visible).replace(PLAIN_UPLOAD, '')) return UNSURE;
    const clues = new Set([imageKind(info.around), ...info.codes.map(imageKind)].filter(Boolean));
    if (!clues.size) return imageKind(info.box) ?? UNSURE;
    return clues.size === 1 ? [...clues][0] : UNSURE;
  }

  const CONTROL = 'input:not([type=hidden]):not([type=submit]):not([type=button]):not([type=reset]):not([type=image]), textarea, select, [contenteditable=""], [contenteditable=true]';

  function rendered(element) {
    if (!element?.checkVisibility({ opacityProperty: true, visibilityProperty: true })) return false;
    const box = element.getBoundingClientRect();
    return box.width > 3 && box.height > 3 && box.right + scrollX > 0 && box.bottom + scrollY > 0;
  }
  // File inputs and tick boxes are often hidden behind a styled box, so its container may stand in.
  // Hidden text fields are traps for bots and are left alone.
  function anchorOf(element) {
    if ((element.type === 'file' ? element.parentElement : element)?.closest('[aria-hidden=true], [inert]')) return null;
    // Skipped by the keyboard and by autofill: a trap for bots.
    if (element.type !== 'file' && element.getAttribute('tabindex') === '-1' && element.getAttribute('autocomplete') === 'off') return null;
    if (rendered(element)) return element;
    if (!['file', 'checkbox', 'radio'].includes(element.type)) return null;
    const box = element.labels?.[0] ?? element.parentElement;
    if (rendered(box)) return box;
    if (rendered(element.parentElement)) return element.parentElement;
    return element.type === 'file' ? ownBox(element, 3).find(rendered) ?? null : null;
  }
  // The boxes around an element that hold no other field, from the inside out.
  function ownBox(element, depth) {
    const boxes = [];
    for (let node = element.parentElement; node && node !== document.body && node.tagName !== 'FORM' && boxes.length < depth; node = node.parentElement) {
      if (node.querySelectorAll(CONTROL).length > 1) break;
      boxes.push(node);
    }
    return boxes;
  }
  // Dropzone.js keeps its file input at the end of the page, away from the box people see.
  // With several of them there is no telling which belongs to which, so they are left alone.
  function dropzoneOf(input) {
    if (!input.matches('.dz-hidden-input') || document.querySelectorAll('.dz-hidden-input').length > 1) return null;
    const zones = document.querySelectorAll('.dropzone, .dz-clickable');
    const outer = [...zones].filter((zone) => !zone.parentElement.closest('.dropzone, .dz-clickable'));
    return outer.length === 1 ? outer[0] : null;
  }

  // Text of a node without the contents of its controls.
  function textOf(node) {
    if (!node) return '';
    if (node.nodeType === Node.TEXT_NODE) return node.data;
    if (node.nodeType !== Node.ELEMENT_NODE || node.matches('script, style, select, textarea, button, noscript, [contenteditable=true]')) return '';
    if (node.matches('[hidden]') || node.id === app.PANEL_ID) return '';
    if (node.tagName === 'BR') return '\n';
    const inner = [...node.childNodes].map(textOf).join('');
    return /^(inline|contents)/.test(getComputedStyle(node).display) ? ` ${inner} ` : `\n${inner}\n`;
  }
  const lines = (text) => text.split('\n').map(tidy).filter(Boolean);

  // Skips a step number such as "1".
  const firstLine = (text) => text.find((line) => !/^\d+\.?$/.test(line)) ?? text[0];

  // Reads the text around a field that has no proper label.
  // label: a <label> just before it that is not linked to it. before: the closest plain text before it.
  function nearby(element) {
    const hints = [];
    for (let node = element; node.parentElement && node !== document.body && node.tagName !== 'FORM'; node = node.parentElement) {
      const alone = node.parentElement.querySelectorAll(CONTROL).length <= 1;
      const before = [];
      for (let item = node.previousSibling; item; item = item.previousSibling) {
        if (item.nodeType === Node.ELEMENT_NODE && (item.matches(CONTROL) || item.querySelector(CONTROL))) break;
        const text = lines(textOf(item));
        if (text.length) before.push({ text, label: item.nodeName === 'LABEL' || Boolean(item.querySelector?.('label')) });
        if (before.at(-1)?.label) break; // anything further back belongs to something else
      }
      if (alone) for (let item = node.nextSibling; item; item = item.nextSibling) hints.push(...lines(textOf(item)));
      if (before.length) {
        const label = before.find((item) => item.label);
        const best = label ?? before.find((item) => recognise(firstLine(item.text))) ?? before[0];
        const all = [...before.flatMap((item) => item.text), ...hints];
        return { label: label ? firstLine(label.text) : '', before: firstLine(best.text), hints: all.join(' ').length > 600 ? best.text : all };
      }
      if (!alone) break;
    }
    return { label: '', before: '', hints: hints.join(' ').length > 600 ? [] : hints };
  }

  const byIds = (ids) => (ids ?? '').split(/\s+/).filter(Boolean).map((id) => textOf(document.getElementById(id))).join('\n');

  // host: where the field appears on the page, when that is not the field itself.
  function describe(element, host = element) {
    const attribute = (name) => element.getAttribute(name) ?? '';
    const label = lines(byIds(attribute('aria-labelledby')) || [...(element.labels ?? [])].map(textOf).join('\n'));
    const around = nearby(host);
    const visible = label[0] || tidy(attribute('aria-label')) || around.label;
    const all = [...label, attribute('aria-label'), ...around.hints, ...lines(byIds(attribute('aria-describedby'))), attribute('placeholder'), attribute('title')];
    return {
      type: element.type ?? '',
      autocomplete: attribute('autocomplete'),
      visible,
      around: around.before,
      placeholder: attribute('placeholder'),
      name: visible || around.before || tidy(attribute('placeholder')) || words(attribute('name') || element.id) || 'Unnamed field',
      hints: [...new Set(all.map(tidy))].join('\n'),
      text: [...all, words(attribute('name')), words(element.id)].join('\n').toLowerCase(),
      own: [visible, attribute('aria-label'), attribute('placeholder'), words(attribute('name')), words(element.id)].join('\n').toLowerCase(),
      codes: [words(attribute('name')), words(element.id)],
      box: element.type === 'file' ? tidy([host, ...ownBox(host, 4)].at(-1).textContent).slice(0, 300) : '',
    };
  }

  function identify(info) {
    if (info.type === 'file') return identifyImage(info);
    const codes = info.codes.map(recognise);
    const example = /^https?:\/\/(www\.)?(your|my|example|acme)/i.test(info.placeholder) ? 'url' : recognise(info.placeholder);
    if (info.visible) {
      const key = recognise(info.visible);
      // "Name" alone could be the product or a person. The code name may settle it.
      if (key === 'name') return codes.find((code) => ['productName', 'contactName', 'company'].includes(code)) ?? 'name';
      // "Link" on a field called video_url is not the website.
      if (key === 'url' && codes.includes(UNSURE) && !codes.includes('url')) return UNSURE;
      return key ?? UNSURE;
    }
    const clues = [recognise(info.around), ...codes, example].filter(Boolean);
    if (clues.includes(UNSURE)) return UNSURE;
    const specific = clues.filter((key) => key !== 'name');
    // Forms often call a tagline "description" in their code. The visible text wins.
    const kinds = new Set(specific.map((key) => (['tagline', 'short', 'long'].includes(key) ? 'text' : key)));
    if (kinds.size > 1) return UNSURE;
    return specific[0] ?? clues[0] ?? (info.type === 'email' ? 'email' : UNSURE);
  }

  const groupOf = (element) => element.form ?? element.closest('form') ?? document.body;

  // Returns the fields worth filling or pointing out, and what kind of page this is.
  function scan({ loose = false, submitPath = '' } = {}) {
    const groups = new Map();
    let hasPassword = false;
    for (const element of document.querySelectorAll(CONTROL)) {
      if (element.parentElement?.closest('[contenteditable=true]')) continue;
      const zone = dropzoneOf(element);
      const host = zone ?? element;
      const anchor = zone ? (rendered(zone) ? zone : null) : anchorOf(element);
      if (!anchor || host.closest('nav, footer, [role=search]')) continue;
      hasPassword ||= element.type === 'password';
      const group = groupOf(host);
      const holder = host.closest('[class*=newsletter i], [id*=newsletter i], [class*=subscribe i], [id*=subscribe i]');
      const info = describe(element, host);
      if ((holder && holder !== document.body && !holder.contains(group)) || safety.isIgnored({ type: info.type, text: info.own })) continue;
      const reason = safety.userOnly(info);
      const box = ['checkbox', 'radio'].includes(info.type);
      const field = { element, anchor, info, group, reason, box, key: reason || box ? null : identify(info) };
      if (['logo', 'screenshot'].includes(field.key)) info.name = field.key === 'logo' ? 'Logo' : 'Screenshot'; // not "Browse"
      groups.set(group, [...(groups.get(group) ?? []), field]);
    }

    const fields = [];
    for (const [group, members] of groups) {
      const keys = new Set(members.map((field) => field.key).filter((key) => LISTING.includes(key)));
      const strong = [...keys].some((key) => key !== 'productName');
      const signup = members.filter((field) => !field.box).length <= 3 &&
        safety.NEWSLETTER.test(`${group === document.body ? '' : group.textContent} ${group.className} ${group.id}`.toLowerCase());
      if (signup && !strong) continue;
      if (/comment/i.test(`${group.id} ${group.className}`)) continue;
      settleNames(members, strong);
      const listing = members.some((field) => LISTING.includes(field.key));
      // One lone match could be a profile or settings page, unless this is the submit page itself.
      if (!listing || !(loose || keys.size >= 2 || location.pathname.replace(/\/$/, '') === submitPath.replace(/\/$/, ''))) continue;
      fields.push(...members);
    }
    return { fields, login: !fields.length && hasPassword };
  }

  // A bare "Name" is the product's only when the rest of the form leaves no doubt.
  function settleNames(members, strong) {
    const inputs = members.filter((field) => !field.box);
    for (const [i, field] of inputs.entries()) {
      if (field.key !== 'name') continue;
      const nextToEmail = [inputs[i - 1], inputs[i + 1]].some((other) => other?.key === 'email' || other?.info.type === 'email') ||
        inputs.some((other) => other.key === 'company');
      const named = inputs.some((other) => other.key === 'productName');
      field.key = strong && !named && !nextToEmail ? 'productName' : named && nextToEmail ? 'contactName' : UNSURE;
    }
  }

  app.detect = { recognise, identifyImage, scan, describe, rendered, UNSURE, SOCIAL };
})();
