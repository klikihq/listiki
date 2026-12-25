// Accepts "example.com" as well as a full address. Returns '' if it is not a web address.
export function cleanUrl(value, { httpsOnly = false } = {}) {
  const text = String(value ?? '').trim();
  if (!text) return '';
  try {
    const url = new URL(/^[a-z][a-z0-9+.-]*:/i.test(text) && !/^[^/:]+:\d+/.test(text) ? text : `https://${text}`);
    const allowed = httpsOnly ? ['https:'] : ['https:', 'http:'];
    if (!allowed.includes(url.protocol) || !url.hostname.includes('.')) return '';
    if (url.username || url.password) return '';
    return url.href;
  } catch {
    return '';
  }
}

// Same page, ignoring www, trailing slash and #fragment.
export function urlKey(value) {
  const url = new URL(value);
  return url.hostname.replace(/^www\./, '') + url.pathname.replace(/\/+$/, '') + url.search;
}

export const originPattern = (value) => `https://${new URL(value).hostname}/*`;
