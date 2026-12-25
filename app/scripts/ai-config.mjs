import { chmodSync, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const APP_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const CONFIG_PATH = process.env.AI_CONFIG || path.join(APP_DIR, 'ai-config.json');
export const PROMPT_PATH = path.join(APP_DIR, 'prompts', 'zork-player.txt');

export function defaultPrompt() {
  try {
    return readFileSync(PROMPT_PATH, 'utf8');
  } catch {
    return '';
  }
}

export function findPortableGames() {
  const roots = [
    APP_DIR,
    path.dirname(APP_DIR),
    process.cwd(),
    path.dirname(process.execPath),
    process.env.APPIMAGE && path.dirname(process.env.APPIMAGE),
  ].filter(Boolean);
  const gameNames =
    process.platform === 'win32'
      ? ['Zork I 中文版.exe']
      : ['zork1-cn-desktop', 'Zork I 中文版'];
  const found = [];
  for (const root of new Set(roots)) {
    for (const gameName of gameNames) {
      const direct = path.join(root, gameName);
      if (existsSync(direct)) found.push(direct);
      for (const unpackedDir of ['win-unpacked', 'linux-unpacked']) {
        const unpacked = path.join(root, unpackedDir, gameName);
        if (existsSync(unpacked)) found.push(unpacked);
      }
    }
    try {
      for (const name of readdirSync(root)) {
        if (/^Zork-I-CN-.*Windows-x64-Portable$/i.test(name)) {
          const exe = path.join(root, name, 'Zork I 中文版.exe');
          if (existsSync(exe)) found.push(exe);
        }
        if (/^Zork-I-CN-.*Windows-x64-Portable\.exe$/i.test(name)) {
          found.push(path.join(root, name));
        }
        if (/^Zork-I-CN-.*\.AppImage$/i.test(name)) {
          found.push(path.join(root, name));
        }
      }
    } catch {
      // Ignore unreadable folders and keep looking.
    }
  }
  return [...new Set(found)];
}

export function detectGame() {
  const candidates = [
    process.env.GAME_EXE,
    ...findPortableGames(),
    path.join(APP_DIR, 'Zork I 中文版.exe'),
    path.join(path.dirname(APP_DIR), 'Zork I 中文版.exe'),
    path.join(path.dirname(APP_DIR), 'win-unpacked', 'Zork I 中文版.exe'),
    path.join(path.dirname(APP_DIR), 'zork1-cn-desktop'),
    path.join(path.dirname(path.dirname(APP_DIR)), 'Zork I 中文版.exe'),
    path.join(path.dirname(path.dirname(APP_DIR)), 'zork1-cn-desktop'),
    path.join(APP_DIR, 'release', 'win-unpacked', 'Zork I 中文版.exe'),
    path.join(APP_DIR, 'release', 'Zork-I-CN-v3.0.1.0.exe'),
    path.join(APP_DIR, 'release', 'Zork-I-CN-v3.0.1.0.AppImage'),
    process.env.LOCALAPPDATA &&
      path.join(process.env.LOCALAPPDATA, 'Programs', 'zork1-cn-desktop', 'Zork I 中文版.exe'),
  ].filter(Boolean);
  return candidates.find((candidate) => existsSync(candidate)) || '';
}

export const DEFAULTS = {
  gameExe: '',
  llmBaseUrl: 'https://api.openai.com/v1',
  llmModel: 'gpt-4o-mini',
  llmApiKey: '',
  systemPrompt: '',
  spectate: true,
  stepDelayMs: 2000,
  maxSteps: 200,
  goalScore: 350,
  enableTools: true,
  showReasoning: true,
  reasoningEffort: 'off',
  thinkingBudget: 0,
  maxTokens: 0,
  llmTimeoutMs: 120000,
  llmRetries: 2,
  maxModelFailures: 5,
  maxStateChars: 4000,
  maxToolChars: 3000,
  maxHistoryMessages: 12,
  maxHistoryChars: 6000,
  maxHistoryCommands: 12,
  llmPreflight: true,
  cdpPort: 9222,
  apiPort: 8787,
};

export function loadConfig() {
  if (!existsSync(CONFIG_PATH)) return null;
  const loaded = JSON.parse(readFileSync(CONFIG_PATH, 'utf8'));
  const legacyApiKey =
    typeof loaded.llmApiKey === 'string' && !loaded.llmApiKey.startsWith('enc:v1:')
      ? loaded.llmApiKey
      : '';
  return {
    ...DEFAULTS,
    ...loaded,
    llmApiKey: process.env.AI_LLM_API_KEY || process.env.LLM_API_KEY || legacyApiKey,
    enableTools: !/^(0|false|no|off)$/i.test(String(loaded.enableTools ?? DEFAULTS.enableTools)),
    showReasoning: !/^(0|false|no|off)$/i.test(
      String(loaded.showReasoning ?? DEFAULTS.showReasoning)
    ),
    reasoningEffort: ['low', 'medium', 'high'].includes(
      String(loaded.reasoningEffort || '').toLowerCase()
    )
      ? String(loaded.reasoningEffort).toLowerCase()
      : 'off',
    thinkingBudget: Math.max(0, Number(loaded.thinkingBudget || 0)),
    maxTokens: Math.max(0, Number(loaded.maxTokens || 0)),
    llmTimeoutMs: Math.max(5000, Number(loaded.llmTimeoutMs || DEFAULTS.llmTimeoutMs)),
    llmRetries: Math.max(0, Number(loaded.llmRetries ?? DEFAULTS.llmRetries)),
    maxModelFailures: Math.max(
      1,
      Number(loaded.maxModelFailures || DEFAULTS.maxModelFailures)
    ),
    maxStateChars: Math.max(1000, Number(loaded.maxStateChars || DEFAULTS.maxStateChars)),
    maxToolChars: Math.max(500, Number(loaded.maxToolChars || DEFAULTS.maxToolChars)),
    maxHistoryMessages: Math.max(
      0,
      Number(loaded.maxHistoryMessages ?? DEFAULTS.maxHistoryMessages)
    ),
    maxHistoryChars: Math.max(0, Number(loaded.maxHistoryChars ?? DEFAULTS.maxHistoryChars)),
    maxHistoryCommands: Math.max(
      1,
      Number(loaded.maxHistoryCommands || DEFAULTS.maxHistoryCommands)
    ),
    llmPreflight: !/^(0|false|no|off)$/i.test(
      String(loaded.llmPreflight ?? DEFAULTS.llmPreflight)
    ),
  };
}

export function saveConfig(config) {
  const disk = { ...config };
  delete disk.llmApiKey;
  delete disk.llmApiKeyEnc;
  mkdirSync(path.dirname(CONFIG_PATH), { recursive: true });
  const temporary = `${CONFIG_PATH}.tmp`;
  writeFileSync(temporary, `${JSON.stringify(disk, null, 2)}\n`, { mode: 0o600 });
  try {
    chmodSync(temporary, 0o600);
  } catch {
    // Windows does not enforce POSIX modes.
  }
  renameSync(temporary, CONFIG_PATH);
}
