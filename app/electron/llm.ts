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
  visible?: string[];
  visibleLabels?: string[];
  scenery?: string[];
  sceneryLabels?: string[];
  inventory?: string[];
  inventoryLabels?: string[];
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

  const parsed = parseChinese(text, glossary, context);
  if (parsed && (!parsed.command || validateCommand(parsed.command, vocabulary))) {
    return parsed;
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
可见物品：${context.visible?.join('、') || '（未识别）'}
场景事物：${context.scenery?.join('、') || '（未识别）'}
随身物品：${context.inventory?.join('、') || '（未查看）'}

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
