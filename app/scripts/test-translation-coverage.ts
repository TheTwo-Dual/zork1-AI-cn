import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const root = path.join(process.cwd(), '..');
const manifest = JSON.parse(
  fs.readFileSync(path.join(root, 'translation', 'manifest.json'), 'utf8')
);
const memory = JSON.parse(
  fs.readFileSync(path.join(root, 'translation', 'tm.json'), 'utf8')
);

assert.equal(memory.version, 1, 'tm.json version');
assert.ok(manifest.total_rows >= 1500, `manifest rows: ${manifest.total_rows}`);
assert.ok(manifest.total_words >= 10000, `manifest words: ${manifest.total_words}`);

const entries = Object.values(memory.entries ?? {}) as Array<{
  source?: string;
  translation?: string;
  category?: string;
}>;
assert.ok(entries.length >= manifest.total_rows, `tm entries: ${entries.length}`);

const empty = entries.filter(
  (entry) => !String(entry.source ?? '').trim() || !String(entry.translation ?? '').trim()
);
assert.equal(empty.length, 0, `${empty.length} empty tm entries`);

const categories = new Map<string, number>();
for (const entry of entries) {
  const category = entry.category ?? 'unknown';
  categories.set(category, (categories.get(category) ?? 0) + 1);
}
for (const required of ['room', 'object', 'routine', 'pattern', 'runtime']) {
  assert.ok((categories.get(required) ?? 0) > 0, `missing category: ${required}`);
}

console.log(
  `TRANSLATION COVERAGE OK (${entries.length} entries, ${manifest.total_rows} manifest rows, ${manifest.total_words} words)`
);
