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
  ['去北边', 'north'],
  ['走到北边', 'north'],
  ['朝东北方向走', 'northeast'],
  ['往南边儿走', 'south'],
  ['向南', 'south'],
  ['东', 'east'],
  ['西', 'west'],
  ['上楼', 'up'],
  ['下楼', 'down'],
  ['出门', 'out'],
  ['进屋', 'in'],
  ['爬', 'climb'],
  ['爬上去', 'climb'],
  ['看', 'look'],
  ['看周围', 'look'],
  ['环顾四周', 'look'],
  ['进入窗户', 'enter window'],
  ['钻进那个小窗户', 'enter window'],
  ['钻窗', 'enter window'],
  ['钻窗户', 'enter window'],
  ['拿袋子', 'take brown sack'],
  ['拿胡椒', 'take brown sack'],
  ['看看邮箱', 'examine mailbox'],
  ['打开邮箱', 'open mailbox'],
  ['读传单', 'read leaflet'],
  ['拿灯', 'take lamp'],
  ['捡起灯笼', 'take lantern'],
  ['拿起来灯笼', 'take lantern'],
  ['拿起', 'take'],
  ['拿走', 'take'],
  ['拿', 'take'],
  ['拿它', 'take'],
  ['拿走它', 'take'],
  ['把它拿走', 'take'],
  ['放下灯笼', 'drop lantern'],
  ['把蛋砸了', 'throw egg'],
  ['砸蛋', 'throw egg'],
  ['用剑砸蛋', 'break egg with sword'],
  ['把门打开', 'open door'],
  ['把门关上', 'close door'],
  ['把灯点着', 'turn on lamp'],
  ['把灯吹灭', 'turn off lamp'],
  ['把火炬点着', 'light torch'],
  ['把火炬熄灭', 'extinguish torch'],
  ['挥动权杖', 'wave sceptre'],
  ['把权杖挥一下', 'wave sceptre'],
  ['给巨魔宝石', 'give jewel to Troll'],
  ['点灯', 'turn on lamp'],
  ['这里太黑了', 'turn on lamp'],
  ['看看这里有什么', 'look'],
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

const followUp = ruleBasedMap('蛋', glossary, vocabulary, {
  room: '树上',
  score: 0,
  turns: 0,
  recent: [{ zh: '拿起', en: 'take' }],
});
assert.equal(followUp.command, 'take egg', '拿起的后续对象应补成 take egg');

const treeObservation =
  "Up a Tree\nBeside you on the branch is a small bird's nest.\n" +
  'In the bird\'s nest is a large egg encrusted with precious jewels.';
const treeContext = {
  room: 'Up a Tree',
  score: 0,
  turns: 0,
  recent: [],
  observation: treeObservation,
};
assert.equal(
  ruleBasedMap('拿起', glossary, vocabulary, treeContext).command,
  'take egg',
  '拿起应结合当前场景解析为 take egg'
);
assert.equal(
  ruleBasedMap('拿它', glossary, vocabulary, {
    ...treeContext,
    recent: [{ zh: '看蛋', en: 'examine egg' }],
  }).command,
  'take egg',
  '拿它应优先使用最近提到的蛋'
);
assert.equal(
  ruleBasedMap('看它', glossary, vocabulary, {
    ...treeContext,
    recent: [{ zh: '拿蛋', en: 'take egg' }],
  }).command,
  'examine egg',
  '看它应解析成 examine egg'
);
assert.equal(
  ruleBasedMap('放下它', glossary, vocabulary, {
    ...treeContext,
    recent: [{ zh: '拿蛋', en: 'take egg' }],
  }).command,
  'drop egg',
  '放下它应解析成 drop egg'
);
assert.equal(
  ruleBasedMap('拿起', glossary, vocabulary, {
    ...treeContext,
    recent: [{ zh: '放下它', en: 'drop egg' }],
    observation: 'Through a cracked crystal window you see the egg. The window is small.',
  }).command,
  'take egg',
  '拿起应优先使用上一条命令里的蛋'
);
const ambiguous = ruleBasedMap('拿起', glossary, vocabulary, {
  room: '白房子西侧',
  score: 0,
  turns: 0,
  recent: [],
  observation: 'There is a small mailbox here. A door is west.',
});
assert.equal(ambiguous.command, null, '多物品时不应擅自选一个');
assert.ok(ambiguous.pending?.candidates.includes('small mailbox'), '应保留邮箱候选');
assert.ok(ambiguous.pending?.candidates.includes('door'), '应保留门候选');
assert.ok(ambiguous.clarify?.includes('小邮箱'), '追问里应显示中文物品名');
assert.equal(
  ruleBasedMap('邮箱', glossary, vocabulary, {
    room: '白房子西侧',
    score: 0,
    turns: 0,
    recent: [],
    observation: 'There is a small mailbox here. A door is west.',
    pending: ambiguous.pending,
  }).command,
  'take mailbox',
  '回答物品名后应补全 take mailbox'
);

assert.equal(
  ruleBasedMap('打开它', glossary, vocabulary, {
    room: '白房子西侧',
    score: 0,
    turns: 0,
    recent: [],
    observation: 'You are standing in an open field west of a white house. There is a small mailbox here.',
  }).command,
  'open small mailbox',
  '打开它应结合场景解析成 open small mailbox'
);

const negation = ruleBasedMap('不要拿灯', glossary, vocabulary);
assert.equal(negation.command, null, '否定句不应被解析成拿灯');
assert.ok(negation.clarify?.includes('避免'), '否定句应请求确认');

for (const direction of ['北', '南', '东', '西']) {
  assert.ok(COMMAND_NAMES.includes(direction), `missing completion: ${direction}`);
}
assert.ok(
  COMMAND_NAMES.every((name) => !name.includes(' / ')),
  'completion names must not contain composite direction labels'
);

console.log(`COMMAND MAPPING OK (${cases.length} cases)`);
