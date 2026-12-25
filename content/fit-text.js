// Works out a field's limits and picks the longest text that respects them.
(() => {
  const app = (globalThis.listiki ??= {});
  const number = (text) => Number(text.replace(/,/g, ''));
  const N = '([1-9][\\d,]*)';
  const MAX = '(?:max(?:imum)?(?: of)?|up to|under|less than|no more than|at most|limit(?:ed to)?(?: of)?|within|choose|select|pick)\\.?:?';
  const MIN = '(?:min(?:imum)?(?: of)?|at least|more than|no less than)\\.?:?';

  function range(text, unit) {
    const find = (pattern) => text.match(new RegExp(pattern, 'i'));
    const between = find(`${N}\\s*(?:-|–|—|to|and)\\s*${N}\\s*${unit}`);
    if (between) return { min: number(between[1]), max: number(between[2]) };
    const max = find(`${MAX}\\s*${N}\\s*${unit}`) ?? find(`${N}\\s*${unit}\\s*(?:max|or (?:less|fewer)|limit|left|remaining)`);
    const min = find(`${MIN}\\s*${N}\\s*${unit}`) ?? find(`${N}\\s*${unit}\\s*(?:min|or more)`);
    // "Tagline (60 characters)" means at most 60.
    const plain = !max && !min ? find(`${N}\\s*${unit}`) : null;
    return { min: min ? number(min[1]) : 0, max: max || plain ? number((max ?? plain)[1]) : Infinity };
  }

  function readLimits(text, { maxLength = -1, minLength = -1 } = {}) {
    const chars = range(text, '(?:char(?:acter)?s?|letters)\\b');
    const counter = text.match(/(?:^|\s)0\s*\/\s*(\d{2,5})(?:\s|$)/);
    if (counter) chars.max = Math.min(chars.max, Number(counter[1]));
    if (maxLength >= 0) chars.max = Math.min(chars.max, maxLength);
    if (minLength > 0) chars.min = Math.max(chars.min, minLength);
    return {
      chars,
      words: range(text, 'words?\\b'),
      items: range(text, '(?:\\w+ )?(?:tags?|keywords?|topics?|categor(?:y|ies)|competitors?|alternatives?)\\b'),
    };
  }

  const countWords = (text) => text.split(/\s+/).filter(Boolean).length;
  // A line break can count as two characters once a form is sent.
  const length = (text) => text.length + (text.match(/\n/g)?.length ?? 0);
  const within = (value, { min, max }) => value >= min && value <= max;
  const fits = (text, limits) => within(length(text), limits.chars) && within(countWords(text), limits.words);

  // The text, then the same text ending at each earlier full sentence. Never mid-sentence.
  function sentenceCuts(text) {
    const ends = [...text.matchAll(/[.!?]["')]?(?=\s)/g)].map((match) => match.index + match[0].length);
    return [text, ...ends.reverse().map((end) => text.slice(0, end))];
  }

  // versions: the chosen text version first, then the others as a fallback.
  function pickText(kind, versions, limits, singleLine = false) {
    for (const version of versions) {
      const options = {
        tagline: [version.tagline],
        short: [version.short, version.tagline],
        long: [...(singleLine ? [] : sentenceCuts(version.long)), version.short, version.tagline],
      }[kind];
      const best = options.filter((text) => text && fits(text, limits)).sort((a, b) => b.length - a.length)[0];
      if (best) return best;
    }
    return '';
  }

  // As many whole items as the limits allow.
  function pickItems(items, limits, separator = ', ') {
    let picked = items.slice(0, limits.items.max);
    while (picked.length && picked.join(separator).length > limits.chars.max) picked = picked.slice(0, -1);
    return picked.length >= limits.items.min ? picked : [];
  }

  app.fit = { readLimits, pickText, pickItems, fits };
})();
