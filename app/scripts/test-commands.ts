import assert from 'node:assert/strict';
import path from 'node:path';
import { loadGlossary, loadVocabulary, ruleBasedMap } from '../electron/llm';

const root = path.join(process.cwd(), '..');
const glossary = loadGlossary(path.join(root, 'docs', 'glossary-starter.csv'));
const vocabulary = loadVocabulary(path.join(root, 'docs', 'vocabulary.csv'));

const cases: Array<[string, string | null]> = [
  ['北', 'north'],
  ['往北走', 'north'],
  ['向南', 'south'],
  ['东', 'east'],
  ['西', 'west'],
  ['看', 'look'],
  ['看看邮箱', 'examine mailbox'],
  ['打开邮箱', 'open mailbox'],
  ['读传单', 'read leaflet'],
  ['拿灯', 'take lamp'],
  ['点灯', 'turn on lamp'],
  ['得分', 'score'],
  ['', null],
];

for (const [utterance, expected] of cases) {
  const actual = ruleBasedMap(utterance, glossary, vocabulary).command;
  assert.equal(actual, expected, `${JSON.stringify(utterance)} -> ${actual}`);
}

console.log(`COMMAND MAPPING OK (${cases.length} cases)`);
