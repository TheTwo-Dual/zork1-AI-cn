import type { CommandContext, CommandResult, GlossaryEntry } from '../llm';

type TokenKind =
  | 'verb'
  | 'noun'
  | 'direction'
  | 'function'
  | 'measure'
  | 'pronoun'
  | 'demonstrative'
  | 'particle'
  | 'politeness'
  | 'meta'
  | 'unknown';

export interface ChineseToken {
  text: string;
  kind: TokenKind;
  action?: string;
  entry?: GlossaryEntry;
}

interface LexiconEntry {
  zh: string;
  kind: TokenKind;
  action?: string;
}

const LEXICON: LexiconEntry[] = [
  { zh: '请帮我', kind: 'politeness' },
  { zh: '帮我', kind: 'politeness' },
  { zh: '我想', kind: 'politeness' },
  { zh: '我要', kind: 'politeness' },
  { zh: '能不能', kind: 'politeness' },
  { zh: '可以', kind: 'politeness' },
  { zh: '麻烦', kind: 'politeness' },
  { zh: '请', kind: 'politeness' },
  { zh: '物品栏', kind: 'meta', action: 'inventory' },
  { zh: '背包', kind: 'meta', action: 'inventory' },
  { zh: '清单', kind: 'meta', action: 'inventory' },
  { zh: '得分', kind: 'meta', action: 'score' },
  { zh: '分数', kind: 'meta', action: 'score' },
  { zh: '成绩', kind: 'meta', action: 'score' },
  { zh: '保存游戏', kind: 'meta', action: 'save' },
  { zh: '保存进度', kind: 'meta', action: 'save' },
  { zh: '存档', kind: 'meta', action: 'save' },
  { zh: '恢复游戏', kind: 'meta', action: 'restore' },
  { zh: '载入存档', kind: 'meta', action: 'restore' },
  { zh: '加载存档', kind: 'meta', action: 'restore' },
  { zh: '读档', kind: 'meta', action: 'restore' },
  { zh: '再来一次', kind: 'meta', action: 'again' },
  { zh: '再来一遍', kind: 'meta', action: 'again' },
  { zh: '再来', kind: 'meta', action: 'again' },
  { zh: '重复', kind: 'meta', action: 'again' },
  { zh: '等一会', kind: 'meta', action: 'wait' },
  { zh: '等一下', kind: 'meta', action: 'wait' },
  { zh: '等待', kind: 'meta', action: 'wait' },
  { zh: '稍等', kind: 'meta', action: 'wait' },
  { zh: '稍候', kind: 'meta', action: 'wait' },
  { zh: '等等', kind: 'meta', action: 'wait' },
  { zh: '等', kind: 'meta', action: 'wait' },
  { zh: '继续', kind: 'meta', action: 'again' },
  { zh: '离开游戏', kind: 'meta', action: 'quit' },
  { zh: '结束游戏', kind: 'meta', action: 'quit' },
  { zh: '退出', kind: 'meta', action: 'quit' },
  { zh: '是', kind: 'meta', action: 'yes' },
  { zh: '是的', kind: 'meta', action: 'yes' },
  { zh: '对', kind: 'meta', action: 'yes' },
  { zh: '好', kind: 'meta', action: 'yes' },
  { zh: '不', kind: 'meta', action: 'no' },
  { zh: '否', kind: 'meta', action: 'no' },
  { zh: '不要', kind: 'meta', action: 'no' },
  { zh: '周围', kind: 'meta', action: 'look' },
  { zh: '四周', kind: 'meta', action: 'look' },
  { zh: '附近', kind: 'meta', action: 'look' },
  { zh: '四下', kind: 'meta', action: 'look' },
  { zh: '上楼', kind: 'meta', action: 'up' },
  { zh: '下楼', kind: 'meta', action: 'down' },
  { zh: '上去', kind: 'meta', action: 'up' },
  { zh: '下去', kind: 'meta', action: 'down' },
  { zh: '出门', kind: 'meta', action: 'out' },
  { zh: '到外面', kind: 'meta', action: 'out' },
  { zh: '走到外面', kind: 'meta', action: 'out' },
  { zh: '出来', kind: 'meta', action: 'out' },
  { zh: '进屋', kind: 'meta', action: 'in' },
  { zh: '进来', kind: 'meta', action: 'in' },
  { zh: '进去', kind: 'meta', action: 'in' },
  { zh: '到里面', kind: 'meta', action: 'in' },
  { zh: '走到里面', kind: 'meta', action: 'in' },
  { zh: '环顾', kind: 'verb', action: 'examine' },
  { zh: '环视', kind: 'verb', action: 'examine' },
  { zh: '跳起', kind: 'verb', action: 'jump' },
  { zh: '跳', kind: 'verb', action: 'jump' },
  { zh: '听听', kind: 'verb', action: 'listen' },
  { zh: '听', kind: 'verb', action: 'listen' },
  { zh: '游泳', kind: 'verb', action: 'swim' },
  { zh: '游', kind: 'verb', action: 'swim' },
  { zh: '祈祷', kind: 'verb', action: 'pray' },
  { zh: '祷告', kind: 'verb', action: 'pray' },
  { zh: '拿起来', kind: 'verb', action: 'take' },
  { zh: '拿出来', kind: 'verb', action: 'take' },
  { zh: '拿出去', kind: 'verb', action: 'take' },
  { zh: '拿走', kind: 'verb', action: 'take' },
  { zh: '捡起来', kind: 'verb', action: 'take' },
  { zh: '捡走', kind: 'verb', action: 'take' },
  { zh: '拾起来', kind: 'verb', action: 'take' },
  { zh: '取出来', kind: 'verb', action: 'take' },
  { zh: '取走', kind: 'verb', action: 'take' },
  { zh: '放下来', kind: 'verb', action: 'drop' },
  { zh: '扔下来', kind: 'verb', action: 'drop' },
  { zh: '丢下来', kind: 'verb', action: 'drop' },
  { zh: '放下', kind: 'verb', action: 'drop' },
  { zh: '扔下', kind: 'verb', action: 'drop' },
  { zh: '丢下', kind: 'verb', action: 'drop' },
  { zh: '撂下', kind: 'verb', action: 'drop' },
  { zh: '扔掉', kind: 'verb', action: 'drop' },
  { zh: '倒进', kind: 'verb', action: 'pour' },
  { zh: '倒入', kind: 'verb', action: 'pour' },
  { zh: '倒到', kind: 'verb', action: 'pour' },
  { zh: '倒', kind: 'verb', action: 'pour' },
  { zh: '放置', kind: 'verb', action: 'place' },
  { zh: '放进', kind: 'verb', action: 'place' },
  { zh: '放入', kind: 'verb', action: 'place' },
  { zh: '放到', kind: 'verb', action: 'place' },
  { zh: '放在', kind: 'verb', action: 'place' },
  { zh: '塞进', kind: 'verb', action: 'place' },
  { zh: '塞入', kind: 'verb', action: 'place' },
  { zh: '塞到', kind: 'verb', action: 'place' },
  { zh: '扔进', kind: 'verb', action: 'place' },
  { zh: '扔入', kind: 'verb', action: 'place' },
  { zh: '扔到', kind: 'verb', action: 'place' },
  { zh: '丢进', kind: 'verb', action: 'place' },
  { zh: '丢入', kind: 'verb', action: 'place' },
  { zh: '丢到', kind: 'verb', action: 'place' },
  { zh: '投入', kind: 'verb', action: 'place' },
  { zh: '投进', kind: 'verb', action: 'place' },
  { zh: '投到', kind: 'verb', action: 'place' },
  { zh: '打开', kind: 'verb', action: 'open' },
  { zh: '开启', kind: 'verb', action: 'open' },
  { zh: '开开', kind: 'verb', action: 'open' },
  { zh: '关闭', kind: 'verb', action: 'close' },
  { zh: '关上', kind: 'verb', action: 'close' },
  { zh: '关掉', kind: 'verb', action: 'close' },
  { zh: '看看', kind: 'verb', action: 'examine' },
  { zh: '看一下', kind: 'verb', action: 'examine' },
  { zh: '看一看', kind: 'verb', action: 'examine' },
  { zh: '瞧瞧', kind: 'verb', action: 'examine' },
  { zh: '查看', kind: 'verb', action: 'examine' },
  { zh: '检查', kind: 'verb', action: 'examine' },
  { zh: '观察', kind: 'verb', action: 'examine' },
  { zh: '阅读', kind: 'verb', action: 'read' },
  { zh: '挥动', kind: 'verb', action: 'wave' },
  { zh: '挥舞', kind: 'verb', action: 'wave' },
  { zh: '摇动', kind: 'verb', action: 'wave' },
  { zh: '摇晃', kind: 'verb', action: 'wave' },
  { zh: '点亮', kind: 'verb', action: 'light' },
  { zh: '点着', kind: 'verb', action: 'light' },
  { zh: '点燃', kind: 'verb', action: 'light' },
  { zh: '点开', kind: 'verb', action: 'light' },
  { zh: '熄灭', kind: 'verb', action: 'extinguish' },
  { zh: '吹灭', kind: 'verb', action: 'extinguish' },
  { zh: '吃掉', kind: 'verb', action: 'eat' },
  { zh: '喝掉', kind: 'verb', action: 'drink' },
  { zh: '穿上', kind: 'verb', action: 'wear' },
  { zh: '戴上', kind: 'verb', action: 'wear' },
  { zh: '脱下', kind: 'verb', action: 'take-off' },
  { zh: '摘下', kind: 'verb', action: 'take-off' },
  { zh: '攻击', kind: 'verb', action: 'attack' },
  { zh: '触摸', kind: 'verb', action: 'touch' },
  { zh: '爬上', kind: 'verb', action: 'climb' },
  { zh: '攀上', kind: 'verb', action: 'climb' },
  { zh: '攀爬', kind: 'verb', action: 'climb' },
  { zh: '走进', kind: 'verb', action: 'enter' },
  { zh: '进入', kind: 'verb', action: 'enter' },
  { zh: '钻入', kind: 'verb', action: 'enter' },
  { zh: '钻进', kind: 'verb', action: 'enter' },
  { zh: '锁上', kind: 'verb', action: 'lock' },
  { zh: '锁住', kind: 'verb', action: 'lock' },
  { zh: '解锁', kind: 'verb', action: 'unlock' },
  { zh: '开锁', kind: 'verb', action: 'unlock' },
  { zh: '点灯', kind: 'verb', action: 'turn-on' },
  { zh: '开灯', kind: 'verb', action: 'turn-on' },
  { zh: '灭灯', kind: 'verb', action: 'turn-off' },
  { zh: '关灯', kind: 'verb', action: 'turn-off' },
  { zh: '拿', kind: 'verb', action: 'take' },
  { zh: '取', kind: 'verb', action: 'take' },
  { zh: '捡', kind: 'verb', action: 'take' },
  { zh: '拾取', kind: 'verb', action: 'take' },
  { zh: '放', kind: 'verb', action: 'place' },
  { zh: '扔', kind: 'verb', action: 'throw' },
  { zh: '投掷', kind: 'verb', action: 'throw' },
  { zh: '抛', kind: 'verb', action: 'throw' },
  { zh: '掷', kind: 'verb', action: 'throw' },
  { zh: '丢', kind: 'verb', action: 'drop' },
  { zh: '开', kind: 'verb', action: 'open' },
  { zh: '关', kind: 'verb', action: 'close' },
  { zh: '看', kind: 'verb', action: 'examine' },
  { zh: '读', kind: 'verb', action: 'read' },
  { zh: '挥', kind: 'verb', action: 'wave' },
  { zh: '吃', kind: 'verb', action: 'eat' },
  { zh: '喝', kind: 'verb', action: 'drink' },
  { zh: '穿', kind: 'verb', action: 'wear' },
  { zh: '戴', kind: 'verb', action: 'wear' },
  { zh: '脱', kind: 'verb', action: 'take-off' },
  { zh: '砍', kind: 'verb', action: 'attack' },
  { zh: '杀', kind: 'verb', action: 'attack' },
  { zh: '打', kind: 'verb', action: 'attack' },
  { zh: '砸碎', kind: 'verb', action: 'destroy' },
  { zh: '砸烂', kind: 'verb', action: 'destroy' },
  { zh: '砸坏', kind: 'verb', action: 'destroy' },
  { zh: '砸破', kind: 'verb', action: 'destroy' },
  { zh: '砸开', kind: 'verb', action: 'destroy' },
  { zh: '砸', kind: 'verb', action: 'destroy' },
  { zh: '打碎', kind: 'verb', action: 'destroy' },
  { zh: '打烂', kind: 'verb', action: 'destroy' },
  { zh: '打坏', kind: 'verb', action: 'destroy' },
  { zh: '敲碎', kind: 'verb', action: 'destroy' },
  { zh: '敲烂', kind: 'verb', action: 'destroy' },
  { zh: '敲开', kind: 'verb', action: 'destroy' },
  { zh: '敲', kind: 'verb', action: 'destroy' },
  { zh: '摔碎', kind: 'verb', action: 'destroy' },
  { zh: '摔烂', kind: 'verb', action: 'destroy' },
  { zh: '摔', kind: 'verb', action: 'throw' },
  { zh: '弄碎', kind: 'verb', action: 'destroy' },
  { zh: '弄坏', kind: 'verb', action: 'destroy' },
  { zh: '搞碎', kind: 'verb', action: 'destroy' },
  { zh: '毁掉', kind: 'verb', action: 'destroy' },
  { zh: '摧毁', kind: 'verb', action: 'destroy' },
  { zh: '破坏', kind: 'verb', action: 'destroy' },
  { zh: '推', kind: 'verb', action: 'push' },
  { zh: '拉', kind: 'verb', action: 'pull' },
  { zh: '爬', kind: 'verb', action: 'climb' },
  { zh: '摸', kind: 'verb', action: 'touch' },
  { zh: '闻', kind: 'verb', action: 'smell' },
  { zh: '嗅', kind: 'verb', action: 'smell' },
  { zh: '数', kind: 'verb', action: 'count' },
  { zh: '锁', kind: 'verb', action: 'lock' },
  { zh: '把', kind: 'function' },
  { zh: '用', kind: 'function' },
  { zh: '从', kind: 'function' },
  { zh: '给', kind: 'function' },
  { zh: '往', kind: 'function' },
  { zh: '向', kind: 'function' },
  { zh: '朝', kind: 'function' },
  { zh: '冲', kind: 'function' },
  { zh: '到', kind: 'function' },
  { zh: '去', kind: 'function' },
  { zh: '走', kind: 'function' },
  { zh: '在', kind: 'function' },
  { zh: '里', kind: 'function' },
  { zh: '里面', kind: 'function' },
  { zh: '中', kind: 'function' },
  { zh: '内', kind: 'function' },
  { zh: '外', kind: 'function' },
  { zh: '进', kind: 'verb', action: 'enter' },
  { zh: '出', kind: 'function' },
  { zh: '再', kind: 'function' },
  { zh: '楼', kind: 'function' },
  { zh: '身上', kind: 'function' },
  { zh: '所有', kind: 'function' },
  { zh: '东西', kind: 'function' },
  { zh: '物品', kind: 'function' },
  { zh: '一个', kind: 'measure' },
  { zh: '一只', kind: 'measure' },
  { zh: '一枚', kind: 'measure' },
  { zh: '一把', kind: 'measure' },
  { zh: '一盏', kind: 'measure' },
  { zh: '一件', kind: 'measure' },
  { zh: '一张', kind: 'measure' },
  { zh: '一块', kind: 'measure' },
  { zh: '一本', kind: 'measure' },
  { zh: '一瓶', kind: 'measure' },
  { zh: '一杯', kind: 'measure' },
  { zh: '一些', kind: 'measure' },
  { zh: '这里', kind: 'function' },
  { zh: '这儿', kind: 'function' },
  { zh: '那里', kind: 'function' },
  { zh: '那儿', kind: 'function' },
  { zh: '哪里', kind: 'function' },
  { zh: '哪儿', kind: 'function' },
  { zh: '有什么', kind: 'function' },
  { zh: '什么', kind: 'function' },
  { zh: '啥', kind: 'function' },
  { zh: '那个', kind: 'demonstrative' },
  { zh: '这个', kind: 'demonstrative' },
  { zh: '那', kind: 'demonstrative' },
  { zh: '这', kind: 'demonstrative' },
  { zh: '我们', kind: 'pronoun' },
  { zh: '你们', kind: 'pronoun' },
  { zh: '我', kind: 'pronoun' },
  { zh: '你', kind: 'pronoun' },
  { zh: '它', kind: 'pronoun' },
  { zh: '他', kind: 'pronoun' },
  { zh: '她', kind: 'pronoun' },
  { zh: '的', kind: 'particle' },
  { zh: '了', kind: 'particle' },
  { zh: '回去', kind: 'particle' },
  { zh: '回来', kind: 'particle' },
  { zh: '回', kind: 'particle' },
  { zh: '一下', kind: 'particle' },
  { zh: '起来', kind: 'particle' },
  { zh: '出来', kind: 'particle' },
  { zh: '下来', kind: 'particle' },
  { zh: '进去', kind: 'particle' },
  { zh: '进来', kind: 'particle' },
  { zh: '起', kind: 'particle' },
  { zh: '边', kind: 'particle' },
  { zh: '面', kind: 'particle' },
  { zh: '方', kind: 'particle' },
  { zh: '方向', kind: 'particle' },
];

const INTRANSITIVE = new Set([
  'look',
  'wait',
  'jump',
  'listen',
  'swim',
  'pray',
  'climb',
  'again',
]);

const MOVEMENT_MARKERS = new Set(['往', '向', '朝', '到', '去', '走']);
const TARGET_MARKERS = new Set(['向', '朝', '往', '对', '冲']);

function findTargetMarker(
  tokens: ChineseToken[],
  start = 0,
  end = tokens.length
): number {
  for (let index = start; index < end; index += 1) {
    if (TARGET_MARKERS.has(tokens[index].text)) return index;
  }
  return -1;
}

function tokenKindFor(type: string): TokenKind {
  if (type === 'verb') return 'verb';
  if (type === 'direction') return 'direction';
  if (
    type === 'room' ||
    type === 'item' ||
    type === 'creature' ||
    type === 'proper' ||
    type === 'scenery'
  ) {
    return 'noun';
  }
  return 'unknown';
}

function buildLexicon(glossary: GlossaryEntry[]): LexiconEntry[] {
  const entries: LexiconEntry[] = [...LEXICON];
  for (const entry of glossary) {
    const kind = tokenKindFor(entry.type);
    if (kind === 'unknown') continue;
    entries.push({
      zh: entry.zh,
      kind,
      action: kind === 'verb' ? entry.en.toLowerCase() : undefined,
    });
  }
  entries.sort((a, b) => b.zh.length - a.zh.length);
  return entries;
}

export function tokenizeChinese(text: string, glossary: GlossaryEntry[]): ChineseToken[] {
  const lexicon = buildLexicon(glossary);
  const tokens: ChineseToken[] = [];
  let index = 0;
  while (index < text.length) {
    const entry = lexicon.find((item) => text.startsWith(item.zh, index));
    if (entry) {
      const token: ChineseToken = { text: entry.zh, kind: entry.kind, action: entry.action };
      if (entry.kind === 'noun' || entry.kind === 'direction') {
        token.entry = glossary.find((item) => item.zh === entry.zh);
      }
      tokens.push(token);
      index += entry.zh.length;
      continue;
    }
    const char = text[index];
    if (/[\s，。！？、；：""''（）]/.test(char)) {
      index += 1;
      continue;
    }
    tokens.push({ text: char, kind: 'unknown' });
    index += 1;
  }
  return tokens;
}

function isTheme(token: ChineseToken): boolean {
  return token.kind === 'noun' && token.entry?.type !== 'room';
}

function firstTheme(
  tokens: ChineseToken[],
  start = 0,
  end = tokens.length
): ChineseToken | undefined {
  for (let index = start; index < end; index += 1) {
    if (isTheme(tokens[index])) return tokens[index];
  }
  return undefined;
}

function themes(tokens: ChineseToken[], start = 0): ChineseToken[] {
  return tokens.slice(start).filter(isTheme);
}

function nouns(tokens: ChineseToken[], start = 0): ChineseToken[] {
  return tokens.slice(start).filter((token) => token.kind === 'noun');
}

function firstThemeAfter(tokens: ChineseToken[], index: number): ChineseToken | undefined {
  return index >= 0 ? firstTheme(tokens, index + 1) : undefined;
}

function lastTheme(
  tokens: ChineseToken[],
  start = 0,
  end = tokens.length
): ChineseToken | undefined {
  let found: ChineseToken | undefined;
  for (let index = start; index < end; index += 1) {
    if (isTheme(tokens[index])) found = tokens[index];
  }
  return found;
}

function contentTheme(
  tokens: ChineseToken[],
  start: number,
  end: number
): ChineseToken | undefined {
  for (let index = start; index < end - 1; index += 1) {
    const token = tokens[index];
    if (
      token.kind === 'function' &&
      ['里', '中', '内'].includes(token.text) &&
      tokens[index + 1]?.text === '的'
    ) {
      return lastTheme(tokens, index + 2, end) ?? lastTheme(tokens, start, end);
    }
  }
  return undefined;
}

function firstVerb(
  tokens: ChineseToken[],
  start = 0,
  end = tokens.length
): { token: ChineseToken; index: number } | null {
  for (let index = start; index < end; index += 1) {
    if (tokens[index].kind === 'verb' && tokens[index].action) {
      return { token: tokens[index], index };
    }
  }
  return null;
}

function findFunction(
  tokens: ChineseToken[],
  text: string,
  start = 0,
  end = tokens.length
): number {
  for (let index = start; index < end; index += 1) {
    if (tokens[index].kind === 'function' && tokens[index].text === text) return index;
  }
  return -1;
}

function en(token: ChineseToken | undefined): string {
  return token?.entry?.en ?? '';
}

function isLamp(token: ChineseToken | undefined): boolean {
  const value = en(token).toLowerCase();
  return value === 'lamp' || value === 'lantern';
}

function commandFor(
  action: string,
  theme?: ChineseToken,
  target?: ChineseToken,
  instrument?: ChineseToken
): string | null {
  const thing = en(theme);
  const destination = en(target);
  const tool = en(instrument);

  switch (action) {
    case 'take':
      if (thing && destination) return `give ${thing} to ${destination}`;
      return thing ? `take ${thing}` : null;
    case 'drop':
      return thing ? `drop ${thing}` : null;
    case 'place':
      if (thing && destination) return `put ${thing} in ${destination}`;
      return thing ? `drop ${thing}` : null;
    case 'pour':
      if (thing && destination) return `pour ${thing} in ${destination}`;
      return thing ? `pour ${thing}` : null;
    case 'throw':
      if (thing && destination) return `put ${thing} in ${destination}`;
      return thing ? `throw ${thing}` : null;
    case 'throw-at':
      return thing && destination ? `throw ${thing} at ${destination}` : null;
    case 'give':
      return thing && destination ? `give ${thing} to ${destination}` : null;
    case 'attack':
      if (!thing) return null;
      return tool ? `attack ${thing} with ${tool}` : `attack ${thing}`;
    case 'destroy':
      if (!thing) return null;
      if (tool) return `break ${thing} with ${tool}`;
      // Zork's DESTROY syntax needs a tool; THROW is the tool-free way to smash the egg.
      return thing.toLowerCase() === 'egg' ? 'throw egg' : `break ${thing}`;
    case 'open':
      if (isLamp(theme)) return 'turn on lamp';
      if (thing && tool) return `unlock ${thing} with ${tool}`;
      return thing ? `open ${thing}` : null;
    case 'close':
      if (isLamp(theme)) return 'turn off lamp';
      return thing ? `close ${thing}` : null;
    case 'unlock':
      if (!thing) return null;
      return tool ? `unlock ${thing} with ${tool}` : `unlock ${thing}`;
    case 'lock':
      if (!thing) return null;
      return tool ? `lock ${thing} with ${tool}` : `lock ${thing}`;
    case 'light':
      if (isLamp(theme)) return 'turn on lamp';
      return thing ? `light ${thing}` : null;
    case 'extinguish':
      if (isLamp(theme)) return 'turn off lamp';
      return thing ? `extinguish ${thing}` : null;
    case 'take-off':
      return thing ? `take off ${thing}` : null;
    case 'turn-on':
      return 'turn on lamp';
    case 'turn-off':
      return 'turn off lamp';
    case 'look':
      return 'look';
    case 'listen':
      return thing ? `listen to ${thing}` : 'listen';
    case 'wait':
    case 'jump':
    case 'swim':
    case 'pray':
    case 'again':
      return action;
    case 'enter':
      return thing ? `enter ${thing}` : null;
    default:
      return thing ? `${action} ${thing}` : null;
  }
}

function serialCommand(
  action: string,
  theme: ChineseToken,
  target?: ChineseToken,
  instrument?: ChineseToken
): string | null {
  if (action === 'place' || action === 'throw') return commandFor(action, theme, target);
  if (action === 'attack') return commandFor('attack', target ?? theme, undefined, instrument);
  return commandFor(action, theme);
}

function result(command: string | null, confidence = 0.9): CommandResult | null {
  if (!command) return null;
  return { command, confidence, clarify: null, source: 'rules' };
}

const CONTEXT_OBJECT_TYPES = new Set(['item', 'creature', 'proper']);
const SCENERY_OBJECT_TYPES = new Set(['scenery']);
const CONTEXT_ACTIONS = new Set([
  'take',
  'drop',
  'examine',
  'open',
  'close',
  'read',
  'wave',
  'light',
  'extinguish',
  'eat',
  'drink',
  'wear',
  'take-off',
  'attack',
  'destroy',
  'push',
  'pull',
  'throw',
  'touch',
  'smell',
  'count',
  'listen',
]);

const VERB_ZH: Record<string, string> = {
  take: '拿',
  drop: '放下',
  examine: '查看',
  open: '打开',
  close: '关上',
  read: '阅读',
  wave: '挥动',
  light: '点亮',
  extinguish: '熄灭',
  eat: '吃',
  drink: '喝',
  wear: '穿上',
  'take-off': '脱下',
  attack: '攻击',
  destroy: '砸',
  push: '推',
  pull: '拉',
  throw: '扔',
  touch: '触摸',
  smell: '闻',
  count: '数',
  place: '放',
  pour: '倒',
  give: '给',
  enter: '进入',
  listen: '听',
};

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function englishObjectMatches(
  text: string,
  glossary: GlossaryEntry[],
  types: Set<string> = CONTEXT_OBJECT_TYPES,
  plural = false
): Array<{ en: string; start: number; end: number }> {
  if (!text) return [];
  const terms = new Map<string, string>();
  for (const entry of glossary) {
    if (!types.has(entry.type) || !entry.en) continue;
    if (!/^[a-z0-9' -]+$/i.test(entry.en)) continue;
    terms.set(entry.en.toLowerCase(), entry.en);
  }
  const candidates: Array<{ en: string; start: number; end: number }> = [];
  for (const term of terms.keys()) {
    const pattern = new RegExp(
      `(?<![a-z0-9-])${escapeRegExp(term)}${plural ? '(?:s|es)?' : ''}(?![a-z0-9-])`,
      'gi'
    );
    let match: RegExpExecArray | null;
    while ((match = pattern.exec(text))) {
      candidates.push({
        en: terms.get(term)!,
        start: match.index,
        end: match.index + match[0].length,
      });
    }
  }
  candidates.sort((a, b) => a.start - b.start || b.end - b.start - (a.end - a.start));
  const selected: Array<{ en: string; start: number; end: number }> = [];
  let lastEnd = -1;
  for (const candidate of candidates) {
    if (candidate.start >= lastEnd) {
      selected.push(candidate);
      lastEnd = candidate.end;
    }
  }
  return selected;
}

function uniqueMatches(
  text: string,
  glossary: GlossaryEntry[],
  types: Set<string>,
  plural = false
): string[] {
  const seen = new Set<string>();
  const objects: string[] = [];
  for (const match of englishObjectMatches(text, glossary, types, plural)) {
    const key = match.en.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    objects.push(match.en);
  }
  return objects;
}

export function observedObjects(text: string, glossary: GlossaryEntry[]): string[] {
  return uniqueMatches(text, glossary, CONTEXT_OBJECT_TYPES);
}

export function observedScenery(text: string, glossary: GlossaryEntry[]): string[] {
  return uniqueMatches(text, glossary, SCENERY_OBJECT_TYPES, true);
}

function uniqueObjects(values: string[]): string[] {
  const seen = new Set<string>();
  const objects: string[] = [];
  for (const value of values) {
    const key = value.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    objects.push(value);
  }
  return objects;
}

function hasReturnMarker(tokens: ChineseToken[]): boolean {
  return tokens.some(
    (token) =>
      token.kind === 'particle' && ['回', '回去', '回来'].includes(token.text)
  );
}

function inferReturnTarget(
  theme: ChineseToken | undefined,
  context: CommandContext | undefined,
  glossary: GlossaryEntry[]
): string | null {
  const object = en(theme);
  const text = context?.observation ?? '';
  if (!object || !text) return null;
  const objectPattern = new RegExp(`\\b${escapeRegExp(object)}\\b`, 'i');
  for (const sentence of text.split(/(?<=[.!?])\s+/)) {
    if (!objectPattern.test(sentence)) continue;
    const container =
      sentence.match(/\bin (?:the |a |an )?([a-z0-9' -]+?)\s+(?:is|are|lies|sits)\b/i) ??
      sentence.match(/^([a-z0-9' -]+?)\s+contains?\b/i);
    if (!container) continue;
    const terms = [
      ...observedObjects(container[1], glossary),
      ...observedScenery(container[1], glossary),
    ];
    const target = terms.at(-1);
    if (target && target.toLowerCase() !== object.toLowerCase()) return target;
  }
  return null;
}

const CURRENT_PLACEMENT = /(这里|这儿|那里|那儿|地上|地面|脚下|原地)/;

function hasCurrentPlacementMarker(tokens: ChineseToken[]): boolean {
  return CURRENT_PLACEMENT.test(tokens.map((token) => token.text).join(''));
}

// 回/回去/回来 means return to the source container. Deictic locations such as
// 这里/地上 keep the object at the current scene and must not infer the nest.
function placementTarget(
  tokens: ChineseToken[],
  theme: ChineseToken | undefined,
  context: CommandContext | undefined,
  glossary: GlossaryEntry[],
  explicit?: ChineseToken
): ChineseToken | undefined {
  if (explicit) return explicit;
  if (!hasReturnMarker(tokens) || hasCurrentPlacementMarker(tokens)) return undefined;
  const inferred = inferReturnTarget(theme, context, glossary);
  return inferred ? objectToken(inferred, glossary) : undefined;
}

const INVENTORY_ACTIONS = new Set([
  'drop',
  'destroy',
  'wear',
  'take-off',
  'read',
  'wave',
  'light',
  'extinguish',
  'eat',
  'drink',
]);

function resolveContextObject(
  action: string,
  context: CommandContext | undefined,
  glossary: GlossaryEntry[]
): { object: string | null; candidates: string[] } {
  if (!context) return { object: null, candidates: [] };
  const visible = uniqueObjects(
    context.visible?.length
      ? context.visible
      : observedObjects(context.observation ?? '', glossary)
  );
  const scenery = uniqueObjects(
    context.scenery?.length
      ? context.scenery
      : observedScenery(context.observation ?? '', glossary)
  );
  const inventory = uniqueObjects(context.inventory ?? []);
  const known = new Set(
    [...visible, ...scenery, ...inventory].map((value) => value.toLowerCase())
  );
  for (let index = context.recent.length - 1; index >= 0; index -= 1) {
    const recent = englishObjectMatches(context.recent[index].en, glossary).at(-1)?.en;
    if (recent && (!known.size || known.has(recent.toLowerCase()))) {
      return { object: recent, candidates: [recent] };
    }
  }
  const primary = INVENTORY_ACTIONS.has(action) ? inventory : visible;
  const secondary = INVENTORY_ACTIONS.has(action) ? visible : inventory;
  const sceneryFirst = action === 'examine' || action === 'read';
  const candidates = primary.length
    ? primary
    : sceneryFirst && scenery.length
      ? scenery
      : secondary.length
        ? secondary
        : sceneryFirst
          ? scenery
          : [];
  return {
    object: candidates.length === 1 ? candidates[0] : null,
    candidates,
  };
}

function objectToken(en: string, glossary: GlossaryEntry[]): ChineseToken {
  const entry = glossary.find(
    (item) =>
      (CONTEXT_OBJECT_TYPES.has(item.type) || SCENERY_OBJECT_TYPES.has(item.type)) &&
      item.en.toLowerCase() === en.toLowerCase()
  );
  return {
    text: entry?.zh ?? en,
    kind: 'noun',
    entry: entry ?? { zh: en, en, type: 'item', note: '' },
  };
}

function ambiguityClarify(
  verb: string,
  candidates: string[],
  glossary: GlossaryEntry[]
): string {
  const labels = candidates.map((en) => objectToken(en, glossary).entry?.zh ?? en);
  return `当前场景有多个可以指代的东西：${labels.join('、')}。你想${VERB_ZH[verb] ?? verb}哪一个？直接说物品名即可。`;
}

function contextualResult(
  action: string,
  context: CommandContext | undefined,
  glossary: GlossaryEntry[]
): CommandResult | null {
  if (!context) return result(action);
  const resolution = resolveContextObject(action, context, glossary);
  if (resolution.object) {
    return result(commandFor(action, objectToken(resolution.object, glossary)));
  }
  if (resolution.candidates.length > 1) {
    return {
      command: null,
      confidence: 0.9,
      clarify: ambiguityClarify(action, resolution.candidates, glossary),
      source: 'rules',
      pending: { verb: action, candidates: resolution.candidates },
    };
  }
  return result(action);
}

function recentBareAction(context: CommandContext | undefined): string | null {
  const last = context?.recent.at(-1)?.en;
  return last && CONTEXT_ACTIONS.has(last) ? last : null;
}

function hasReferent(tokens: ChineseToken[]): boolean {
  return tokens.some(
    (token) => token.kind === 'pronoun' || token.kind === 'demonstrative'
  );
}

function parseDisposal(
  tokens: ChineseToken[],
  context: CommandContext | undefined,
  glossary: GlossaryEntry[]
): CommandResult | null {
  const verb = firstVerb(tokens, 1);
  const verbIndex = verb?.index ?? tokens.length;
  const theme = contentTheme(tokens, 1, verbIndex) ?? firstTheme(tokens, 1, verbIndex);
  if (!theme) {
    if (verb && hasReferent(tokens) && CONTEXT_ACTIONS.has(verb.token.action!)) {
      return contextualResult(verb.token.action!, context, glossary);
    }
    return null;
  }

  const earlyGiveIndex = findFunction(tokens, '给', 1);
  const themeEnd = verb ? verbIndex : earlyGiveIndex >= 0 ? earlyGiveIndex : tokens.length;
  const preVerbThemes = tokens.slice(1, themeEnd).filter(isTheme);
  const hasContentPhrase = contentTheme(tokens, 1, verbIndex) !== undefined;
  const hasInstrument = findFunction(tokens, '用', 1, verbIndex) >= 0;
  const hasSource = findFunction(tokens, '从', 1, verbIndex) >= 0;
  const hasTargetBefore = findTargetMarker(tokens, 1, verbIndex) >= 0;
  if (
    preVerbThemes.length > 1 &&
    !hasContentPhrase &&
    !hasInstrument &&
    !hasSource &&
    !hasTargetBefore &&
    (verb || earlyGiveIndex >= 0)
  ) {
    return multipleObjectsClarify(verb?.token.action ?? 'give', preVerbThemes, glossary);
  }

  if (!verb) {
    const giveIndex = findFunction(tokens, '给', 1);
    if (giveIndex >= 0) {
      const recipient = firstTheme(tokens, giveIndex + 1);
      return result(commandFor('give', theme, recipient));
    }
    return null;
  }

  const action = verb.token.action!;
  const instrumentIndex = findFunction(tokens, '用', 1, verbIndex);
  const instrument =
    instrumentIndex >= 0 ? firstTheme(tokens, instrumentIndex + 1, verbIndex) : undefined;
  const sourceIndex = findFunction(tokens, '从', 1, verbIndex);
  const source = sourceIndex >= 0 ? firstTheme(tokens, sourceIndex + 1, verbIndex) : undefined;
  const targetIndex = findFunction(tokens, '在', verbIndex + 1);
  const intoIndex = findFunction(tokens, '到', verbIndex + 1);
  const enterIndex = findFunction(tokens, '进', verbIndex + 1);
  const giveIndex = findFunction(tokens, '给', verbIndex + 1);
  const targetMarkerIndex = findTargetMarker(tokens, 1);
  const targetMarkerTarget =
    targetMarkerIndex >= 0 ? firstThemeAfter(tokens, targetMarkerIndex) : undefined;
  if ((action === 'throw' || action === 'drop') && targetMarkerTarget) {
    return result(commandFor('throw-at', theme, targetMarkerTarget));
  }
  const target =
    firstThemeAfter(tokens, targetIndex) ??
    firstThemeAfter(tokens, intoIndex) ??
    firstThemeAfter(tokens, enterIndex) ??
    firstThemeAfter(tokens, giveIndex) ??
    firstTheme(tokens, verbIndex + 1);
  const second = firstVerb(tokens, verbIndex + 1);
  if (second) {
    const secondAction = second.token.action!;
    if ((secondAction === 'throw' || secondAction === 'drop') && targetMarkerTarget) {
      return result(commandFor('throw-at', theme, targetMarkerTarget));
    }
    return result(serialCommand(secondAction, theme, firstTheme(tokens, second.index + 1)));
  }
  const useIndex = findFunction(tokens, '用', verbIndex + 1);
  if (useIndex >= 0) {
    const instrument = firstTheme(tokens, useIndex + 1);
    if (instrument && ['attack', 'destroy', 'open', 'unlock', 'lock'].includes(action)) {
      return result(commandFor(action, theme, undefined, instrument));
    }
  }

  if (giveIndex >= 0 && action === 'take') {
    return result(commandFor('give', theme, target));
  }
  if (action === 'place' || action === 'throw' || action === 'pour') {
    const destination =
      action === 'place' ? placementTarget(tokens, theme, context, glossary, target) : target;
    return result(commandFor(action, theme, destination));
  }
  if (action === 'attack') {
    return result(commandFor('attack', target ?? theme, undefined, instrument));
  }
  if (action === 'destroy') {
    return result(commandFor('destroy', theme, undefined, instrument));
  }
  if ((action === 'open' || action === 'unlock' || action === 'lock') && instrument) {
    return result(commandFor(action, theme, undefined, instrument));
  }
  if (source && action === 'take') return result(commandFor('take', theme));
  return result(commandFor(action, theme));
}

function parseInstrument(tokens: ChineseToken[]): CommandResult | null {
  const verb = firstVerb(tokens, 1);
  if (!verb) return null;
  const baIndex = findFunction(tokens, '把', 1, verb.index);
  const instrument = firstTheme(tokens, 1, baIndex >= 0 ? baIndex : verb.index);
  if (!instrument) return null;
  const target =
    baIndex >= 0
      ? firstTheme(tokens, baIndex + 1, verb.index)
      : firstTheme(tokens, verb.index + 1);
  if (!target) return null;
  const action = verb.token.action!;
  if (!['attack', 'destroy', 'open', 'unlock', 'lock'].includes(action)) return null;
  return result(commandFor(action, target, undefined, instrument));
}

function parseSource(tokens: ChineseToken[]): CommandResult | null {
  const verb = firstVerb(tokens, 1);
  if (!verb) return null;
  const baIndex = findFunction(tokens, '把', 1, verb.index);
  const theme =
    baIndex >= 0
      ? firstTheme(tokens, baIndex + 1, verb.index)
      : firstTheme(tokens, verb.index + 1);
  if (!theme) return null;
  const giveIndex = findFunction(tokens, '给', verb.index + 1);
  if (giveIndex >= 0 && verb.token.action === 'take') {
    const recipient = firstTheme(tokens, giveIndex + 1);
    if (recipient) return result(commandFor('give', theme, recipient));
  }
  return result(commandFor(verb.token.action!, theme));
}

function parseGive(
  tokens: ChineseToken[],
  glossary: GlossaryEntry[]
): CommandResult | null {
  const objects = themes(tokens, 1);
  if (objects.length < 2) return null;
  if (objects.length > 2) {
    return multipleObjectsClarify('give', objects.slice(1), glossary);
  }
  return result(commandFor('give', objects[1], objects[0]));
}

function parseTargetedThrow(tokens: ChineseToken[]): CommandResult | null {
  if (!tokens[0] || !TARGET_MARKERS.has(tokens[0].text)) return null;
  const verb = firstVerb(tokens, 1);
  if (!verb || !['throw', 'drop'].includes(verb.token.action!)) return null;
  const target = firstTheme(tokens, 1, verb.index);
  const theme = firstTheme(tokens, verb.index + 1);
  if (!target || !theme) return null;
  return result(commandFor('throw-at', theme, target));
}

function parseDirection(tokens: ChineseToken[]): CommandResult | null {
  const direction = tokens.find((token) => token.kind === 'direction');
  if (!direction?.entry) return null;
  return result(direction.entry.en, 0.95);
}

function multipleObjectsClarify(
  action: string,
  objects: ChineseToken[],
  glossary: GlossaryEntry[]
): CommandResult {
  const labels = objects.map((token) => objectToken(en(token), glossary).entry?.zh ?? en(token));
  const verb = VERB_ZH[action] ?? action;
  return {
    command: null,
    confidence: 0.9,
    clarify: `一次只能${verb}一个东西：${labels.join('、')}。你想${verb}哪一个？直接说名字即可。`,
    source: 'rules',
    pending: { verb: action, candidates: objects.map((token) => en(token)).filter(Boolean) },
  };
}

function parseVerbFirst(
  tokens: ChineseToken[],
  context: CommandContext | undefined,
  glossary: GlossaryEntry[]
): CommandResult | null {
  const verb = firstVerb(tokens);
  if (!verb) return null;
  const action = verb.token.action!;
  const preTheme = firstTheme(tokens, 0, verb.index);
  const hasUnknown = tokens.some((token) => token.kind === 'unknown');
  const markerBeforeIndex = findTargetMarker(tokens, 0, verb.index);
  if ((action === 'throw' || action === 'drop') && markerBeforeIndex >= 0) {
    const target = firstThemeAfter(tokens, markerBeforeIndex);
    const theme = firstTheme(tokens, 0, markerBeforeIndex) ?? preTheme;
    if (theme && target) return result(commandFor('throw-at', theme, target));
  }
  const markerIndex = findTargetMarker(tokens, verb.index + 1);
  if (markerIndex >= 0 && (action === 'throw' || action === 'drop')) {
    const theme = firstTheme(tokens, verb.index + 1, markerIndex) ?? preTheme;
    const target = firstTheme(tokens, markerIndex + 1);
    if (theme && target) return result(commandFor('throw-at', theme, target));
  }
  const useIndexBefore = findFunction(tokens, '用', 0, verb.index);
  if (useIndexBefore >= 0) {
    const target = firstTheme(tokens, 0, useIndexBefore);
    const instrument = firstTheme(tokens, useIndexBefore + 1, verb.index);
    if (target && instrument && ['attack', 'open', 'unlock', 'lock'].includes(action)) {
      return result(commandFor(action, target, undefined, instrument));
    }
  }
  const useIndex = findFunction(tokens, '用', verb.index + 1);
  if (useIndex >= 0) {
    const target = firstTheme(tokens, verb.index + 1, useIndex);
    const instrument = firstTheme(tokens, useIndex + 1);
    if (target && instrument && ['attack', 'open', 'unlock', 'lock'].includes(action)) {
      return result(commandFor(action, target, undefined, instrument));
    }
  }
  const second = firstVerb(tokens, verb.index + 1);
  if (second) {
    const theme = firstTheme(tokens, verb.index + 1, second.index) ?? preTheme;
    if (theme) {
      const secondAction = second.token.action!;
      const targetMarkerIndex = findTargetMarker(tokens, 1);
      const targetMarkerTarget =
        targetMarkerIndex >= 0 ? firstThemeAfter(tokens, targetMarkerIndex) : undefined;
      if ((secondAction === 'throw' || secondAction === 'drop') && targetMarkerTarget) {
        return result(commandFor('throw-at', theme, targetMarkerTarget));
      }
      return result(serialCommand(secondAction, theme, firstTheme(tokens, second.index + 1)));
    }
  }
  const giveIndex = findFunction(tokens, '给', verb.index + 1);
  if (giveIndex >= 0 && action === 'take') {
    const theme = firstTheme(tokens, verb.index + 1, giveIndex) ?? preTheme;
    const recipient = firstTheme(tokens, giveIndex + 1);
    if (theme && recipient) return result(commandFor('give', theme, recipient));
  }
  const objects = action === 'enter' ? nouns(tokens, verb.index + 1) : themes(tokens, verb.index + 1);
  const content = contentTheme(tokens, verb.index + 1, tokens.length);
  if (content && ['drink', 'eat', 'take', 'examine'].includes(action)) {
    return result(commandFor(action, content));
  }
  if (objects.length === 0) {
    if (preTheme) {
      const destination =
        action === 'place' ? placementTarget(tokens, preTheme, context, glossary) : undefined;
      return result(commandFor(action, preTheme, destination));
    }
    if (hasReferent(tokens) && CONTEXT_ACTIONS.has(action)) {
      return contextualResult(action, context, glossary);
    }
    if (action === 'examine') return result('look');
    if (action === 'turn-on' || action === 'turn-off') return result(commandFor(action));
    if (CONTEXT_ACTIONS.has(action) && !hasUnknown && !INTRANSITIVE.has(action)) {
      return contextualResult(action, context, glossary);
    }
    return INTRANSITIVE.has(action) ? result(action) : null;
  }
  if (objects.length === 1) {
    if (action === 'place' || action === 'throw') {
      if (preTheme) {
        return result(commandFor(action, preTheme, objects[0]));
      }
      const targetIndex = findFunction(tokens, '在', verb.index + 1);
      const intoIndex = findFunction(tokens, '到', verb.index + 1);
      const enterIndex = findFunction(tokens, '进', verb.index + 1);
      const target =
        firstThemeAfter(tokens, targetIndex) ??
        firstThemeAfter(tokens, intoIndex) ??
        firstThemeAfter(tokens, enterIndex);
      const destination =
        action === 'place'
          ? placementTarget(tokens, objects[0], context, glossary, target)
          : target;
      return result(commandFor(action, objects[0], destination));
    }
    if (preTheme && ['attack', 'destroy', 'open', 'unlock', 'lock'].includes(action)) {
      return result(commandFor(action, objects[0], undefined, preTheme));
    }
    return result(commandFor(action, objects[0]));
  }
  if (action === 'place' || action === 'throw') {
    return result(commandFor(action, preTheme ?? objects[0], objects[preTheme ? 0 : 1]));
  }
  return multipleObjectsClarify(action, objects, glossary);
}

export function parseChinese(
  utterance: string,
  glossary: GlossaryEntry[],
  context?: CommandContext
): CommandResult | null {
  const tokens = tokenizeChinese(utterance, glossary);
  let start = 0;
  while (start < tokens.length && tokens[start].kind === 'politeness') start += 1;
  const significant = tokens.slice(start);
  if (significant.length === 0) return null;

  const verbInfo = firstVerb(significant);
  const hasVerb = verbInfo != null;
  const objectTokens = themes(significant);
  const asksWhat = significant.some(
    (token) => token.text === '有什么' || token.text === '什么'
  );
  const hasNoun = significant.some((token) => token.kind === 'noun');
  if (asksWhat && !hasNoun) {
    const wantsInventory = significant.some((token) =>
      ['我', '身上', '物品栏', '背包', '清单'].includes(token.text)
    );
    return result(wantsInventory ? 'inventory' : 'look', 0.95);
  }
  if (!hasVerb && objectTokens.length === 1) {
    if (context?.pending) {
      return result(`${context.pending.verb} ${en(objectTokens[0])}`);
    }
    const recentAction = recentBareAction(context);
    if (recentAction) return result(`${recentAction} ${en(objectTokens[0])}`);
  }

  const meta = significant.find((token) => token.kind === 'meta' && token.action);
  const hasUnknown = significant.some((token) => token.kind === 'unknown');
  if (
    meta &&
    !hasUnknown &&
    objectTokens.length === 0 &&
    !significant.some((token) => token.kind === 'direction') &&
    (!verbInfo || verbInfo.token.action === 'examine')
  ) {
    return result(meta.action!, 0.95);
  }

  const targetedThrow = parseTargetedThrow(significant);
  if (targetedThrow) return targetedThrow;

  const first = significant[0];
  if (first.kind === 'function' && first.text === '把') {
    return parseDisposal(significant, context, glossary);
  }
  if (first.kind === 'function' && first.text === '用') {
    return parseInstrument(significant);
  }
  if (first.kind === 'function' && first.text === '从') {
    const source = parseSource(significant);
    if (source) return source;
    const direction = parseDirection(significant);
    if (direction) return direction;
    const movement = significant.find((token) => token.kind === 'meta' && token.action);
    if (movement) return result(movement.action!, 0.95);
    return null;
  }
  if (first.kind === 'function' && first.text === '给') {
    return parseGive(significant, glossary);
  }
  if (
    first.kind === 'direction' ||
    (first.kind === 'function' && MOVEMENT_MARKERS.has(first.text))
  ) {
    return parseDirection(significant);
  }
  return parseVerbFirst(significant, context, glossary);
}

export interface ChineseDiagnostics {
  tokens: ChineseToken[];
  result: CommandResult | null;
}

export function diagnoseChinese(
  utterance: string,
  glossary: GlossaryEntry[],
  context?: CommandContext
): ChineseDiagnostics {
  return {
    tokens: tokenizeChinese(utterance, glossary),
    result: parseChinese(utterance, glossary, context),
  };
}
