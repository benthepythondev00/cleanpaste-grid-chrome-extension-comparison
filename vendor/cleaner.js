// Clipboard and table cleaning for CleanPaste Grid. Pure functions: no DOM, no network, no storage.

export const OPTION_KEYS = ['stripCurrency', 'tidyCells', 'trimEmpty', 'rectangularize', 'dedupeRows', 'formulaSafe'];

export function defaultOptions() {
  return {
    stripCurrency: true,
    tidyCells: true,
    trimEmpty: true,
    rectangularize: true,
    dedupeRows: false,
    formulaSafe: true,
  };
}

export function sanitizeOptions(raw) {
  const base = defaultOptions();
  if (!raw || typeof raw !== 'object') return base;
  for (const key of OPTION_KEYS) {
    if (typeof raw[key] === 'boolean') base[key] = raw[key];
  }
  return base;
}

const NAMED_ENTITIES = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '-', mdash: '-', hellip: '...',
  lsquo: "'", rsquo: "'", ldquo: '"', rdquo: '"', bull: ' ', middot: ' ', copy: '(c)', reg: '(R)',
  trade: '(TM)', euro: '\u20AC', pound: '\u00A3', yen: '\u00A5', cent: '\u00A2', times: 'x', divide: '/',
  minus: '-', plusmn: '\u00B1', frac12: '1/2', frac14: '1/4', frac34: '3/4',
};

export function decodeEntities(input) {
  return String(input ?? '').replace(/&(#x?[0-9a-fA-F]+|[a-zA-Z][a-zA-Z0-9]+);/g, (match, code) => {
    if (code[0] === '#') {
      const hex = code[1] === 'x' || code[1] === 'X';
      const value = parseInt(hex ? code.slice(2) : code.slice(1), hex ? 16 : 10);
      if (!Number.isFinite(value) || value <= 0 || value > 0x10ffff) return '';
      return String.fromCodePoint(value);
    }
    const named = NAMED_ENTITIES[code.toLowerCase()];
    return named === undefined ? match : named;
  });
}

export function normalizeNewlines(input) {
  return String(input ?? '').replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
}

function stripTags(html) {
  return decodeEntities(String(html ?? '').replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]*>/g, ' '));
}

function attrNumber(attrs, name) {
  const match = new RegExp(`${name}\\s*=\\s*["']?(\\d+)`, 'i').exec(attrs || '');
  const value = match ? parseInt(match[1], 10) : 1;
  return Number.isFinite(value) && value > 0 ? Math.min(value, 100) : 1;
}

function stripNestedTables(html) {
  let out = html;
  for (let guard = 0; guard < 20 && /<table\b/i.test(out); guard += 1) {
    const next = out.replace(/<table\b[^>]*>[\s\S]*?<\/table>/gi, ' ');
    if (next === out) break;
    out = next;
  }
  return out;
}

function extractTopLevelTables(html) {
  const clean = String(html ?? '').replace(/<!--[\s\S]*?-->/g, ' ');
  const tables = [];
  let cursor = 0;
  while (cursor < clean.length) {
    const open = /<table\b[^>]*>/i.exec(clean.slice(cursor));
    if (!open) break;
    const start = cursor + open.index;
    const innerStart = start + open[0].length;
    const tagRe = /<(\/?)table\b[^>]*>/gi;
    tagRe.lastIndex = innerStart;
    let depth = 1;
    let innerEnd = clean.length;
    let tag;
    while ((tag = tagRe.exec(clean))) {
      if (tag[1] === '/') depth -= 1;
      else depth += 1;
      if (depth === 0) {
        innerEnd = tag.index;
        cursor = tagRe.lastIndex;
        break;
      }
    }
    if (depth !== 0) cursor = clean.length;
    tables.push(clean.slice(innerStart, innerEnd));
  }
  return tables;
}

export function parseTableHtml(tableHtml) {
  const clean = stripNestedTables(String(tableHtml ?? ''))
    .replace(/<(thead|tbody|tfoot)\b[^>]*>/gi, '')
    .replace(/<\/(thead|tbody|tfoot)>/gi, '')
    .replace(/<\/tr\s*>/gi, '');
  const rowMatches = [...clean.matchAll(/<tr\b[^>]*>([\s\S]*?)(?=<tr\b|$)/gi)].map((m) => m[1]);
  const parsedRows = [];
  for (const rowHtml of rowMatches) {
    const cells = [];
    const cellMatches = [...rowHtml.matchAll(/<t[dh]\b([^>]*)>([\s\S]*?)(?=<t[dh]\b|$)/gi)];
    for (const match of cellMatches) {
      const attrs = match[1] || '';
      const text = stripTags(match[2] || '').replace(/\s+/g, ' ').trim();
      cells.push({
        text,
        colspan: attrNumber(attrs, 'colspan'),
        rowspan: attrNumber(attrs, 'rowspan'),
      });
    }
    if (cells.length) parsedRows.push(cells);
  }
  const grid = [];
  for (let r = 0; r < parsedRows.length; r += 1) {
    if (!grid[r]) grid[r] = [];
    let cursor = 0;
    for (const cell of parsedRows[r]) {
      while (grid[r][cursor] !== undefined) cursor += 1;
      for (let dr = 0; dr < cell.rowspan; dr += 1) {
        const targetRow = r + dr;
        if (!grid[targetRow]) grid[targetRow] = [];
        for (let dc = 0; dc < cell.colspan; dc += 1) {
          grid[targetRow][cursor + dc] = cell.text;
        }
      }
      cursor += cell.colspan;
    }
  }
  const width = grid.reduce((max, row) => Math.max(max, row.length), 0);
  return grid.map((row) => Array.from({ length: width }, (_, index) => (row && row[index] !== undefined ? row[index] : '')));
}

export function parseHtmlTables(html) {
  return extractTopLevelTables(html).map(parseTableHtml).filter((rows) => rows.length > 0);
}

function countOutsideQuotes(line, delimiter) {
  let count = 0;
  let quoted = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (quoted && line[i + 1] === '"') i += 1;
      else quoted = !quoted;
    } else if (!quoted && ch === delimiter) count += 1;
  }
  return count;
}

export function parseDelimitedText(text, delimiter) {
  const rows = [];
  let row = [];
  let cell = '';
  let quoted = false;
  const chars = normalizeNewlines(text);
  for (let i = 0; i < chars.length; i += 1) {
    const ch = chars[i];
    if (quoted) {
      if (ch === '"') {
        if (chars[i + 1] === '"') {
          cell += '"';
          i += 1;
        } else {
          quoted = false;
        }
      } else {
        cell += ch;
      }
    } else if (ch === '"' && cell === '') {
      quoted = true;
    } else if (ch === delimiter) {
      row.push(cell);
      cell = '';
    } else if (ch === '\n') {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }
  if (cell !== '' || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }
  return rows;
}

function parsePipeRow(line) {
  let text = line.trim();
  if (text.startsWith('|')) text = text.slice(1);
  if (text.endsWith('|') && !text.endsWith('\\|')) text = text.slice(0, -1);
  const cells = [];
  let current = '';
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (ch === '\\' && text[i + 1] === '|') {
      current += '|';
      i += 1;
    } else if (ch === '|') {
      cells.push(current);
      current = '';
    } else {
      current += ch;
    }
  }
  cells.push(current);
  return cells;
}

function isMarkdownSeparator(line) {
  const trimmed = String(line || '').trim();
  if (!trimmed.includes('-')) return false;
  return /^\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)+\|?$/.test(trimmed);
}

function parsePipeTable(lines) {
  const out = [];
  for (const line of lines) {
    if (!line.trim()) continue;
    if (isMarkdownSeparator(line)) continue;
    out.push(parsePipeRow(line));
  }
  return out;
}

function detectDelimiter(text) {
  const lines = text.split('\n').filter((line) => line.trim() !== '');
  if (!lines.length) return null;
  let best = null;
  for (const delimiter of ['\t', '|', ',', ';']) {
    const counts = lines.map((line) => countOutsideQuotes(line, delimiter));
    const max = Math.max(...counts);
    if (max < 1) continue;
    if (delimiter === ',' || delimiter === ';') {
      if (lines.length === 1 && max < 2) continue;
    }
    const same = counts.filter((count) => count === max).length;
    if (lines.length > 1 && same / lines.length < 0.6) continue;
    const score = (same / lines.length) * 100 + (delimiter === '\t' ? 12 : delimiter === '|' ? 8 : 0) + Math.min(max, 20);
    if (!best || score > best.score) best = { delimiter, score };
  }
  return best ? best.delimiter : null;
}

export function parsePasted(input) {
  const value = typeof input === 'string' ? input : input || {};
  const html = typeof value === 'object' && value !== null ? String(value.html || '') : '';
  const text = typeof value === 'object' && value !== null ? String(value.text || '') : value;
  if (html && /<table\b/i.test(html)) {
    const tables = parseHtmlTables(html);
    if (tables.length) return { source: 'html-table', tables };
  }
  const normalized = normalizeNewlines(text);
  const nonEmpty = normalized.split('\n').filter((line) => line.trim() !== '');
  if (!nonEmpty.length) return { source: 'text', tables: [] };

  const separatorIndex = normalized.split('\n').findIndex((line) => isMarkdownSeparator(line));
  if (separatorIndex > 0 && nonEmpty.filter((line) => line.includes('|')).length >= 2) {
    const rawLines = normalized.split('\n');
    const headerLine = rawLines[separatorIndex - 1];
    if (headerLine && headerLine.includes('|')) {
      const tableLines = [headerLine];
      for (let i = separatorIndex + 1; i < rawLines.length; i += 1) {
        const line = rawLines[i];
        if (!line.trim()) break;
        if (!line.includes('|')) break;
        tableLines.push(line);
      }
      const rows = parsePipeTable(tableLines);
      if (rows.length) return { source: 'markdown', tables: [rows] };
    }
  }

  if (normalized.includes('\t')) {
    const rows = parseDelimitedText(normalized, '\t');
    if (rows.length) return { source: 'tsv', tables: [rows] };
  }

  const delimiter = detectDelimiter(normalized);
  if (delimiter) {
    const rows = parseDelimitedText(normalized, delimiter);
    if (delimiter === '|') {
      for (const row of rows) {
        if (row.length > 1 && row[0].trim() === '' && /^\s*\|/.test(normalized)) row.shift();
        if (row.length > 1 && row[row.length - 1].trim() === '' && /\|\s*$/m.test(normalized)) row.pop();
      }
    }
    if (rows.length) {
      const source = delimiter === '|' ? 'pipe' : delimiter === ';' ? 'csv-semicolon' : 'csv';
      return { source, tables: [rows] };
    }
  }

  const rows = normalized.split('\n').map((line) => [line]);
  while (rows.length && rows[rows.length - 1][0] === '') rows.pop();
  return { source: 'text', tables: [rows] };
}

export function tidyCell(input) {
  let value = String(input ?? '');
  value = value.replace(/[\u200B-\u200D\u2060\uFEFF]/g, '');
  value = value.replace(/[\u00A0\u2007\u202F\u2009\u200A\u2028\u2029]/g, ' ');
  value = value.replace(/\s*\[\s*(?:\d{1,3}|note\s*\d{1,3})\s*\]\s*/gi, ' ');
  value = value.replace(/^\s*\[\s*[a-z]\s*\]\s*/i, '');
  value = value.replace(/\s*\[\s*[a-z]\s*\]\s*$/i, '');
  value = value.replace(/\s*[\u25B2\u25BC\u25BE\u25B4]\s*$/g, '');
  value = value.replace(/\s+/g, ' ');
  return value.trim();
}

const CURRENCY_SYMBOLS = /(?:US\$|CA\$|AU\$|NZ\$|HK\$|S\$|R\$|MX\$|[\u0024\u20AC\u00A3\u00A5\u20B9\u20BD\u20A9\u20AA\u20BA\u20B4\u20A6\u20B1\u0E3F\u20AB\u20A1\u20B2\u20B5\u20B8\u20BC\u20BE])/g;
const CURRENCY_CODES = /\b(?:USD|EUR|GBP|JPY|CAD|AUD|CHF|SEK|NOK|DKK|PLN|INR|CNY|RMB|HKD|SGD|NZD|MXN|BRL|ZAR|TRY|KRW)\b/gi;

export function cleanMoneyCell(input) {
  const raw = String(input ?? '').trim();
  if (!raw || !/\d/.test(raw)) return { value: raw, changed: false };
  let core = raw;
  let negative = false;
  if (/^\(.*\)$/.test(core)) {
    negative = true;
    core = core.slice(1, -1).trim();
  }
  const hadCurrency = CURRENCY_SYMBOLS.test(core) || CURRENCY_CODES.test(core);
  CURRENCY_SYMBOLS.lastIndex = 0;
  CURRENCY_CODES.lastIndex = 0;
  let stripped = core.replace(CURRENCY_SYMBOLS, ' ').replace(CURRENCY_CODES, ' ').replace(/\s+/g, '');
  if (!stripped) return { value: raw, changed: false };
  if (!/^[+-]?\(?\d[\d.,']*\)?%?$/.test(stripped)) return { value: raw, changed: false };
  const percent = stripped.endsWith('%');
  let number = percent ? stripped.slice(0, -1) : stripped;
  if (/^\(.*\)$/.test(number)) {
    negative = true;
    number = number.slice(1, -1);
  }
  if (number.startsWith('-')) {
    negative = true;
    number = number.slice(1);
  } else if (number.startsWith('+')) {
    number = number.slice(1);
  }
  number = number.replace(/['\s]/g, '');
  if (!/^\d[\d.,]*$/.test(number)) return { value: raw, changed: false };
  const hasDot = number.includes('.');
  const hasComma = number.includes(',');
  let normalized = number;
  if (hasDot && hasComma) {
    if (number.lastIndexOf(',') > number.lastIndexOf('.')) {
      normalized = number.replace(/\./g, '').replace(',', '.');
    } else {
      normalized = number.replace(/,/g, '');
    }
  } else if (hasComma) {
    const parts = number.split(',');
    if (/^\d{1,3}(,\d{3})+$/.test(number)) {
      normalized = number.replace(/,/g, '');
    } else if (parts.length === 2 && parts[1].length === 2) {
      normalized = `${parts[0]}.${parts[1]}`;
    } else if (parts.length === 2 && parts[1].length === 3) {
      normalized = `${parts[0]}${parts[1]}`;
    } else {
      return { value: raw, changed: false };
    }
  } else if (hasDot) {
    const parts = number.split('.');
    if (parts.length > 2) {
      if (parts.slice(1).every((part) => part.length === 3)) normalized = number.replace(/\./g, '');
      else return { value: raw, changed: false };
    }
  }
  if (!/^\d+(\.\d+)?$/.test(normalized)) return { value: raw, changed: false };
  if (normalized.includes('.') && /\.\d{3,}$/.test(normalized) && !hadCurrency) return { value: raw, changed: false };
  const sign = negative ? '-' : '';
  const out = `${sign}${normalized}${percent ? '%' : ''}`;
  return { value: out, changed: out !== raw };
}

export function isPlainNumber(value) {
  return /^[+-]?(?:\d[\d']*|\d*\.\d+)%?$/.test(String(value ?? '').trim().replace(/,/g, ''));
}

export function defuseFormula(input) {
  const value = String(input ?? '');
  if (!/^[=+\-@\t\r]/.test(value)) return value;
  if (isPlainNumber(value)) return value;
  return `'${value}`;
}

export function cleanGrid(rows, rawOptions = {}) {
  const options = sanitizeOptions(rawOptions);
  const stats = { currencyCells: 0, tidyCells: 0, formulaCells: 0, removedRows: 0, removedColumns: 0, duplicateRows: 0 };
  let grid = Array.isArray(rows)
    ? rows.map((row) => (Array.isArray(row) ? row.map((cell) => String(cell ?? '')) : [String(row ?? '')]))
    : [];
  grid = grid.map((row) =>
    row.map((cell) => {
      let value = cell;
      if (options.tidyCells) {
        const tidied = tidyCell(value);
        if (tidied !== value) stats.tidyCells += 1;
        value = tidied;
      }
      if (options.stripCurrency) {
        const money = cleanMoneyCell(value);
        if (money.changed) {
          value = money.value;
          stats.currencyCells += 1;
        }
      }
      if (options.formulaSafe) {
        const defused = defuseFormula(value);
        if (defused !== value) {
          value = defused;
          stats.formulaCells += 1;
        }
      }
      return value;
    })
  );
  if (options.trimEmpty) {
    const before = grid.length;
    grid = grid.filter((row) => row.some((cell) => cell !== ''));
    stats.removedRows = before - grid.length;
  }
  const maxCols = grid.reduce((max, row) => Math.max(max, row.length), 0);
  if (options.rectangularize) {
    grid = grid.map((row) => {
      const out = row.slice(0, maxCols);
      while (out.length < maxCols) out.push('');
      return out;
    });
  }
  if (options.trimEmpty && maxCols > 0) {
    const keep = [];
    for (let col = 0; col < maxCols; col += 1) {
      if (grid.some((row) => (row[col] ?? '') !== '')) keep.push(col);
    }
    if (keep.length !== maxCols) {
      grid = grid.map((row) => keep.map((col) => row[col] ?? ''));
      stats.removedColumns = maxCols - keep.length;
    }
  }
  if (options.dedupeRows) {
    const seen = new Set();
    grid = grid.filter((row) => {
      const key = JSON.stringify(row);
      if (seen.has(key)) {
        stats.duplicateRows += 1;
        return false;
      }
      seen.add(key);
      return true;
    });
  }
  return { rows: grid, stats };
}

export function formatTSV(rows) {
  return (rows || []).map((row) => row.map((cell) => String(cell ?? '').replace(/[\t\r\n]+/g, ' ')).join('\t')).join('\n');
}

export function formatCSV(rows) {
  return (rows || [])
    .map((row) =>
      row
        .map((cell) => {
          const text = String(cell ?? '');
          return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
        })
        .join(',')
    )
    .join('\n');
}

export function formatMarkdown(rows) {
  if (!rows || !rows.length) return '';
  const width = rows.reduce((max, row) => Math.max(max, row.length), 0);
  const escape = (cell) => String(cell ?? '').replace(/\\/g, '\\\\').replace(/\|/g, '\\|').replace(/\r?\n/g, ' ');
  const line = (row) => `| ${Array.from({ length: width }, (_, i) => escape(row[i] ?? '')).join(' | ')} |`;
  const lines = [line(rows[0]), `| ${Array.from({ length: width }, () => '---').join(' | ')} |`];
  for (let i = 1; i < rows.length; i += 1) lines.push(line(rows[i]));
  return lines.join('\n');
}

export function formatJSON(rows) {
  if (!rows || !rows.length) return '[]';
  const header = rows[0].map((cell) => String(cell ?? '').trim());
  const usableHeader = header.length > 0 && header.every((name) => name !== '') && new Set(header).size === header.length;
  if (!usableHeader || rows.length === 1) return JSON.stringify(rows, null, 2);
  const out = rows.slice(1).map((row) => {
    const item = {};
    header.forEach((name, index) => {
      item[name] = row[index] ?? '';
    });
    return item;
  });
  return JSON.stringify(out, null, 2);
}

export function cleanPasted(input, rawOptions = {}, tableIndex = 0) {
  const parsed = parsePasted(input);
  const tables = parsed.tables || [];
  const index = Number.isInteger(tableIndex) && tableIndex >= 0 && tableIndex < tables.length ? tableIndex : 0;
  const grid = cleanGrid(tables[index] || [], rawOptions);
  return {
    source: parsed.source,
    tableCount: tables.length,
    tableIndex: index,
    rows: grid.rows,
    stats: grid.stats,
    formatted: {
      tsv: formatTSV(grid.rows),
      csv: formatCSV(grid.rows),
      markdown: formatMarkdown(grid.rows),
      json: formatJSON(grid.rows),
    },
  };
}
