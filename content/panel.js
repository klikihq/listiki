// The small panel in the corner. It lives in a Shadow DOM, so page styles cannot touch it.
(() => {
  const app = (globalThis.listiki ??= {});
  app.PANEL_ID = 'listiki-panel';

  const CSS = `
    :host { all: initial; position: fixed; right: 16px; bottom: 16px; z-index: 2147483647; }
    * { box-sizing: border-box; }
    .box { width: 300px; max-height: min(520px, 80vh); display: flex; flex-direction: column; background: #fff; color: #09090b; border: 1px solid #e4e4e7; border-radius: 12px; box-shadow: 0 12px 32px #0003; font: 14px/1.4 system-ui, sans-serif; }
    header { display: flex; align-items: center; gap: 8px; padding: 10px 8px 10px 16px; border-bottom: 1px solid #e4e4e7; }
    header b { flex: 1; font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    main { overflow: auto; padding: 12px 16px; }
    p { margin: 0 0 12px; color: #63636c; } h2 { font-size: 13px; font-weight: 600; margin: 0 0 4px; } ul { margin: 0 0 12px; padding: 0; list-style: none; }
    li { position: relative; padding: 3px 0 3px 16px; overflow-wrap: anywhere; }
    li::before { content: ""; position: absolute; left: 1px; top: 9px; width: 7px; height: 7px; border-radius: 9px; background: #10b981; }
    .needs li::before { background: #f59e0b; } small { color: #63636c; display: block; }
    footer { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; padding: 12px 16px 16px; border-top: 1px solid #e4e4e7; }
    button { font: inherit; font-weight: 500; color: inherit; background: #fff; border: 1px solid #e4e4e7; border-radius: 8px; min-height: 36px; padding: 6px 8px; box-shadow: 0 1px 2px #0000000d; cursor: pointer; transition: background-color .15s; }
    button:hover { background: #f4f4f5; } button:focus-visible { outline: 1px solid #71717a; box-shadow: 0 0 0 3px #a1a1aa80; }
    .main { grid-column: 1 / -1; background: #ff5a1f; border-color: transparent; font-weight: 600; } .main:hover { background: #f94d10; }
    .main ~ button:last-child:nth-child(even) { grid-column: 1 / -1; }
    .plain { border: 0; box-shadow: none; min-height: 28px; padding: 2px 8px; color: #63636c; }
    .copy { display: flex; gap: 8px; align-items: center; padding: 4px 0; } .copy span { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } .copy b { font-weight: 600; }
    .copy button { min-height: 28px; padding: 2px 10px; font-size: 13px; }
    [hidden] { display: none !important; }`;

  function make(tag, props = {}, ...children) {
    const node = Object.assign(document.createElement(tag), props);
    node.append(...children.filter(Boolean));
    return node;
  }

  // actions: { submitted, skip, fillAgain }, where submitted and skip exist only for launched tabs.
  function createPanel({ appName, title, details, manual, actions }) {
    document.getElementById(app.PANEL_ID)?.remove();
    const host = make('div', { id: app.PANEL_ID });
    const shadow = host.attachShadow({ mode: 'open' });
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(CSS);
    shadow.adoptedStyleSheets = [sheet];

    // Only a real click counts, so the page itself cannot press these.
    const button = (text, action, className = '') => {
      const node = make('button', { type: 'button', textContent: text, className });
      node.addEventListener('click', (event) => event.isTrusted && action(node));
      return node;
    };
    const message = make('p');
    message.setAttribute('role', 'status');
    const lists = make('div');
    const copies = make('div', { hidden: !manual }, ...details.map(([name, value]) => {
      const row = make('div', { className: 'copy' }, make('span', { title: value }, make('b', { textContent: `${name} ` }), value));
      row.append(button('Copy', (node) => copy(value, node, shadow)));
      return row;
    }));
    const main = make('main', {}, message, lists, copies);
    const footer = make('footer', {},
      actions.submitted && button('Submitted, next', actions.submitted, 'main'),
      actions.skip && button('Skip', actions.skip),
      !manual && button('Fill again', actions.fillAgain),
      button('Copy details', () => { copies.hidden = !copies.hidden; if (!copies.hidden) copies.scrollIntoView({ block: 'nearest' }); }));
    const hide = button('Hide', () => {
      main.hidden = footer.hidden = !main.hidden;
      hide.textContent = main.hidden ? 'Show' : 'Hide';
    }, 'plain');
    shadow.append(make('div', { className: 'box' }, make('header', {}, make('b', { textContent: `${appName}: ${title}` }), hide), main, footer));
    document.documentElement.append(host);

    const list = (name, className, items) => items.length > 0 && make('section', { className },
      make('h2', { textContent: `${name} (${items.length})` }),
      make('ul', {}, ...items.map(({ label, reason }) => make('li', { textContent: label }, reason && make('small', { textContent: reason })))));

    let last;
    return {
      host,
      render({ text, filled, needs }) {
        const next = JSON.stringify([text, filled, needs]);
        if (next === last) return;
        last = next;
        message.textContent = text;
        lists.replaceChildren(...[list('Needs you', 'needs', needs), list('Filled', 'filled', filled)].filter(Boolean));
      },
      finish(text) {
        message.textContent = text;
        lists.replaceChildren();
        copies.hidden = true;
        footer.remove();
      },
    };
  }

  async function copy(value, node, shadow) {
    let done = true;
    try {
      await navigator.clipboard.writeText(value);
    } catch {
      const area = make('textarea', { value });
      shadow.append(area);
      area.select();
      done = document.execCommand('copy');
      area.remove();
    }
    node.textContent = done ? 'Copied' : 'Failed';
    setTimeout(() => { node.textContent = 'Copy'; }, 1500);
  }

  app.createPanel = createPanel;
})();
