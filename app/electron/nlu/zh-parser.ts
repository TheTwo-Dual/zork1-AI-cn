import type { CommandContext, CommandResult, GlossaryEntry } from '../llm';
import {
  ACTION_BY_NAME,
  ACTION_LEXICON,
  CONTEXT_ACTIONS,
  CONTENT_ACTIONS,
  DESTINATION_ACTIONS,
  INSTRUMENT_ACTIONS,
  INSTRUMENT_BEFORE_ACTIONS,
  INSTRUMENT_TARGET_ACTIONS,
  INTRANSITIVE_ACTIONS,
  INVENTORY_ACTIONS,
  SERIAL_DESTINATION_ACTIONS,
  TARGET_MARKER_ACTIONS,
  VERB_ZH,
} from './action-specs';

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
  ...ACTION_LEXICON,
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

function canGive(action: string): boolean {
  return ACTION_BY_NAME.get(action)?.canGive === true;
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
  const spec = ACTION_BY_NAME.get(action);
  if (!spec?.command) return thing ? `${action} ${thing}` : null;
  return spec.command({ thing, destination, tool, themeIsLamp: isLamp(theme) });
}

function serialCommand(
  action: string,
  theme: ChineseToken,
  target?: ChineseToken,
  instrument?: ChineseToken
): string | null {
  const spec = ACTION_BY_NAME.get(action);
  if (spec?.serial === 'destination') return commandFor(action, theme, target);
  if (spec?.serial === 'attack') {
    return commandFor('attack', target ?? theme, undefined, instrument);
  }
  return commandFor(action, theme);
}

function result(command: string | null, confidence = 0.9): CommandResult | null {
  if (!command) return null;
  return { command, confidence, clarify: null, source: 'rules' };
}

const CONTEXT_OBJECT_TYPES = new Set(['item', 'creature', 'proper']);
const SCENERY_OBJECT_TYPES = new Set(['scenery']);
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
  const sceneryFirst = ACTION_BY_NAME.get(action)?.sceneryFirst === true;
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
  if (TARGET_MARKER_ACTIONS.has(action) && targetMarkerTarget) {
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
    if (TARGET_MARKER_ACTIONS.has(secondAction) && targetMarkerTarget) {
      return result(commandFor('throw-at', theme, targetMarkerTarget));
    }
    return result(serialCommand(secondAction, theme, firstTheme(tokens, second.index + 1)));
  }
  const useIndex = findFunction(tokens, '用', verbIndex + 1);
  if (useIndex >= 0) {
    const instrument = firstTheme(tokens, useIndex + 1);
    if (instrument && INSTRUMENT_ACTIONS.has(action)) {
      return result(commandFor(action, theme, undefined, instrument));
    }
  }

  if (giveIndex >= 0 && canGive(action)) {
    return result(commandFor('give', theme, target));
  }
  if (DESTINATION_ACTIONS.has(action)) {
    const destination =
      ACTION_BY_NAME.get(action)?.placement
        ? placementTarget(tokens, theme, context, glossary, target)
        : target;
    return result(commandFor(action, theme, destination));
  }
  if (ACTION_BY_NAME.get(action)?.serial === 'attack') {
    return result(commandFor('attack', target ?? theme, undefined, instrument));
  }
  if (ACTION_BY_NAME.get(action)?.destroyTarget) {
    return result(commandFor('destroy', theme, undefined, instrument));
  }
  if (INSTRUMENT_TARGET_ACTIONS.has(action) && instrument) {
    return result(commandFor(action, theme, undefined, instrument));
  }
  if (source && canGive(action)) return result(commandFor('take', theme));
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
  if (!INSTRUMENT_ACTIONS.has(action)) return null;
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
  if (giveIndex >= 0 && canGive(verb.token.action!)) {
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
  if (!verb || !TARGET_MARKER_ACTIONS.has(verb.token.action!)) return null;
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
  if (TARGET_MARKER_ACTIONS.has(action) && markerBeforeIndex >= 0) {
    const target = firstThemeAfter(tokens, markerBeforeIndex);
    const theme = firstTheme(tokens, 0, markerBeforeIndex) ?? preTheme;
    if (theme && target) return result(commandFor('throw-at', theme, target));
  }
  const markerIndex = findTargetMarker(tokens, verb.index + 1);
  if (markerIndex >= 0 && TARGET_MARKER_ACTIONS.has(action)) {
    const theme = firstTheme(tokens, verb.index + 1, markerIndex) ?? preTheme;
    const target = firstTheme(tokens, markerIndex + 1);
    if (theme && target) return result(commandFor('throw-at', theme, target));
  }
  const useIndexBefore = findFunction(tokens, '用', 0, verb.index);
  if (useIndexBefore >= 0) {
    const target = firstTheme(tokens, 0, useIndexBefore);
    const instrument = firstTheme(tokens, useIndexBefore + 1, verb.index);
    if (target && instrument && INSTRUMENT_BEFORE_ACTIONS.has(action)) {
      return result(commandFor(action, target, undefined, instrument));
    }
  }
  const useIndex = findFunction(tokens, '用', verb.index + 1);
  if (useIndex >= 0) {
    const target = firstTheme(tokens, verb.index + 1, useIndex);
    const instrument = firstTheme(tokens, useIndex + 1);
    if (target && instrument && INSTRUMENT_BEFORE_ACTIONS.has(action)) {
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
      if (TARGET_MARKER_ACTIONS.has(secondAction) && targetMarkerTarget) {
        return result(commandFor('throw-at', theme, targetMarkerTarget));
      }
      return result(serialCommand(secondAction, theme, firstTheme(tokens, second.index + 1)));
    }
  }
  const giveIndex = findFunction(tokens, '给', verb.index + 1);
  if (giveIndex >= 0 && canGive(action)) {
    const theme = firstTheme(tokens, verb.index + 1, giveIndex) ?? preTheme;
    const recipient = firstTheme(tokens, giveIndex + 1);
    if (theme && recipient) return result(commandFor('give', theme, recipient));
  }
  const objects = ACTION_BY_NAME.get(action)?.nounObjects
    ? nouns(tokens, verb.index + 1)
    : themes(tokens, verb.index + 1);
  const content = contentTheme(tokens, verb.index + 1, tokens.length);
  if (content && CONTENT_ACTIONS.has(action)) {
    return result(commandFor(action, content));
  }
  if (objects.length === 0) {
    if (preTheme) {
      const destination =
        ACTION_BY_NAME.get(action)?.placement
          ? placementTarget(tokens, preTheme, context, glossary)
          : undefined;
      return result(commandFor(action, preTheme, destination));
    }
    if (hasReferent(tokens) && CONTEXT_ACTIONS.has(action)) {
      return contextualResult(action, context, glossary);
    }
    if (ACTION_BY_NAME.get(action)?.lookWhenEmpty) return result('look');
    if (ACTION_BY_NAME.get(action)?.noObjectCommand) return result(commandFor(action));
    if (CONTEXT_ACTIONS.has(action) && !hasUnknown && !INTRANSITIVE_ACTIONS.has(action)) {
      return contextualResult(action, context, glossary);
    }
    return INTRANSITIVE_ACTIONS.has(action)
      ? result(commandFor(action) ?? action)
      : null;
  }
  if (objects.length === 1) {
    if (SERIAL_DESTINATION_ACTIONS.has(action)) {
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
        ACTION_BY_NAME.get(action)?.placement
          ? placementTarget(tokens, objects[0], context, glossary, target)
          : target;
      return result(commandFor(action, objects[0], destination));
    }
    if (preTheme && INSTRUMENT_ACTIONS.has(action)) {
      return result(commandFor(action, objects[0], undefined, preTheme));
    }
    return result(commandFor(action, objects[0]));
  }
  if (SERIAL_DESTINATION_ACTIONS.has(action)) {
    return result(commandFor(action, preTheme ?? objects[0], objects[preTheme ? 0 : 1]));
  }
  return multipleObjectsClarify(action, objects, glossary);
}

function parseChineseRaw(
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
    (!verbInfo || ACTION_BY_NAME.get(verbInfo.token.action!)?.lookWhenEmpty)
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

function inventoryWeapon(context?: CommandContext): string | null {
  const items = context?.inventory ?? [];
  return (
    items.find((item) =>
      /(?:^|\s)(?:sword|axe|knife|dagger|mace|sceptre|staff)$/i.test(item)
    ) ?? null
  );
}

function applyInventoryDefaults(
  result: CommandResult | null,
  context?: CommandContext
): CommandResult | null {
  if (!result?.command || !/^attack\s+.+$/i.test(result.command)) return result;
  if (/\swith\s+/i.test(result.command)) return result;
  const weapon = inventoryWeapon(context);
  return weapon ? { ...result, command: `${result.command} with ${weapon}` } : result;
}

export function parseChinese(
  utterance: string,
  glossary: GlossaryEntry[],
  context?: CommandContext
): CommandResult | null {
  return applyInventoryDefaults(parseChineseRaw(utterance, glossary, context), context);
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
