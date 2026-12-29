#!/usr/bin/env node
// Run the real CleanPaste Grid cleaner source on the fixed fixtures.
// Usage: node scripts/run_cleaner.mjs [--json]

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { cleanPasted, defaultOptions } from '../vendor/cleaner.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const tableText = fs.readFileSync(path.join(ROOT, 'fixtures', 'messy_table.tsv'), 'utf8');
const proseText = fs.readFileSync(path.join(ROOT, 'fixtures', 'messy_prose.txt'), 'utf8');

const defaults = cleanPasted(tableText, defaultOptions());
const dedupe = cleanPasted(tableText, { ...defaultOptions(), dedupeRows: true });
const prose = cleanPasted(proseText, defaultOptions());

function pick(result) {
  return {
    source: result.source,
    tableCount: result.tableCount,
    stats: result.stats,
    rows: result.rows,
    formatted: result.formatted,
  };
}

const output = {
  fixture_table: 'fixtures/messy_table.tsv',
  fixture_prose: 'fixtures/messy_prose.txt',
  defaults: pick(defaults),
  dedupe: pick(dedupe),
  prose: pick(prose),
};

if (process.argv.includes('--json')) {
  process.stdout.write(`${JSON.stringify(output, null, 2)}\n`);
} else {
  const s = dedupe.stats;
  console.log('CleanPaste Grid cleaner benchmark');
  console.log(`Table fixture: ${tableText.trimEnd().split(/\r?\n/).length} input rows -> ${dedupe.rows.length} rows x ${dedupe.rows[0]?.length || 0} columns`);
  console.log(`Stats with dedupe: currency=${s.currencyCells} tidy=${s.tidyCells} formula=${s.formulaCells} removedRows=${s.removedRows} removedColumns=${s.removedColumns} duplicateRows=${s.duplicateRows}`);
  console.log('Cleaned TSV preview:');
  console.log(dedupe.formatted.tsv);
  console.log(`Prose fixture: source=${prose.source} rows=${prose.rows.length} columns=${prose.rows[0]?.length || 0} tidy=${prose.stats.tidyCells}`);
}
