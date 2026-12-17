import type { CommandResult, GlossaryEntry } from '../llm';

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
  { zh: '放置', kind: 'verb', action: 'place' },
  { zh: '放进', kind: 'verb', action: 'place' },
  { zh: '放到', kind: 'verb', action: 'place' },
  { zh: '放在', kind: 'verb', action: 'place' },
  { zh: '塞进', kind: 'verb', action: 'place' },
  { zh: '塞到', kind: 'verb', action: 'place' },
  { zh: '扔进', kind: 'verb', action: 'place' },
  { zh: '扔到', kind: 'verb', action: 'place' },
  { zh: '投入', kind: 'verb', action: 'place' },
  { zh: '投进', kind: 'verb', action: 'place' },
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
  { zh: '到', kind: 'function' },
  { zh: '去', kind: 'function' },
  { zh: '走', kind: 'function' },
  { zh: '在', kind: 'function' },
  { zh: '里', kind: 'function' },
  { zh: '里面', kind: 'function' },
  { zh: '中', kind: 'function' },
  { zh: '内', kind: 'function' },
  { zh: '外', kind: 'function' },
  { zh: '进', kind: 'function' },
  { zh: '出', kind: 'function' },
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
  { zh: '那个', kind: 'demonstrative' },
  { zh: '这个', kind: 'demonstrative' },
  { zh: '那', kind: 'demonstrative' },
  { zh: '这', kind: 'demonstrative' },
  { zh: '它', kind: 'pronoun' },
  { zh: '他', kind: 'pronoun' },
  { zh: '她', kind: 'pronoun' },
  { zh: '的', kind: 'particle' },
  { zh: '了', kind: 'particle' },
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

function tokenKindFor(type: string): TokenKind {
  if (type === 'verb') return 'verb';
  if (type === 'direction') return 'direction';
  if (type === 'room' || type === 'item' || type === 'creature' || type === 'proper') {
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
  return en(token).toLowerCase() === 'lamp';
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
    case 'throw':
      if (thing && destination) return `put ${thing} in ${destination}`;
      return thing ? `throw ${thing}` : null;
    case 'give':
      return thing && destination ? `give ${thing} to ${destination}` : null;
    case 'attack':
      if (!thing) return null;
      return tool ? `attack ${thing} with ${tool}` : `attack ${thing}`;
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
    case 'wait':
    case 'jump':
    case 'listen':
    case 'swim':
    case 'pray':
    case 'again':
      return action;
    case 'enter':
      if (thing.toLowerCase() === 'window') return 'examine window';
      return thing ? `enter ${thing}` : null;
    default:
      return thing ? `${action} ${thing}` : null;
  }
}

function result(command: string | null, confidence = 0.9): CommandResult | null {
  if (!command) return null;
  return { command, confidence, clarify: null, source: 'rules' };
}

function parseDisposal(tokens: ChineseToken[]): CommandResult | null {
  const verb = firstVerb(tokens, 1);
  const verbIndex = verb?.index ?? tokens.length;
  const theme = firstTheme(tokens, 1, verbIndex);
  if (!theme) return null;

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
  const target =
    firstThemeAfter(tokens, targetIndex) ??
    firstThemeAfter(tokens, intoIndex) ??
    firstThemeAfter(tokens, enterIndex) ??
    firstThemeAfter(tokens, giveIndex) ??
    firstTheme(tokens, verbIndex + 1);

  if (giveIndex >= 0 && action === 'take') {
    return result(commandFor('give', theme, target));
  }
  if (action === 'place' || action === 'throw') {
    return result(commandFor(action, theme, target));
  }
  if (action === 'attack' && target) {
    return result(commandFor('attack', target, undefined, instrument));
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
  const instrument = firstTheme(tokens, 1, verb.index);
  if (!instrument) return null;
  const target = firstTheme(tokens, verb.index + 1);
  if (!target) return null;
  const action = verb.token.action!;
  if (!['attack', 'open', 'unlock', 'lock'].includes(action)) return null;
  return result(commandFor(action, target, undefined, instrument));
}

function parseSource(tokens: ChineseToken[]): CommandResult | null {
  const verb = firstVerb(tokens, 1);
  if (!verb) return null;
  const theme = firstTheme(tokens, verb.index + 1);
  if (!theme) return null;
  return result(commandFor(verb.token.action!, theme));
}

function parseGive(tokens: ChineseToken[]): CommandResult | null {
  const objects = themes(tokens, 1);
  if (objects.length < 2) return null;
  return result(commandFor('give', objects[1], objects[0]));
}

function parseDirection(tokens: ChineseToken[]): CommandResult | null {
  const direction = tokens.find((token) => token.kind === 'direction');
  if (!direction?.entry) return null;
  return result(direction.entry.en, 0.95);
}

function parseVerbFirst(tokens: ChineseToken[]): CommandResult | null {
  const verb = firstVerb(tokens);
  if (!verb) return null;
  const action = verb.token.action!;
  const objects = action === 'enter' ? nouns(tokens, verb.index + 1) : themes(tokens, verb.index + 1);
  if (objects.length === 0) {
    return INTRANSITIVE.has(action) ? result(action) : null;
  }
  if (objects.length === 1) {
    const targetIndex = findFunction(tokens, '在', verb.index + 1);
    const intoIndex = findFunction(tokens, '到', verb.index + 1);
    const enterIndex = findFunction(tokens, '进', verb.index + 1);
    const target =
      firstThemeAfter(tokens, targetIndex) ?? firstThemeAfter(tokens, enterIndex);
    if (action === 'place' || action === 'throw') {
      return result(commandFor(action, objects[0], target));
    }
    return result(commandFor(action, objects[0]));
  }
  if (action === 'place' || action === 'throw') {
    return result(commandFor(action, objects[0], objects[1]));
  }
  return null;
}

export function parseChinese(
  utterance: string,
  glossary: GlossaryEntry[]
): CommandResult | null {
  const tokens = tokenizeChinese(utterance, glossary);
  let start = 0;
  while (start < tokens.length && tokens[start].kind === 'politeness') start += 1;
  const significant = tokens.slice(start);
  if (significant.length === 0) return null;
  if (significant.some((token) => token.kind === 'pronoun')) return null;

  const first = significant[0];
  if (first.kind === 'function' && first.text === '把') {
    return parseDisposal(significant);
  }
  if (first.kind === 'function' && first.text === '用') {
    return parseInstrument(significant);
  }
  if (first.kind === 'function' && first.text === '从') {
    return parseSource(significant);
  }
  if (first.kind === 'function' && first.text === '给') {
    return parseGive(significant);
  }
  if (
    first.kind === 'direction' ||
    (first.kind === 'function' && MOVEMENT_MARKERS.has(first.text))
  ) {
    return parseDirection(significant);
  }
  return parseVerbFirst(significant);
}
