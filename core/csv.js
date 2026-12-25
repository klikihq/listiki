export function parseCsv(text) {
  const rows = [];
  let row = [];
  let cell = '';
  let quoted = false;
  const source = text.replace(/^\uFEFF/, '');
  for (let i = 0; i < source.length; i++) {
    const char = source[i];
    if (quoted) {
      if (char !== '"') cell += char;
      else if (source[i + 1] === '"') { cell += '"'; i++; }
      else quoted = false;
    } else if (char === '"' && cell === '') quoted = true;
    else if (char === ',') { row.push(cell); cell = ''; }
    else if (char === '\n' || char === '\r') {
      if (char === '\r' && source[i + 1] === '\n') i++;
      row.push(cell); rows.push(row); row = []; cell = '';
    } else cell += char;
  }
  if (cell !== '' || row.length) { row.push(cell); rows.push(row); }

  const [header = [], ...body] = rows.filter((cells) => cells.some((value) => value.trim()));
  const keys = header.map((key) => key.trim());
  return body.map((cells) => Object.fromEntries(
    keys.map((key, i) => [key, (cells[i] ?? '').trim().replace(/^'(?=[=+\-@])/, '')]),
  ));
}

export function toCsv(columns, rows) {
  const encode = (value) => {
    let text = String(value ?? '');
    // Stops spreadsheets running a cell as a formula.
    if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
    return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
  };
  return [columns, ...rows.map((row) => columns.map((key) => row[key]))]
    .map((cells) => cells.map(encode).join(','))
    .join('\r\n') + '\r\n';
}
