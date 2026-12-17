import fs from 'node:fs';
import type { AppConfig } from './config';
import { parseChinese } from './nlu/zh-parser';

export interface GlossaryEntry {
  zh: string;
  en: string;
  type: string;
  note: string;
}

export interface CommandContext {
  room: string;
  score: number;
  turns: number;
  recent: Array<{ zh: string; en: string; result?: string }>;
  observation?: string;
  pending?: PendingCommand | null;
}

export interface PendingCommand {
  verb: string;
  candidates: string[];
}

export interface CommandResult {
  command: string | null;
  confidence: number;
  clarify: string | null;
  source: 'llm' | 'rules';
  warning?: string;
  pending?: PendingCommand | null;
}

const INPUT_TYPES = new Set(['noun', 'verb', 'adjective', 'preposition', 'direction', 'buzz', 'meta']);
const OBJECT_TYPES = new Set(['item', 'creature', 'proper', 'room']);
const CONTEXT_OBJECT_TYPES = new Set(['item', 'creature', 'proper']);
const SPECIAL_WORDS = new Set([
  'all',
  'it',
  'again',
  'yes',
  'no',
  'north',
  'south',
  'east',
  'west',
  'northeast',
  'northwest',
  'southeast',
  'southwest',
  'up',
  'down',
  'in',
  'out',
  'look',
  'inventory',
  'score',
  'save',
  'restore',
  'wait',
  'quit',
  'jump',
  'listen',
  'swim',
  'pray',
  'hello',
  'help',
]);

const CONTEXTUAL_RULES: Array<[RegExp, string]> = [
  [/^(?:拿|拿起|拿走|拿起来|拿一下|取|取走|拾取|捡起|捡走)(?:它|那个|这个)?$/, 'take'],
  [/^把(?:它|那个|这个)(?:拿|取|捡)(?:起来|起|走)?$/, 'take'],
  [/^(?:放下|扔掉|丢下)(?:它|那个|这个)?$/, 'drop'],
  [/^把(?:它|那个|这个)(?:放下|扔掉|丢下)$/, 'drop'],
  [/^(?:看|查看|检查|观察)(?:它|那个|这个)$/, 'examine'],
  [/^(?:打开|开开)(?:它|那个|这个)$/, 'open'],
  [/^(?:关上|关掉|关闭)(?:它|那个|这个)$/, 'close'],
  [/^(?:读|阅读)(?:它|那个|这个)$/, 'read'],
  [/^(?:挥舞|挥动|挥|摇动|摇晃)(?:它|那个|这个)$/, 'wave'],
  [/^(?:点亮|点着|点燃)(?:它|那个|这个)$/, 'light'],
  [/^(?:熄灭|吹灭)(?:它|那个|这个)$/, 'extinguish'],
  [/^(?:吃掉|吃)(?:它|那个|这个)$/, 'eat'],
  [/^(?:喝掉|喝)(?:它|那个|这个)$/, 'drink'],
  [/^(?:穿上|戴上)(?:它|那个|这个)$/, 'wear'],
  [/^(?:脱下|摘下)(?:它|那个|这个)$/, 'remove'],
];

const META_RULES: Array<[RegExp, string]> = [
  [/物品栏|背包|清单/, 'inventory'],
  [/得分|分数|成绩/, 'score'],
  [/存档|保存游戏|保存进度/, 'save'],
  [/读档|恢复游戏|载入存档|加载存档/, 'restore'],
  [/重复|再来一次|再来一遍|再来/, 'again'],
  [/等待|等一会|等一下/, 'wait'],
  [/退出|离开游戏|结束游戏/, 'quit'],
  [/^(?:点灯|开灯)$/, 'turn on lamp'],
  [/^(?:灭灯|关灯)$/, 'turn off lamp'],
  [/^(是|是的|对|好)$/, 'yes'],
  [/^(不|否|不要)$/, 'no'],
  [/^(看|看看|查看|观察|环顾)$/, 'look'],
  [/^(?:看|看看|查看)?(?:周围|四周|附近|四下)$/, 'look'],
  [/^(?:环顾|观察)(?:四周|周围)$/, 'look'],
  [/^(跳|跳起)$/, 'jump'],
  [/^(听|听听)$/, 'listen'],
  [/^(游泳|游)$/, 'swim'],
  [/^(祈祷|祷告)$/, 'pray'],
  [/^(?:上楼|上楼去|上去|往上走)$/, 'up'],
  [/^(?:下楼|下楼去|下去|往下走)$/, 'down'],
  [/^(?:出门|出去|到外面|走到外面)$/, 'out'],
  [/^(?:进屋|进来|到里面|走到里面)$/, 'in'],
  [/^(?:爬|攀爬|爬上|爬上去|攀上|攀上去|爬到上面)$/, 'climb'],
  [/^(?:挥动|挥舞|挥|摇动|摇晃)(?:权杖|王杖|杖)$/, 'wave sceptre'],
  [/^(?:把)?(?:灯|灯笼|提灯)(?:点着|点亮|打开|开开|开)$/, 'turn on lamp'],
  [/^(?:把)?(?:灯|灯笼|提灯)(?:吹灭|熄灭|关掉|关上|关)$/, 'turn off lamp'],
  [/^(?:看看|看一看|瞧瞧)(?:这里|周围|四周|附近)?(?:有什么|有啥|有什么东西)?$/, 'look'],
];

const VERB_PATTERNS: Array<[RegExp, string]> = [
  [/用(.+?)(?:去)?(?:砍|攻击|杀|打)(.+)/, 'attack-with'],
  [/用(.+?)(?:开|打开|解锁)(.+)/, 'unlock-with'],
  [/把(.+?)(?:拿|取|捡)(?:起来|起|走)?$/, 'take'],
  [/把(.+?)(?:放|扔|丢)(?:下|掉)?$/, 'drop'],
  [/把(.+?)(?:放|塞|扔)(?:进|到|入)(.+)/, 'put-in'],
  [/把(.+?)(?:打开|开启|开开|开)$/, 'open'],
  [/把(.+?)(?:关上|关闭|关掉|关)$/, 'close'],
  [/把(.+?)(?:点着|点亮|点开)$/, 'light'],
  [/把(.+?)(?:吹灭|熄灭|关掉)$/, 'extinguish'],
  [/把(.+?)(?:锁上|锁住)$/, 'lock'],
  [/把(.+?)(?:解锁|开锁)$/, 'unlock'],
  [/把(.+?)(?:挥动|挥舞|挥|摇动|摇晃)(?:一下)?$/, 'wave'],
  [/^给(.+)$/, 'give'],
  [/(?:挥动|挥舞|挥|摇动|摇晃)(.+)/, 'wave'],
  [/(?:点亮|点着|点燃)(.+)/, 'light'],
  [/(?:熄灭|吹灭)(.+)/, 'extinguish'],
  [/(?:锁上|锁住)(.+)/, 'lock'],
  [/(?:解锁|开锁)(.+)/, 'unlock'],
  [/(?:打开|开启|开开|开)(.+)/, 'open'],
  [/(?:关闭|关上|关掉|关)(.+)/, 'close'],
  [/^(?:进入|进|钻入|钻进)(?:那个|这个|那扇|这扇|一扇|小|大)*(窗户|窗)(?:里面|里边)?$/, 'examine'],
  [/(?:进入|进|钻入|钻进)(.+)/, 'enter'],
  [/(?:查看|检查|观察|看看|看一下|看)(.+)/, 'examine'],
  [/(?:拿|取|捡|拾取|捡起|拿起)(?:起|起来)?(.+)/, 'take'],
  [/(?:放下|扔下|丢下|扔掉|撂下)(.+)/, 'drop'],
  [/(?:阅读|读)(.+)/, 'read'],
  [/(?:攻击|砍|杀|打)(.+)/, 'attack'],
  [/(?:推)(.+)/, 'push'],
  [/(?:拉)(.+)/, 'pull'],
  [/(?:爬|攀爬|爬上|攀上)(.+)/, 'climb'],
  [/(?:吃)(.+)/, 'eat'],
  [/(?:喝)(.+)/, 'drink'],
  [/(?:穿|戴)(.+)/, 'wear'],
  [/(?:脱)(.+)/, 'take-off'],
  [/(?:扔|投掷)(.+)/, 'throw'],
  [/(?:触摸|摸)(.+)/, 'touch'],
  [/(?:闻|嗅)(.+)/, 'smell'],
  [/(?:数)(.+)/, 'count'],
];

const VERB_EN: Record<string, string> = {
  'attack-with': 'attack',
  'unlock-with': 'unlock',
  take: 'take',
  drop: 'drop',
  'put-in': 'put',
  enter: 'enter',
  give: 'give',
  open: 'open',
  close: 'close',
  examine: 'examine',
  read: 'read',
  attack: 'attack',
  push: 'push',
  pull: 'pull',
  climb: 'climb',
  eat: 'eat',
  drink: 'drink',
  wear: 'wear',
  'take-off': 'take off',
  throw: 'throw',
  touch: 'touch',
  smell: 'smell',
  count: 'count',
  wave: 'wave',
  light: 'light',
  extinguish: 'extinguish',
  lock: 'lock',
  unlock: 'unlock',
};

export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    if (quoted) {
      if (char === '"') {
        if (text[index + 1] === '"') {
          field += '"';
          index += 1;
        } else {
          quoted = false;
        }
      } else {
        field += char;
      }
      continue;
    }
    if (char === '"') {
      quoted = true;
    } else if (char === ',') {
      row.push(field);
      field = '';
    } else if (char === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else if (char !== '\r') {
      field += char;
    }
  }
  if (field || row.length) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}

export function loadGlossary(file: string): GlossaryEntry[] {
  if (!fs.existsSync(file)) return [];
  const rows = parseCsv(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
  if (rows.length < 2) return [];
  const header = rows[0].map((value) => value.trim());
  const index = (name: string) => header.indexOf(name);
  const result: GlossaryEntry[] = [];
  for (const row of rows.slice(1)) {
    const zh = (row[index('zh')] || '').trim();
    const en = (row[index('en')] || '').trim();
    if (!zh || !en) continue;
    result.push({
      zh,
      en,
      type: (row[index('type')] || '').trim(),
      note: (row[index('note')] || '').trim(),
    });
  }
  result.sort((a, b) => b.zh.length - a.zh.length);
  return result;
}

export function loadVocabulary(file: string): Set<string> {
  const words = new Set<string>();
  if (!fs.existsSync(file)) return words;
  const rows = parseCsv(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
  if (rows.length < 2) return words;
  const header = rows[0].map((value) => value.trim());
  const wordIndex = header.indexOf('word');
  const typeIndex = header.indexOf('type');
  for (const row of rows.slice(1)) {
    const word = (row[wordIndex] || '').trim().toLowerCase();
    const type = (row[typeIndex] || '').trim();
    if (word && INPUT_TYPES.has(type)) words.add(word);
  }
  return words;
}

interface Match extends GlossaryEntry {
  start: number;
  end: number;
}

function findMatches(text: string, glossary: GlossaryEntry[]): Match[] {
  const candidates: Match[] = [];
  for (const entry of glossary) {
    let index = text.indexOf(entry.zh);
    while (index >= 0) {
      candidates.push({ ...entry, start: index, end: index + entry.zh.length });
      index = text.indexOf(entry.zh, index + 1);
    }
  }
  candidates.sort((a, b) => a.start - b.start || b.end - b.start - (a.end - a.start));
  const selected: Match[] = [];
  let lastEnd = -1;
  for (const candidate of candidates) {
    if (candidate.start >= lastEnd) {
      selected.push(candidate);
      lastEnd = candidate.end;
    }
  }
  return selected;
}

function firstObject(text: string, glossary: GlossaryEntry[]): string | null {
  const matches = findMatches(text, glossary);
  const object = matches.find((match) => OBJECT_TYPES.has(match.type));
  return object ? object.en : null;
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function englishObjectMatches(
  text: string,
  glossary: GlossaryEntry[]
): Array<{ en: string; start: number; end: number }> {
  if (!text) return [];
  const terms = new Map<string, string>();
  for (const entry of glossary) {
    if (!CONTEXT_OBJECT_TYPES.has(entry.type) || !entry.en) continue;
    if (!/^[a-z0-9' -]+$/i.test(entry.en)) continue;
    terms.set(entry.en.toLowerCase(), entry.en);
  }
  const candidates: Array<{ en: string; start: number; end: number }> = [];
  for (const term of terms.keys()) {
    const pattern = new RegExp(
      `(?<![a-z0-9])${escapeRegExp(term)}(?![a-z0-9])`,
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

function lastEnglishObject(text: string, glossary: GlossaryEntry[]): string | null {
  const matches = englishObjectMatches(text, glossary);
  return matches.length ? matches[matches.length - 1].en : null;
}

function observedObjects(text: string, glossary: GlossaryEntry[]): string[] {
  const seen = new Set<string>();
  const objects: string[] = [];
  for (const match of englishObjectMatches(text, glossary)) {
    const key = match.en.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    objects.push(match.en);
  }
  return objects;
}

function resolveContextObject(
  context: CommandContext | undefined,
  glossary: GlossaryEntry[]
): { object: string | null; candidates: string[] } {
  if (!context) return { object: null, candidates: [] };
  const lastCommand = context.recent.at(-1);
  const recent = lastCommand ? lastEnglishObject(lastCommand.en, glossary) : null;
  if (recent) return { object: recent, candidates: [recent] };
  const candidates = observedObjects(context.observation ?? '', glossary);
  return {
    object: candidates.length === 1 ? candidates[0] : null,
    candidates,
  };
}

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
  remove: '脱下',
};

function ambiguityClarify(
  verb: string,
  candidates: string[],
  glossary: GlossaryEntry[]
): string {
  const labels = candidates.map((en) => {
    const entry = glossary.find(
      (item) => CONTEXT_OBJECT_TYPES.has(item.type) && item.en.toLowerCase() === en.toLowerCase()
    );
    return entry?.zh ?? en;
  });
  return `当前场景有多个可以指代的东西：${labels.join('、')}。你想${VERB_ZH[verb] ?? verb}哪一个？直接说物品名即可。`;
}

function directionFor(text: string, glossary: GlossaryEntry[]): string | null {
  const candidates = [text.trim()];
  const cleaned = text
    .replace(/^(?:请|帮我|我要|我想|走到|走|往|向|朝|去|到)+/, '')
    .replace(/(?:一下|走|去|方向|边|面|方|儿)+$/, '')
    .trim();
  if (cleaned && cleaned !== text.trim()) candidates.push(cleaned);
  for (const candidate of candidates) {
    const match = glossary.find(
      (entry) => entry.type === 'direction' && entry.zh === candidate
    );
    if (match) return match.en;
  }
  return null;
}

function normalizeCommand(command: string): string {
  return command
    .toLowerCase()
    .replace(/[.,!?;:]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function validateCommand(command: string, vocabulary: Set<string>): boolean {
  const normalized = command.toLowerCase();
  if (!/^[a-z0-9#-]+(?: [a-z0-9#-]+){0,5}$/.test(normalized)) return false;
  return normalized
    .split(' ')
    .filter(Boolean)
    .every((word) => vocabulary.has(word) || SPECIAL_WORDS.has(word));
}

function helpResult(): CommandResult {
  return {
    command: null,
    confidence: 0.9,
    clarify:
      '这是玩法问题，不是游戏指令。可以输入「看」观察四周、「往北走」移动、「拿灯笼」拾取；输入「帮助」查看全部指令。',
    source: 'rules',
  };
}

function englishIntent(text: string): CommandResult | null {
  const normalized = normalizeCommand(text.replace(/[?!.,;:]+$/g, '').replace(/['’]/g, ''));
  if (
    /^(?:help|commands?|instructions?|how (?:do|to) (?:i )?play|what (?:can|should) i do(?: next)?|what do i do(?: now)?|what i do|i do|what now|what next|i need help|can you help(?: me)?)$/.test(
      normalized
    )
  ) {
    return helpResult();
  }
  if (/^(?:where am i|what is this(?: place)?|whats this(?: place)?|look around)$/.test(normalized)) {
    return { command: 'look', confidence: 0.9, clarify: null, source: 'rules' };
  }
  return null;
}

function chineseIntent(text: string): CommandResult | null {
  const normalized = text.replace(/[，。！？、；：\s]/g, '');
  if (/^(?:不要|别|不用|不想)(.+)$/.test(normalized)) {
    return {
      command: null,
      confidence: 0.8,
      clarify: '你是想避免某个动作吗？直接说想做什么，例如：拿灯笼 / 往北走。',
      source: 'rules',
    };
  }
  if (
    /^(?:我能做什么|我能干什么|我可以做什么|我可以干什么|我该做什么|我该干什么|我要做什么|我要干什么|接下来做什么|接下来干什么|接下来干嘛|现在该做什么|现在该干什么|现在能做什么|现在能干什么|我该怎么办|怎么办|怎么玩|如何玩|玩法|游戏怎么玩|新手怎么玩|这游戏怎么玩)$/.test(
      normalized
    )
  ) {
    return helpResult();
  }
  if (/^(?:我在哪|我在哪里|这是什么地方|这是哪|这里是什么地方)$/.test(normalized)) {
    return { command: 'look', confidence: 0.9, clarify: null, source: 'rules' };
  }
  if (/(?:太黑|好黑|黑得|漆黑|看不见|没有光|太暗)/.test(normalized)) {
    return { command: 'turn on lamp', confidence: 0.85, clarify: null, source: 'rules' };
  }
  return null;
}

function englishCommand(text: string, vocabulary: Set<string>): string | null {
  const normalized = normalizeCommand(text);
  const transformed = [
    normalized.replace(/^look at\s+/, 'examine '),
    normalized.replace(/^go (?:to )?/, ''),
    normalized.replace(/^walk (?:to )?/, ''),
    normalized.replace(/^pick up\s+/, 'take '),
    normalized.replace(/^put down\s+/, 'drop '),
  ].filter((candidate) => candidate !== normalized);
  return [...transformed, normalized].find((candidate) => validateCommand(candidate, vocabulary)) ?? null;
}

export function ruleBasedMap(
  utterance: string,
  glossary: GlossaryEntry[],
  vocabulary: Set<string>,
  context?: CommandContext
): CommandResult {
  const text = utterance
    .trim()
    .replace(/[，。！？、；：""''（）]/g, ' ')
    .replace(/\s+/g, ' ');
  if (!text) {
    return {
      command: null,
      confidence: 0,
      clarify: '请说一个动作，比如“看看邮箱”或“往北走”。',
      source: 'rules',
    };
  }

  const englishOnly = /[A-Za-z]/.test(text) && !/[\u3400-\u9fff]/.test(text);
  if (englishOnly) {
    const command = englishCommand(text, vocabulary);
    if (command) {
      return { command, confidence: 0.9, clarify: null, source: 'rules' };
    }
    const intent = englishIntent(text);
    if (intent) return intent;
    return {
      command: null,
      confidence: 0,
      clarify:
        '这是英文输入，但不像可执行的游戏命令。请用中文说：看 / 往北走 / 拿灯笼；输入「帮助」查看玩法。',
      source: 'rules',
    };
  }

  const chinese = chineseIntent(text);
  if (chinese) return chinese;

  const parsed = parseChinese(text, glossary);
  if (parsed?.command && validateCommand(parsed.command, vocabulary)) {
    return parsed;
  }

  if (context?.pending) {
    const object = firstObject(text, glossary);
    if (object) {
      return {
        command: `${context.pending.verb} ${object}`,
        confidence: 0.9,
        clarify: null,
        source: 'rules',
      };
    }
  }

  for (const [pattern, verb] of CONTEXTUAL_RULES) {
    if (!pattern.test(text)) continue;
    const resolution = resolveContextObject(context, glossary);
    if (resolution.object) {
      return {
        command: `${verb} ${resolution.object}`,
        confidence: 0.9,
        clarify: null,
        source: 'rules',
      };
    }
    if (resolution.candidates.length > 1) {
      return {
        command: null,
        confidence: 0.9,
        clarify: ambiguityClarify(verb, resolution.candidates, glossary),
        source: 'rules',
        pending: { verb, candidates: resolution.candidates },
      };
    }
    return { command: verb, confidence: 0.9, clarify: null, source: 'rules' };
  }

  for (const [pattern, command] of META_RULES) {
    if (pattern.test(text)) {
      return { command, confidence: 0.95, clarify: null, source: 'rules' };
    }
  }

  const directDirection = directionFor(text, glossary);
  if (directDirection && !findMatches(text, glossary).some((match) => match.type === 'verb')) {
    return { command: directDirection, confidence: 0.95, clarify: null, source: 'rules' };
  }

  for (const [pattern, kind] of VERB_PATTERNS) {
    const match = text.match(pattern);
    if (!match) continue;
    const verb = VERB_EN[kind];
    if (!verb) continue;
    if (kind === 'attack-with') {
      const weapon = firstObject(match[1], glossary);
      const target = firstObject(match[2], glossary);
      if (weapon && target) {
        return {
          command: `${verb} ${target} with ${weapon}`,
          confidence: 0.9,
          clarify: null,
          source: 'rules',
        };
      }
    } else if (kind === 'unlock-with') {
      const key = firstObject(match[1], glossary);
      const target = firstObject(match[2], glossary);
      if (key && target) {
        return {
          command: `unlock ${target} with ${key}`,
          confidence: 0.9,
          clarify: null,
          source: 'rules',
        };
      }
    } else if (kind === 'put-in') {
      const object = firstObject(match[1], glossary);
      const container = firstObject(match[2], glossary);
      if (object && container) {
        return {
          command: `put ${object} in ${container}`,
          confidence: 0.85,
          clarify: null,
          source: 'rules',
        };
      }
    } else if (kind === 'give') {
      const objects = findMatches(match[1], glossary)
        .filter((item) => OBJECT_TYPES.has(item.type))
        .map((item) => item.en);
      if (objects.length >= 2) {
        return {
          command: `give ${objects[1]} to ${objects[0]}`,
          confidence: 0.8,
          clarify: null,
          source: 'rules',
        };
      }
    } else {
      const object = firstObject(match[1], glossary);
      if (object) {
        return {
          command: `${verb} ${object}`,
          confidence: 0.9,
          clarify: null,
          source: 'rules',
        };
      }
    }
  }

  const matches = findMatches(text, glossary);
  const verbMatch = matches.find((match) => match.type === 'verb');
  const objectMatch = matches.find((match) => OBJECT_TYPES.has(match.type));
  if (verbMatch) {
    const verb = verbMatch.en.toLowerCase();
    if (['look', 'examine'].includes(verb) && !objectMatch) {
      return { command: 'look', confidence: 0.9, clarify: null, source: 'rules' };
    }
    if (objectMatch) {
      return {
        command: `${verb} ${objectMatch.en}`,
        confidence: 0.85,
        clarify: null,
        source: 'rules',
      };
    }
    if (['wait', 'again', 'jump', 'listen', 'swim', 'pray', 'climb'].includes(verb)) {
      return { command: verb, confidence: 0.85, clarify: null, source: 'rules' };
    }
  }

  if (directDirection) {
    return { command: directDirection, confidence: 0.8, clarify: null, source: 'rules' };
  }

  if (context?.recent.at(-1)?.en === 'take') {
    const object = firstObject(text, glossary);
    if (object) {
      return { command: `take ${object}`, confidence: 0.85, clarify: null, source: 'rules' };
    }
  }

  return {
    command: null,
    confidence: 0,
    clarify: '我没理解这句话。可以换一种说法，例如：看 / 往北走 / 拿灯笼；输入「帮助」查看玩法。',
    source: 'rules',
  };
}

async function chat(
  config: AppConfig,
  messages: Array<{ role: string; content: string }>,
  maxTokens: number
) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), config.llm.timeoutMs);
  try {
    const base = config.llm.baseUrl.replace(/\/$/, '');
    const url = base.endsWith('/chat/completions') ? base : `${base}/chat/completions`;
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(config.llm.apiKey ? { Authorization: `Bearer ${config.llm.apiKey}` } : {}),
      },
      body: JSON.stringify({
        model: config.llm.model,
        messages,
        temperature: config.llm.temperature,
        max_tokens: maxTokens,
        stream: false,
      }),
      signal: controller.signal,
    });
    if (!response.ok) {
      throw new Error(`本地模型返回 HTTP ${response.status}`);
    }
    const data = (await response.json()) as any;
    return String(data?.choices?.[0]?.message?.content ?? '');
  } finally {
    clearTimeout(timer);
  }
}

function extractJson(text: string): any {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const raw = fenced ? fenced[1] : text;
  const start = raw.indexOf('{');
  const end = raw.lastIndexOf('}');
  if (start < 0 || end < start) throw new Error('模型没有返回 JSON');
  return JSON.parse(raw.slice(start, end + 1));
}

async function llmMap(
  utterance: string,
  context: CommandContext,
  config: AppConfig,
  glossary: GlossaryEntry[],
  vocabulary: Set<string>
): Promise<CommandResult> {
  const verbs = [...vocabulary].filter((word) => word.length > 1).slice(0, 1200).join(' ');
  const terms = glossary
    .filter((entry) => entry.type !== 'verb')
    .slice(0, 160)
    .map((entry) => `${entry.zh}=${entry.en}`)
    .join('; ');
  const recent = context.recent
    .slice(-3)
    .map((item) => `玩家:${item.zh} -> 命令:${item.en}`)
    .join('\n');

  const system = `你是 Zork I（1983 Infocom 文字冒险）的中文命令前端。
把玩家的中文意图转换成游戏解析器能接受的英文命令。只输出 JSON，不要解释：
{"command":"take lantern","confidence":0.9,"clarify":null}
如果意图不明确，输出：
{"command":null,"confidence":0.3,"clarify":"用中文问一个简短的问题"}
规则：
- command 只能是小写英文，最多 6 个词。
- 只能使用下面词汇表中出现的英文词；专有名词和物品名用术语表里的英文。
- 方向用 north/south/east/west/northeast/northwest/southeast/southwest/up/down/in/out。
- 元命令用 look/inventory/score/save/restore/again/wait/quit/yes/no。
- 玩家说“它/那个”时，结合最近对话解析成明确名词；不确定就 clarify。
- 不要编造游戏里没有的物品或出口。`;

  const user = `可用词汇：
${verbs}

参考术语：
${terms}

当前状态：
房间：${context.room || '未知'}
分数：${context.score}
步数：${context.turns}

最近对话：
${recent || '（无）'}

玩家输入：${utterance}`;

  const content = await chat(
    config,
    [
      { role: 'system', content: system },
      { role: 'user', content: user },
    ],
    320
  );
  const parsed = extractJson(content);
  const command = parsed.command ? normalizeCommand(String(parsed.command)) : null;
  const confidence = Number(parsed.confidence ?? 0.5);
  const clarify = parsed.clarify ? String(parsed.clarify) : null;
  if (command && !validateCommand(command, vocabulary)) {
    return {
      command: null,
      confidence: Math.min(confidence, 0.4),
      clarify: clarify || '我不确定这个词在游戏里怎么表达，可以换一种说法吗？',
      source: 'llm',
      warning: `模型命令未通过词表校验: ${command}`,
    };
  }
  return { command, confidence, clarify, source: 'llm' };
}

let llmCooldownUntil = 0;

export async function mapCommand(
  utterance: string,
  context: CommandContext,
  config: AppConfig,
  glossary: GlossaryEntry[],
  vocabulary: Set<string>
): Promise<CommandResult> {
  const rule = ruleBasedMap(utterance, glossary, vocabulary);
  if (!config.llm.enabled) return rule;
  if (rule.command && rule.confidence >= 0.85) return rule;
  if (Date.now() < llmCooldownUntil) {
    return { ...rule, warning: '本地模型未连接，已使用规则映射。' };
  }
  try {
    const llm = await llmMap(utterance, context, config, glossary, vocabulary);
    if (llm.command) {
      llmCooldownUntil = 0;
      return llm;
    }
    if (rule.command) return rule;
    return llm;
  } catch (error) {
    console.warn('LLM mapping failed:', (error as Error).message);
    llmCooldownUntil = Date.now() + 15000;
    return {
      ...rule,
      warning: '本地模型未连接，已使用规则映射。',
    };
  }
}

export async function testLlm(config: AppConfig): Promise<{ ok: boolean; message: string }> {
  try {
    const content = await chat(
      config,
      [{ role: 'user', content: '请只回复：OK' }],
      16
    );
    llmCooldownUntil = 0;
    return { ok: true, message: content.trim().slice(0, 200) || '(空响应)' };
  } catch (error) {
    return { ok: false, message: (error as Error).message };
  }
}

const translationCache = new Map<string, string>();

export async function llmTranslate(
  text: string,
  config: AppConfig,
  glossary: GlossaryEntry[]
): Promise<string | null> {
  if (!config.llm.enabled) return null;
  if (Date.now() < llmCooldownUntil) return null;
  const cached = translationCache.get(text);
  if (cached) return cached;
  const terms = glossary
    .filter((entry) => entry.type !== 'verb')
    .slice(0, 120)
    .map((entry) => `${entry.en}=${entry.zh}`)
    .join('; ');
  try {
    const content = await chat(
      config,
      [
        {
          role: 'system',
          content:
            '你是《Zork I》的资深游戏本地化译者。把英文翻译成简体中文：第二人称、现在时、简洁、冷幽默；不添加解释；保留换行和数字；只输出译文。',
        },
        {
          role: 'user',
          content: `参考术语：${terms}\n\n英文：${text}\n\n中文：`,
        },
      ],
      512
    );
    const result = content.trim();
    if (result) {
      translationCache.set(text, result);
      llmCooldownUntil = 0;
    }
    return result || null;
  } catch (error) {
    llmCooldownUntil = Date.now() + 15000;
    throw error;
  }
}
