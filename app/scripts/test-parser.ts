import assert from 'node:assert/strict';
import path from 'node:path';
import { loadGlossary, loadVocabulary, ruleBasedMap } from '../electron/llm';
import { diagnoseChinese, parseChinese, tokenizeChinese } from '../electron/nlu/zh-parser';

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
  ['把蛋放回去', 'drop egg'],
  ['把蛋放回鸟巢', 'put egg in nest'],
  ['把蛋放着', 'drop egg'],
  ['把蛋放这儿', 'drop egg'],
  ['把蛋放回这儿', 'drop egg'],
  ['把蛋放回地上', 'drop egg'],
  ['把蛋放在地上', 'drop egg'],
  ['把蛋放到地上', 'drop egg'],
  ['把蛋放回原处', 'drop egg'],
  ['把蛋砸了', 'throw egg'],
  ['砸蛋', 'throw egg'],
  ['把蛋砸碎', 'throw egg'],
  ['砸碎蛋', 'throw egg'],
  ['打碎蛋', 'throw egg'],
  ['把蛋打碎', 'throw egg'],
  ['敲碎蛋', 'throw egg'],
  ['把蛋敲碎', 'throw egg'],
  ['把蛋摔了', 'throw egg'],
  ['把蛋摔碎', 'throw egg'],
  ['把蛋砸开', 'throw egg'],
  ['把蛋打烂', 'throw egg'],
  ['把蛋弄碎', 'throw egg'],
  ['把蛋毁掉', 'throw egg'],
  ['用剑砸蛋', 'break egg with sword'],
  ['用剑把蛋砸碎', 'break egg with sword'],
  ['把蛋用剑砸碎', 'break egg with sword'],
  ['剑砸蛋', 'break egg with sword'],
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
  ['把灯笼关掉', 'turn off lamp'],
  ['把灯笼打开', 'turn on lamp'],
  ['把巨魔用剑攻击', 'attack Troll with sword'],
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
  ['进入窗户', 'enter window'],
  ['拿它', 'take'],
  ['拿起', 'take'],
  ['把蛋', null],
  ['给巨魔', null],
  ['用钥匙', null],
  ['从邮箱里', null],
  ['走到', null],
  ['蛋放进鸟巢', 'put egg in nest'],
  ['蛋拿起来', 'take egg'],
  ['蛋放下', 'drop egg'],
  ['蛋拿给巨魔', 'give egg to Troll'],
  ['钥匙打开门', 'unlock door with key'],
  ['剑砍巨魔', 'attack Troll with sword'],
  ['门用钥匙打开', 'unlock door with key'],
  ['巨魔用剑砍', 'attack Troll with sword'],
  ['蛋扔向鸟巢', 'throw egg at nest'],
  ['蛋向鸟巢扔', 'throw egg at nest'],
  ['喝瓶子里的水', 'drink water'],
  ['把瓶子里的水喝了', 'drink water'],
  ['拿瓶子里的水', 'take water'],
  ['看瓶子里的水', 'examine water'],
  ['水喝了', 'drink water'],
  ['门打开', 'open door'],
  ['倒水', 'pour water'],
  ['把水倒进瓶子', 'pour water in bottle'],
];

for (const [utterance, expected] of cases) {
  const actual = parseChinese(utterance, glossary)?.command ?? null;
  assert.equal(actual, expected, `parser: ${JSON.stringify(utterance)} -> ${actual}`);
}

assert.equal(parseChinese('穿上衣服', glossary)?.command ?? null, null, 'parser: 未知衣物不应回退成蛋');
assert.equal(parseChinese('脱下衣服', glossary)?.command ?? null, null, 'parser: 未知衣物不应回退成蛋');
const multiObject = parseChinese('拿蛋和传单', glossary);
assert.equal(multiObject?.command, null, 'parser: 多个物品先追问');
assert.ok(multiObject?.pending?.candidates.includes('egg'), 'parser: 多个物品保留蛋候选');
assert.ok(multiObject?.pending?.candidates.includes('leaflet'), 'parser: 多个物品保留传单候选');
assert.equal(
  parseChinese('蛋', glossary, {
    room: 'Up a Tree',
    score: 0,
    turns: 0,
    recent: [],
    observation: 'In the bird\'s nest is a large egg.',
    pending: multiObject?.pending,
  })?.command,
  'take egg',
  'parser: 回答多个物品中的蛋后补全 take egg'
);
for (const utterance of ['把蛋和传单拿走', '把蛋和传单放进邮箱', '把蛋和传单给巨魔']) {
  const parsed = parseChinese(utterance, glossary);
  assert.equal(parsed?.command, null, `parser: ${utterance} 不应擅自选择`);
  assert.ok(parsed?.pending?.candidates.includes('egg'), `parser: ${utterance} 保留蛋候选`);
  assert.ok(parsed?.pending?.candidates.includes('leaflet'), `parser: ${utterance} 保留传单候选`);
}
const giveMulti = parseChinese('给巨魔蛋和传单', glossary);
assert.equal(giveMulti?.command, null, 'parser: 给多个物品先追问');
assert.deepEqual(giveMulti?.pending?.candidates, ['egg', 'leaflet'], 'parser: 给多个物品候选不含接收者');

const metaCases: Array<[string, string]> = [
  ['物品栏', 'inventory'],
  ['背包', 'inventory'],
  ['清单', 'inventory'],
  ['我的物品栏', 'inventory'],
  ['物品栏里有什么', 'inventory'],
  ['得分', 'score'],
  ['分数', 'score'],
  ['成绩', 'score'],
  ['我的分数', 'score'],
  ['存档', 'save'],
  ['保存游戏', 'save'],
  ['保存进度', 'save'],
  ['我的存档', 'save'],
  ['读档', 'restore'],
  ['恢复游戏', 'restore'],
  ['载入存档', 'restore'],
  ['加载存档', 'restore'],
  ['重复', 'again'],
  ['再来一次', 'again'],
  ['再来一遍', 'again'],
  ['再来', 'again'],
  ['等待', 'wait'],
  ['等', 'wait'],
  ['等等', 'wait'],
  ['稍等', 'wait'],
  ['稍候', 'wait'],
  ['再等一会', 'wait'],
  ['继续', 'again'],
  ['等一会', 'wait'],
  ['等一下', 'wait'],
  ['退出', 'quit'],
  ['离开游戏', 'quit'],
  ['结束游戏', 'quit'],
  ['点灯', 'turn on lamp'],
  ['开灯', 'turn on lamp'],
  ['灭灯', 'turn off lamp'],
  ['关灯', 'turn off lamp'],
  ['是', 'yes'],
  ['是的', 'yes'],
  ['对', 'yes'],
  ['好', 'yes'],
  ['不', 'no'],
  ['否', 'no'],
  ['不要', 'no'],
  ['看', 'look'],
  ['看看', 'look'],
  ['查看', 'look'],
  ['观察', 'look'],
  ['环顾', 'look'],
  ['看周围', 'look'],
  ['环顾四周', 'look'],
  ['环视四周', 'look'],
  ['这里有什么', 'look'],
  ['有什么东西', 'look'],
  ['我有什么', 'inventory'],
  ['身上有什么', 'inventory'],
  ['四周', 'look'],
  ['附近', 'look'],
  ['看看这里有什么', 'look'],
  ['跳', 'jump'],
  ['跳起', 'jump'],
  ['听', 'listen'],
  ['听听', 'listen'],
  ['听鸟叫', 'listen to bird'],
  ['游泳', 'swim'],
  ['游', 'swim'],
  ['祈祷', 'pray'],
  ['祷告', 'pray'],
  ['上楼', 'up'],
  ['上楼去', 'up'],
  ['到楼上去', 'up'],
  ['到楼下去', 'down'],
  ['上去', 'up'],
  ['往上走', 'up'],
  ['下楼', 'down'],
  ['下楼去', 'down'],
  ['下去', 'down'],
  ['往下走', 'down'],
  ['出门', 'out'],
  ['出去', 'out'],
  ['从门出去', 'out'],
  ['到外面', 'out'],
  ['走到外面', 'out'],
  ['进屋', 'in'],
  ['从窗户进去', 'in'],
  ['进来', 'in'],
  ['进去', 'in'],
  ['到里面', 'in'],
  ['走到里面', 'in'],
  ['爬', 'climb'],
  ['爬树', 'climb tree'],
  ['看鸟巢', 'examine nest'],
  ['看树枝', 'examine branch'],
  ['攀爬', 'climb'],
  ['爬上', 'climb'],
  ['爬上去', 'climb'],
  ['攀上', 'climb'],
  ['攀上去', 'climb'],
  ['爬到上面', 'climb'],
  ['挥动权杖', 'wave sceptre'],
  ['把权杖挥一下', 'wave sceptre'],
];

for (const [utterance, expected] of metaCases) {
  const actual = parseChinese(utterance, glossary)?.command ?? null;
  assert.equal(actual, expected, `meta: ${JSON.stringify(utterance)} -> ${actual}`);
  const integrated = ruleBasedMap(utterance, glossary, vocabulary).command;
  assert.equal(integrated, expected, `meta integrated: ${JSON.stringify(utterance)} -> ${integrated}`);
}

const legacyCases: Array<[string, string]> = [
  ['用剑去砍巨魔', 'attack Troll with sword'],
  ['把蛋塞入邮箱', 'put egg in mailbox'],
  ['把蛋放入邮箱', 'put egg in mailbox'],
  ['把蛋丢进邮箱', 'put egg in mailbox'],
  ['把蛋丢到邮箱', 'put egg in mailbox'],
  ['把蛋扔入邮箱', 'put egg in mailbox'],
  ['把蛋投到邮箱', 'put egg in mailbox'],
  ['把火炬点开', 'light torch'],
  ['进白房子', 'enter White House'],
  ['进窗户', 'enter window'],
  ['把蛋放掉', 'drop egg'],
  ['把蛋丢下', 'drop egg'],
  ['把蛋扔下', 'drop egg'],
  ['把蛋拿走', 'take egg'],
  ['把蛋捡起来', 'take egg'],
  ['把蛋捡走', 'take egg'],
  ['把蛋取走', 'take egg'],
  ['把蛋拾取', 'take egg'],
  ['把门开锁', 'unlock door'],
  ['把门锁住', 'lock door'],
  ['把门开开', 'open door'],
  ['把门关闭', 'close door'],
  ['把火炬熄灭', 'extinguish torch'],
  ['把火炬吹灭', 'extinguish torch'],
  ['把权杖摇晃', 'wave sceptre'],
  ['给巨魔一块宝石', 'give jewel to Troll'],
  ['点亮火炬', 'light torch'],
  ['点燃火炬', 'light torch'],
  ['锁上门', 'lock door'],
  ['解锁门', 'unlock door'],
  ['开门', 'open door'],
  ['关门', 'close door'],
  ['查看邮箱', 'examine mailbox'],
  ['检查邮箱', 'examine mailbox'],
  ['观察邮箱', 'examine mailbox'],
  ['拿起灯笼', 'take lantern'],
  ['放下灯笼', 'drop lantern'],
  ['阅读传单', 'read leaflet'],
  ['攻击巨魔', 'attack Troll'],
  ['钻窗', 'enter window'],
  ['推门', 'push door'],
  ['拉门', 'pull door'],
  ['吃三明治', 'eat sandwich'],
  ['触摸门', 'touch door'],
  ['摸门', 'touch door'],
  ['数宝石', 'count jewel'],
  ['扔宝石', 'throw jewel'],
  ['投掷宝石', 'throw jewel'],
  ['把宝石扔进邮箱', 'put jewel in mailbox'],
];

for (const [utterance, expected] of legacyCases) {
  const actual = parseChinese(utterance, glossary)?.command ?? null;
  assert.equal(actual, expected, `legacy: ${JSON.stringify(utterance)} -> ${actual}`);
  const integrated = ruleBasedMap(utterance, glossary, vocabulary).command;
  assert.equal(integrated, expected, `legacy integrated: ${JSON.stringify(utterance)} -> ${integrated}`);
}

const directionCases: Array<[string, string]> = [
  ['请往北走', 'north'],
  ['帮我走到北边', 'north'],
  ['我要去北边', 'north'],
  ['我想往南走', 'south'],
  ['向北', 'north'],
  ['南边', 'south'],
  ['朝东北方向走', 'northeast'],
  ['往南边儿走', 'south'],
  ['走到北边', 'north'],
  ['去北边', 'north'],
  ['东', 'east'],
  ['西', 'west'],
  ['爬上去', 'climb'],
  ['爬', 'climb'],
];

for (const [utterance, expected] of directionCases) {
  const actual = parseChinese(utterance, glossary)?.command ?? null;
  assert.equal(actual, expected, `direction: ${JSON.stringify(utterance)} -> ${actual}`);
  const integrated = ruleBasedMap(utterance, glossary, vocabulary).command;
  assert.equal(integrated, expected, `direction integrated: ${JSON.stringify(utterance)} -> ${integrated}`);
}

const serialCases: Array<[string, string]> = [
  ['把蛋拿起来放进邮箱', 'put egg in mailbox'],
  ['把蛋从邮箱里拿出来放进小邮箱', 'put egg in small mailbox'],
  ['把蛋拿起来吃掉', 'eat egg'],
  ['把蛋拿起来放下', 'drop egg'],
  ['把蛋拿起来给巨魔', 'give egg to Troll'],
  ['把钥匙拿出来给巨魔', 'give key to Troll'],
  ['拿蛋放进邮箱', 'put egg in mailbox'],
  ['拿蛋吃', 'eat egg'],
  ['拿蛋给巨魔', 'give egg to Troll'],
  ['拿钥匙给巨魔', 'give key to Troll'],
  ['用钥匙把门打开', 'unlock door with key'],
  ['用剑把巨魔砍', 'attack Troll with sword'],
  ['用钥匙把门锁上', 'lock door with key'],
  ['从邮箱里把蛋拿出来', 'take egg'],
  ['从邮箱里把蛋拿给巨魔', 'give egg to Troll'],
  ['从邮箱里拿蛋给巨魔', 'give egg to Troll'],
  ['攻击巨魔用剑', 'attack Troll with sword'],
  ['打开门用钥匙', 'unlock door with key'],
  ['锁门用钥匙', 'lock door with key'],
  ['把门打开用钥匙', 'unlock door with key'],
  ['把巨魔攻击用剑', 'attack Troll with sword'],
  ['把门锁上用钥匙', 'lock door with key'],
];

for (const [utterance, expected] of serialCases) {
  const actual = parseChinese(utterance, glossary)?.command ?? null;
  assert.equal(actual, expected, `serial: ${JSON.stringify(utterance)} -> ${actual}`);
  const integrated = ruleBasedMap(utterance, glossary, vocabulary).command;
  assert.equal(integrated, expected, `serial integrated: ${JSON.stringify(utterance)} -> ${integrated}`);
}

const tokens = tokenizeChinese('把那个灯笼拿起来', glossary);
assert.deepEqual(
  tokens.map((token) => token.kind),
  ['function', 'demonstrative', 'noun', 'verb'],
  '词法层应识别把、那个、灯笼、拿起来'
);

const treeContext = {
  room: 'Up a Tree',
  score: 0,
  turns: 0,
  recent: [],
  observation: 'In the bird\'s nest is a large egg encrusted with precious jewels.',
};
assert.equal(
  parseChinese('拿起', glossary, treeContext)?.command,
  'take egg',
  '上下文：拿起 -> take egg'
);
assert.equal(
  parseChinese('把蛋放回去', glossary, treeContext)?.command,
  'put egg in nest',
  '上下文：树上放回去 -> put egg in nest'
);
assert.equal(
  parseChinese('把蛋放回去', glossary, {
    ...treeContext,
    observation: 'One particularly large tree with some low branches stands here.',
  })?.command,
  'drop egg',
  '上下文：没有容器时放回去仍回退为 drop egg'
);
for (const [utterance, expected] of [
  ['把蛋放着', 'drop egg'],
  ['把蛋放下', 'drop egg'],
  ['把蛋放在这儿', 'drop egg'],
  ['把蛋放回这儿', 'drop egg'],
  ['把蛋放回地上', 'drop egg'],
  ['把蛋放回原处', 'put egg in nest'],
] as const) {
  assert.equal(
    parseChinese(utterance, glossary, treeContext)?.command,
    expected,
    `上下文：${utterance} -> ${expected}`
  );
}
assert.equal(
  parseChinese('砸它', glossary, {
    ...treeContext,
    inventory: ['egg'],
    recent: [{ zh: '拿蛋', en: 'take egg' }],
  })?.command,
  'throw egg',
  '上下文：砸它 -> throw egg'
);
assert.equal(
  parseChinese('砸蛋', glossary, {
    ...treeContext,
    inventory: ['egg'],
  })?.command,
  'throw egg',
  '上下文：砸蛋 -> throw egg'
);
assert.equal(
  parseChinese('拿它', glossary, {
    ...treeContext,
    recent: [{ zh: '看蛋', en: 'examine egg' }],
  })?.command,
  'take egg',
  '上下文：拿它 -> take egg'
);
assert.equal(
  parseChinese('看它', glossary, {
    ...treeContext,
    recent: [{ zh: '拿蛋', en: 'take egg' }],
  })?.command,
  'examine egg',
  '上下文：看它 -> examine egg'
);
assert.equal(
  parseChinese('听它', glossary, {
    ...treeContext,
    recent: [{ zh: '拿蛋', en: 'take egg' }],
  })?.command,
  'listen to egg',
  '上下文：听它 -> listen to egg'
);
assert.equal(
  parseChinese('看它', glossary, {
    ...treeContext,
    visible: ['tree'],
    scenery: [],
    inventory: [],
    recent: [{ zh: '看瓶子里的水', en: 'examine water' }],
  })?.command,
  'examine tree',
  '上下文：最近命令里的旧物品不在当前场景时不采用'
);
assert.equal(parseChinese('听', glossary)?.command, 'listen', 'parser: 单独听仍为 listen');
assert.equal(
  parseChinese('放下它', glossary, {
    ...treeContext,
    recent: [{ zh: '拿蛋', en: 'take egg' }],
  })?.command,
  'drop egg',
  '上下文：放下它 -> drop egg'
);
assert.equal(
  parseChinese('把它拿走', glossary, {
    ...treeContext,
    recent: [{ zh: '拿蛋', en: 'take egg' }],
  })?.command,
  'take egg',
  '上下文：把它拿走 -> take egg'
);
assert.equal(
  parseChinese('把那个拿起来', glossary, {
    ...treeContext,
    recent: [{ zh: '拿蛋', en: 'take egg' }],
  })?.command,
  'take egg',
  '上下文：把那个拿起来 -> take egg'
);
assert.equal(
  parseChinese('打开它', glossary, {
    room: '白房子西侧',
    score: 0,
    turns: 0,
    recent: [],
    observation: 'There is a small mailbox here.',
  })?.command,
  'open small mailbox',
  '上下文：打开它 -> open small mailbox'
);
const ambiguousContext = {
  room: '白房子西侧',
  score: 0,
  turns: 0,
  recent: [],
  observation: 'There is a small mailbox here. A door is west.',
};
const ambiguousParse = parseChinese('拿起', glossary, ambiguousContext);
assert.equal(ambiguousParse?.command, null, '上下文：多物品不擅自选择');
assert.ok(ambiguousParse?.pending?.candidates.includes('small mailbox'), '上下文：保留邮箱候选');
assert.ok(ambiguousParse?.clarify?.includes('小邮箱'), '上下文：追问显示中文物品名');
assert.equal(
  parseChinese('邮箱', glossary, {
    ...ambiguousContext,
    pending: ambiguousParse?.pending,
  })?.command,
  'take mailbox',
  '上下文：回答邮箱后补全 take mailbox'
);
assert.equal(
  parseChinese('蛋', glossary, {
    ...treeContext,
    recent: [{ zh: '拿起', en: 'take' }],
  })?.command,
  'take egg',
  '上下文：裸 take 后的蛋 -> take egg'
);
assert.equal(
  parseChinese('看看这里有什么', glossary)?.command,
  'look',
  '上下文：这里/什么不是指代对象'
);

const richContext = {
  room: '森林小径',
  score: 0,
  turns: 0,
  recent: [],
  visible: ['tree', 'branch'],
  inventory: ['egg'],
};
assert.equal(
  parseChinese('看树', glossary, richContext)?.command,
  'examine tree',
  '上下文：可见物品可以直接识别'
);
assert.equal(
  parseChinese('看它', glossary, { ...richContext, visible: ['tree'] })?.command,
  'examine tree',
  '上下文：查看时优先使用可见物品'
);
assert.equal(
  parseChinese('放下它', glossary, { ...richContext, recent: [{ zh: '看', en: 'look' }] })?.command,
  'drop egg',
  '上下文：放下时优先使用随身物品'
);
assert.equal(
  parseChinese('看它', glossary, {
    ...richContext,
    recent: [
      { zh: '拿蛋', en: 'take egg' },
      { zh: '看', en: 'look' },
    ],
  })?.command,
  'examine egg',
  '上下文：从更早的最近命令中寻找指代对象'
);
assert.equal(
  parseChinese('看它', glossary, {
    ...richContext,
    recent: [{ zh: '看', en: 'look' }],
    visible: [],
    scenery: ['tree'],
  })?.command,
  'examine tree',
  '上下文：只有一个场景事物时也能解析代词'
);
const visibleAmbiguous = parseChinese('看它', glossary, {
  ...richContext,
  recent: [{ zh: '看', en: 'look' }],
});
assert.equal(visibleAmbiguous?.command, null, '上下文：多个可见物品时先追问');
assert.ok(
  visibleAmbiguous?.pending?.candidates.includes('tree') &&
    visibleAmbiguous?.pending?.candidates.includes('branch'),
  '上下文：多个可见物品保留候选'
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

const armed = parseChinese('攻击巨魔', glossary, {
  room: '巨魔房间',
  score: 0,
  turns: 0,
  recent: [],
  inventory: ['sword'],
});
assert.equal(armed?.command, 'attack Troll with sword', '攻击时自动使用物品栏里的剑');

const throwCases: Array<[string, string]> = [
  ['向巨魔扔宝石', 'throw jewel at Troll'],
  ['朝巨魔扔宝石', 'throw jewel at Troll'],
  ['朝巨魔投掷宝石', 'throw jewel at Troll'],
  ['向巨魔抛宝石', 'throw jewel at Troll'],
  ['向巨魔掷宝石', 'throw jewel at Troll'],
  ['向巨魔丢宝石', 'throw jewel at Troll'],
  ['冲巨魔扔宝石', 'throw jewel at Troll'],
  ['对巨魔扔宝石', 'throw jewel at Troll'],
  ['朝巨魔扔一块宝石', 'throw jewel at Troll'],
  ['把宝石扔向巨魔', 'throw jewel at Troll'],
  ['把宝石朝巨魔扔', 'throw jewel at Troll'],
  ['把宝石向巨魔扔', 'throw jewel at Troll'],
  ['把宝石丢向巨魔', 'throw jewel at Troll'],
  ['把宝石抛向巨魔', 'throw jewel at Troll'],
  ['把宝石掷向巨魔', 'throw jewel at Troll'],
  ['把宝石往巨魔身上扔', 'throw jewel at Troll'],
  ['把宝石对巨魔扔', 'throw jewel at Troll'],
  ['扔宝石向巨魔', 'throw jewel at Troll'],
  ['投掷宝石朝巨魔', 'throw jewel at Troll'],
  ['丢宝石向巨魔', 'throw jewel at Troll'],
  ['抛宝石向巨魔', 'throw jewel at Troll'],
  ['拿宝石扔向巨魔', 'throw jewel at Troll'],
  ['把宝石拿起来扔向巨魔', 'throw jewel at Troll'],
];

for (const [utterance, expected] of throwCases) {
  const actual = parseChinese(utterance, glossary)?.command ?? null;
  assert.equal(actual, expected, `throw: ${JSON.stringify(utterance)} -> ${actual}`);
  const integrated = ruleBasedMap(utterance, glossary, vocabulary).command;
  assert.equal(integrated, expected, `throw integrated: ${JSON.stringify(utterance)} -> ${integrated}`);
}

assert.equal(parseChinese('向巨魔扔', glossary), null, 'throw without theme should not resolve');
assert.equal(parseChinese('朝北走', glossary)?.command, 'north', '朝 direction must still work');

const diagnostics = diagnoseChinese('把蛋拿起来放进邮箱', glossary);
assert.equal(diagnostics.result?.command, 'put egg in mailbox');
assert.ok(diagnostics.tokens.some((token) => token.kind === 'verb' && token.action === 'take'));
assert.ok(diagnostics.tokens.some((token) => token.kind === 'noun' && token.entry?.en === 'egg'));

console.log(`PARSER OK (${cases.length + metaCases.length + legacyCases.length + directionCases.length + serialCases.length + throwCases.length + 3} cases)`);
