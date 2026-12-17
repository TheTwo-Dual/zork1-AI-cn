import assert from 'node:assert/strict';
import path from 'node:path';
import { loadGlossary, loadVocabulary, ruleBasedMap } from '../electron/llm';
import { parseChinese, tokenizeChinese } from '../electron/nlu/zh-parser';

const root = path.join(process.cwd(), '..');
const glossary = loadGlossary(path.join(root, 'docs', 'glossary-starter.csv'));
const vocabulary = loadVocabulary(path.join(root, 'docs', 'vocabulary.csv'));

const cases: Array<[string, string | null]> = [
  ['把蛋拿起来', 'take egg'],
  ['把蛋从邮箱里拿出来', 'take egg'],
  ['把钥匙从邮箱里拿出来', 'take key'],
  ['从邮箱里拿钥匙', 'take key'],
  ['把钥匙放进邮箱', 'put key in mailbox'],
  ['把钥匙放在邮箱里', 'put key in mailbox'],
  ['把蛋扔进邮箱', 'put egg in mailbox'],
  ['把蛋扔到邮箱里', 'put egg in mailbox'],
  ['把蛋扔下', 'drop egg'],
  ['把蛋放下', 'drop egg'],
  ['把蛋放下来', 'drop egg'],
  ['用钥匙打开门', 'unlock door with key'],
  ['把门用钥匙打开', 'unlock door with key'],
  ['用钥匙锁门', 'lock door with key'],
  ['用钥匙解锁门', 'unlock door with key'],
  ['用剑砍巨魔', 'attack Troll with sword'],
  ['给巨魔一个三明治', 'give sandwich to Troll'],
  ['给巨魔三明治', 'give sandwich to Troll'],
  ['把蛋给巨魔', 'give egg to Troll'],
  ['把蛋拿给巨魔', 'give egg to Troll'],
  ['把灯关掉', 'turn off lamp'],
  ['把灯打开', 'turn on lamp'],
  ['把门锁上', 'lock door'],
  ['把门解锁', 'unlock door'],
  ['把蛋吃了', 'eat egg'],
  ['把剑挥动', 'wave sword'],
  ['把蛋打开', 'open egg'],
  ['把那个灯笼拿起来', 'take lantern'],
  ['拿起那个灯笼', 'take lantern'],
  ['拿一个三明治', 'take sandwich'],
  ['打开门', 'open door'],
  ['看看邮箱', 'examine mailbox'],
  ['走到白房子北边', 'north'],
  ['往北走', 'north'],
  ['进入窗户', 'examine window'],
  ['拿它', null],
  ['拿起', null],
  ['把蛋', null],
  ['给巨魔', null],
  ['用钥匙', null],
  ['从邮箱里', null],
  ['走到', null],
];

for (const [utterance, expected] of cases) {
  const actual = parseChinese(utterance, glossary)?.command ?? null;
  assert.equal(actual, expected, `parser: ${JSON.stringify(utterance)} -> ${actual}`);
}

const tokens = tokenizeChinese('把那个灯笼拿起来', glossary);
assert.deepEqual(
  tokens.map((token) => token.kind),
  ['function', 'demonstrative', 'noun', 'verb'],
  '词法层应识别把、那个、灯笼、拿起来'
);

const integratedCases: Array<[string, string]> = [
  ['把蛋从邮箱里拿出来', 'take egg'],
  ['把钥匙放进邮箱', 'put key in mailbox'],
  ['用钥匙打开门', 'unlock door with key'],
  ['用剑砍巨魔', 'attack Troll with sword'],
  ['给巨魔一个三明治', 'give sandwich to Troll'],
  ['把蛋给巨魔', 'give egg to Troll'],
  ['把灯关掉', 'turn off lamp'],
  ['走到白房子北边', 'north'],
];
for (const [utterance, expected] of integratedCases) {
  const actual = ruleBasedMap(utterance, glossary, vocabulary).command;
  assert.equal(actual, expected, `integrated: ${JSON.stringify(utterance)} -> ${actual}`);
}

const fallback = ruleBasedMap('拿它', glossary, vocabulary, {
  room: '树上',
  score: 0,
  turns: 0,
  recent: [{ zh: '看蛋', en: 'examine egg' }],
  observation: 'You see a large egg here.',
});
assert.equal(fallback.command, 'take egg', '代词仍应回退到上下文规则');

console.log(`PARSER OK (${cases.length} cases)`);
