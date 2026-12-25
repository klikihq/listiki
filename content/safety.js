// Every "must never" rule lives here.
//
// Also true of everything in this folder, and checked by tests/unit/safety.test.js:
// nothing clicks, submits or presses keys on the page, and nothing ticks a box.
(() => {
  const app = (globalThis.listiki ??= {});

  const PASSWORD = /pass ?word|pass ?code|pass ?phrase/;
  const OTP = /\botp\b|one.?time (code|pass)|verification code|security code|auth(entication|enticator)? code|\b2fa\b|\bmfa\b|\bpin\b/;
  const PAYMENT = /card (number|holder)|(credit|debit) card|name on card|\bcvv?c?\b|expiry|expiration|\biban\b|\bupi\b|routing number|account number|sort code|billing/;
  const CAPTCHA = /captcha|turnstile|human|robot|(anti.?|no )spam (check|question|protection)|security (question|check|answer)|\bmaths?\b/;
  const NUMBER = '(?:\\d+|one|two|three|four|five|six|seven|eight|nine|ten)';
  const SUM = new RegExp(`\\b${NUMBER}\\s*(?:[+*]|plus|minus|times)\\s*${NUMBER}\\b|\\d\\s*[-−–x×÷/]\\s*\\d+\\s*[=?]|\\bsum of\\b|(?:what is|what's|solve|calculate)\\s+${NUMBER}\\b`);
  const CONSENT = /\bterms\b|privacy|consent|\bagree|\baccept\b|gdpr|conditions|guidelines/;
  const NEWSLETTER = /newsletter|subscri|mailing list|weekly (email|digest)|stay (up to date|updated|in the loop)|get (updates|the latest)/;
  const SEARCH = /\bsearch\b|^filter\b/;
  const TRAP = /honey ?pot|leave (this|it)?.{0,20}(blank|empty)|do not fill|don't fill/;

  // Returns why only the user may deal with this field, or '' if it is safe to consider.
  // `text` is everything known about the field, in lower case.
  function userOnly({ type = '', autocomplete = '', text = '' }) {
    // Help text such as "no password needed" does not turn an email or address field into a password.
    const password = PASSWORD.test(text) && !['email', 'url'].includes(type);
    if (type === 'password' || /password/.test(autocomplete) || password) return 'Password: yours to fill';
    if (/one-time-code/.test(autocomplete) || OTP.test(text)) return 'Code: yours to fill';
    if (/(^|\s)cc-/.test(autocomplete) || PAYMENT.test(text)) return 'Payment: yours to fill';
    if (CAPTCHA.test(text) || SUM.test(text)) return 'Human check: yours to answer';
    if (type === 'checkbox' && CONSENT.test(text)) return 'Read this and decide';
    return '';
  }

  // Fields to leave alone without even mentioning them.
  const isIgnored = ({ type = '', text = '' }) =>
    type === 'search' || SEARCH.test(text) || NEWSLETTER.test(text) || TRAP.test(text);

  // Something the user has typed or chosen is never replaced.
  const edited = new WeakSet();
  const noteEdit = (event) => {
    if (event.isTrusted) edited.add(event.composedPath()[0]);
  };
  function watchUser(root) {
    root.addEventListener('input', noteEdit, true);
    root.addEventListener('change', noteEdit, true);
  }

  const wasEdited = (element) => edited.has(element);

  const PLACEHOLDER_OPTION = /^\W*$|^\W*(select|choose|pick|please|none selected)\b/i;
  function isEmpty(element) {
    if (element.type === 'file') return element.files.length === 0;
    if (element.tagName === 'SELECT') {
      return [...element.selectedOptions].every((option) =>
        option.value === '' || option.disabled || PLACEHOLDER_OPTION.test(option.textContent.trim()));
    }
    // Some sites start an address off with a bare "https://".
    return /^(https?:\/\/(www\.)?)?$/.test((element.isContentEditable ? element.textContent : element.value).trim());
  }

  // asked: the user pressed "Fill again", so an emptied field may be filled once more.
  const mayFill = (element, asked) =>
    !['checkbox', 'radio', 'password', 'hidden', 'submit', 'button', 'image', 'reset'].includes(element.type) &&
    !element.disabled && !element.readOnly && isEmpty(element) && (asked || !edited.has(element));

  app.safety = { userOnly, isIgnored, isEmpty, mayFill, watchUser, wasEdited, NEWSLETTER };
})();
