export const SHORTCUT_ACTIONS = [
  'map',
  'inventory',
  'save',
  'restore',
  'settings',
  'help',
  'diagnostics',
] as const;

export type ShortcutAction = (typeof SHORTCUT_ACTIONS)[number];
export type ShortcutMap = Record<ShortcutAction, string>;

export const DEFAULT_SHORTCUTS: ShortcutMap = {
  map: 'Mod+M',
  inventory: 'Mod+I',
  save: 'Mod+S',
  restore: 'Mod+O',
  settings: 'Mod+,',
  help: 'Mod+/',
  diagnostics: 'Mod+Shift+D',
};

export const SHORTCUT_ITEMS: ReadonlyArray<{
  action: ShortcutAction;
  label: string;
  description: string;
}> = [
  { action: 'map', label: '地图', description: '打开或关闭地图' },
  { action: 'inventory', label: '物品栏', description: '打开或关闭物品栏' },
  { action: 'save', label: '存档', description: '打开或关闭存档面板' },
  { action: 'restore', label: '读档', description: '打开或关闭读档面板' },
  { action: 'settings', label: '设置', description: '打开或关闭设置' },
  { action: 'help', label: '帮助', description: '打开或关闭帮助' },
  { action: 'diagnostics', label: '解析诊断', description: '打开或关闭解析诊断' },
];

export const SHORTCUT_LABELS = Object.fromEntries(
  SHORTCUT_ITEMS.map((item) => [item.action, item.label])
) as Record<ShortcutAction, string>;

export const FIXED_SHORTCUTS = [
  ['↑ / ↓', '历史命令'],
  ['Tab', '补全命令'],
  ['Esc', '关闭面板'],
] as const;

export interface ShortcutKeyEvent {
  key: string;
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
  shiftKey: boolean;
}

const MODIFIER_ALIASES: Record<string, string> = {
  mod: 'Mod',
  ctrl: 'Ctrl',
  control: 'Ctrl',
  cmd: 'Meta',
  command: 'Meta',
  meta: 'Meta',
  alt: 'Alt',
  option: 'Alt',
  opt: 'Alt',
  shift: 'Shift',
};

const NAMED_KEYS: Record<string, string> = {
  ' ': 'Space',
  spacebar: 'Space',
  escape: 'Escape',
  esc: 'Escape',
  enter: 'Enter',
  return: 'Enter',
  tab: 'Tab',
  backspace: 'Backspace',
  delete: 'Delete',
  insert: 'Insert',
  home: 'Home',
  end: 'End',
  pageup: 'PageUp',
  pagedown: 'PageDown',
  arrowup: 'ArrowUp',
  arrowdown: 'ArrowDown',
  arrowleft: 'ArrowLeft',
  arrowright: 'ArrowRight',
};

const MODIFIER_ORDER = ['Mod', 'Ctrl', 'Meta', 'Alt', 'Shift'];

function normalizeKey(raw: string): string | null {
  const value = raw.trim();
  if (!value) return null;
  const named = NAMED_KEYS[value.toLowerCase()];
  if (named) return named;
  if (/^F(?:[1-9]|1[0-2])$/i.test(value)) return value.toUpperCase();
  if (value.length === 1) return value.toUpperCase();
  return null;
}

export function normalizeShortcut(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const parts = value
    .split('+')
    .map((part) => part.trim())
    .filter(Boolean);
  if (!parts.length) return null;
  const key = normalizeKey(parts.at(-1)!);
  if (!key) return null;
  const modifiers = new Set<string>();
  for (const part of parts.slice(0, -1)) {
    const modifier = MODIFIER_ALIASES[part.toLowerCase()];
    if (!modifier) return null;
    modifiers.add(modifier);
  }
  return [...MODIFIER_ORDER.filter((modifier) => modifiers.has(modifier)), key].join('+');
}

export function shortcutFromKeyboardEvent(event: ShortcutKeyEvent): string | null {
  if (['Control', 'Meta', 'Alt', 'Shift'].includes(event.key)) return null;
  const key = normalizeKey(event.key);
  if (!key) return null;
  const modifiers: string[] = [];
  if (event.ctrlKey || event.metaKey) modifiers.push('Mod');
  if (event.altKey) modifiers.push('Alt');
  if (event.shiftKey) modifiers.push('Shift');
  return normalizeShortcut([...modifiers, key].join('+'));
}

export function shortcutMatches(event: ShortcutKeyEvent, shortcut: string): boolean {
  const normalized = normalizeShortcut(shortcut);
  if (!normalized) return false;
  const parts = normalized.split('+');
  const key = parts.pop()!;
  const modifiers = new Set(parts);
  const wantsMod = modifiers.has('Mod');
  const wantsCtrl = modifiers.has('Ctrl');
  const wantsMeta = modifiers.has('Meta');
  if (wantsMod) {
    if (!event.ctrlKey && !event.metaKey) return false;
  } else if (event.ctrlKey !== wantsCtrl || event.metaKey !== wantsMeta) {
    return false;
  }
  if (event.altKey !== modifiers.has('Alt')) return false;
  if (event.shiftKey !== modifiers.has('Shift')) return false;
  return normalizeKey(event.key) === key;
}

export function formatShortcut(
  shortcut: string,
  platform = typeof navigator !== 'undefined' ? navigator.platform : ''
): string {
  const mac = /mac|iphone|ipad/i.test(platform);
  return shortcut
    .split('+')
    .map((part) => {
      if (part === 'Mod') return mac ? '⌘' : 'Ctrl';
      if (part === 'Meta') return mac ? '⌘' : 'Meta';
      if (part === 'Alt') return mac ? '⌥' : 'Alt';
      if (part === 'Shift') return mac ? '⇧' : 'Shift';
      return part;
    })
    .join(' + ');
}
