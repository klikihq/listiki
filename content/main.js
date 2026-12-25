// Runs on a submit page: fill, outline, report, and look again when the page changes.
(() => {
  const app = (globalThis.listiki ??= {});
  if (app.start) return; // already loaded in this page
  const { safety, detect, fill } = app;

  let run;
  safety.watchUser(document);

  app.start = (options) => {
    if (run && !run.stopped) {
      run.loose ||= options.loose;
      pass(options.loose);
      return;
    }
    run = { ...options, done: new Map(), files: new Set(), tries: new WeakMap(), marked: new Set(), stopped: false };
    run.panel = app.createPanel({
      appName: options.appName,
      title: options.title,
      manual: options.manual,
      details: detailRows(options),
      actions: {
        ...(options.tracked && { submitted: () => finish('submitted'), skip: () => finish('skipped') }),
        fillAgain: () => pass(true),
      },
    });
    if (options.manual) {
      run.panel.render({ text: 'This site asks people to submit by hand, so nothing is filled. Copy your details from here.', filled: [], needs: [] });
      return;
    }
    run.observer = new MutationObserver((changes) => {
      if (changes.some(({ target }) => !run.panel.host.contains(target))) soon();
    });
    run.observer.observe(document.documentElement, {
      subtree: true, childList: true, attributes: true,
      attributeFilter: ['class', 'style', 'hidden', 'disabled', 'aria-hidden', 'open'],
    });
    document.addEventListener('input', soon, true);
    document.addEventListener('change', soon, true);
    pass(options.loose);
  };

  let timer;
  let since = 0;
  function soon() {
    // Waits for the page to settle, but not for ever on a page that never stops moving.
    since ||= Date.now();
    clearTimeout(timer);
    timer = setTimeout(() => pass(false), Date.now() - since > 1500 ? 0 : 250);
  }

  function pass(asked) {
    clearTimeout(timer);
    since = 0;
    if (!run || run.stopped || run.manual) return;
    run.loose ||= asked;
    const { fields, login } = detect.scan(run);
    const needs = [];
    const marks = new Map();
    const need = (anchor, label, reason) => {
      marks.set(anchor, 'needs');
      needs.push({ label: short(label), reason });
    };

    for (const field of fields) {
      const { element, anchor, info, reason, box } = field;
      if (box) { checkBox(field, need); continue; }
      const mine = run.done.get(element);
      if (!safety.isEmpty(element)) {
        if (mine && !safety.wasEdited(element)) marks.set(anchor, 'filled');
        continue;
      }
      if (element.type === 'file' && (mine || run.files.has(field.key))) {
        if (mine) marks.set(anchor, 'filled'); // many pages empty the box once they have the file
        continue;
      }
      if (reason) { need(anchor, info.name, reason); continue; }
      if (!safety.mayFill(element, asked)) { need(anchor, info.name, 'Left as you had it'); continue; }

      const result = fill.valueFor(field, run);
      if (result.reason) { need(anchor, info.name, result.reason); continue; }
      const tries = asked ? 0 : run.tries.get(element) ?? 0;
      if (tries >= 3) { need(anchor, info.name, 'The page did not keep the text'); continue; }
      run.tries.set(element, tries + 1);
      fill.put(element, result);
      if (element.type === 'file') run.files.add(field.key);
      if (safety.isEmpty(element) && element.type !== 'file') { need(anchor, info.name, 'The page did not keep the text'); continue; }
      run.done.set(element, short(info.name));
      marks.set(anchor, 'filled');
    }
    if (fields.length) checkCaptchas(need);

    for (const anchor of run.marked) if (!marks.has(anchor)) delete anchor.dataset.listiki;
    for (const [anchor, state] of marks) if (anchor.dataset.listiki !== state) anchor.dataset.listiki = state;
    run.marked = new Set(marks.keys());

    const filled = [...run.done]
      .filter(([element]) => !safety.wasEdited(element))
      .map(([, label]) => ({ label }));
    const text = login ? 'Log in first. The form is filled when you come back to it.'
      : !fields.length ? 'No form here yet. It is filled as soon as you open it.'
      : needs.length ? 'Check everything, finish the amber fields, then submit it yourself.'
      : 'Check everything, then submit it yourself.';
    run.panel.render({ text, filled, needs });
  }

  // Boxes are never ticked. Only the ones the user must deal with are pointed out.
  function checkBox({ element, anchor, info, reason }, need) {
    if (element.type === 'radio') {
      const group = [...document.getElementsByName(element.name)].filter((item) => item.type === 'radio' && item.form === element.form);
      if (element !== group[0] || group.some((item) => item.checked)) return;
      const legend = element.closest('fieldset')?.querySelector('legend')?.textContent;
      need(element.closest('fieldset, [role=radiogroup]') ?? anchor, legend || info.name, 'Yours to choose');
    } else if (!element.checked && (reason || element.required)) {
      need(anchor, info.name, reason || 'Yours to choose');
    }
  }

  function checkCaptchas(need) {
    for (const frame of document.querySelectorAll('iframe[src*=captcha i], iframe[src*="challenges.cloudflare.com"]')) {
      if (!/size=invisible|\/bframe/.test(frame.src) && detect.rendered(frame)) need(frame.parentElement, 'CAPTCHA', 'Human check: yours to answer');
    }
  }

  const short = (text) => (text.length > 60 ? `${text.slice(0, 60).replace(/\s+\S*$/, '')}…` : text);

  async function finish(status) {
    let answer;
    try {
      answer = await chrome.runtime.sendMessage({ type: 'finish', status });
    } catch {
      answer = { error: 'Reload the page and try again.' };
    }
    if (answer?.error) {
      run.panel.render({ text: `Not saved. ${answer.error}`, filled: [], needs: [] });
      return;
    }
    run.stopped = true;
    run.observer?.disconnect();
    for (const anchor of run.marked) delete anchor.dataset.listiki;
    run.panel.finish(status === 'submitted' ? 'Marked as submitted.' : 'Skipped.');
  }

  function detailRows({ product, versions }) {
    const [text = {}] = versions;
    return [
      ['Name', product.name], ['Website', product.url], ['Tagline', text.tagline], ['Short description', text.short],
      ['Long description', text.long], ['Categories', product.categories.join(', ')], ['Tags', product.tags.join(', ')],
      ['Pricing', product.pricing], ['Competitors', product.competitors.join(', ')], ['Company', product.company],
      ['Contact', product.contactName], ['Email', product.email], ['City', product.city], ['Country', product.country],
      ...Object.entries(product.social),
    ].filter(([, value]) => value);
  }
})();
