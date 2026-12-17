import assert from 'node:assert/strict';
import path from 'node:path';
import { COMMAND_NAMES } from '../src/commands';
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
  ['看周围', 'look'],
  ['环顾四周', 'look'],
  ['进入窗户', 'examine window'],
  ['钻进那个小窗户', 'examine window'],
  ['拿袋子', 'take brown sack'],
  ['拿胡椒', 'take brown sack'],
  ['看看邮箱', 'examine mailbox'],
  ['打开邮箱', 'open mailbox'],
  ['读传单', 'read leaflet'],
  ['拿灯', 'take lamp'],
  ['点灯', 'turn on lamp'],
  ['得分', 'score'],
  ['what can i do next', null],
  ['what should i do?', null],
  ['what i do?', null],
  ['bad game', null],
  ['where am i', 'look'],
  ['我能做什么', null],
  ['我该怎么办', null],
  ['我在哪', 'look'],
  ['look at mailbox', 'examine mailbox'],
  ['go north', 'north'],
  ['', null],
];

for (const [utterance, expected] of cases) {
  const actual = ruleBasedMap(utterance, glossary, vocabulary).command;
  assert.equal(actual, expected, `${JSON.stringify(utterance)} -> ${actual}`);
}

for (const direction of ['北', '南', '东', '西']) {
  assert.ok(COMMAND_NAMES.includes(direction), `missing completion: ${direction}`);
}
assert.ok(
  COMMAND_NAMES.every((name) => !name.includes(' / ')),
  'completion names must not contain composite direction labels'
);

console.log(`COMMAND MAPPING OK (${cases.length} cases)`);
