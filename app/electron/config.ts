import fs from 'node:fs';
import path from 'node:path';
import { app, safeStorage } from 'electron';
import type { ModelEndpoint, NluBackend, NluConfig } from './nlu/types';
import {
  DEFAULT_SHORTCUTS,
  SHORTCUT_ACTIONS,
  normalizeShortcut,
  type ShortcutMap,
} from '../shared/shortcuts';

export interface LlmConfig {
  enabled: boolean;
  baseUrl: string;
  model: string;
  modelPath: string;
  apiKey: string;
  temperature: number;
  timeoutMs: number;
}

export interface TranslationConfig {
  mode: 'tm' | 'tm+llm' | 'off';
  showOriginal: boolean;
}

export const RELEASE_VERSION = '2.6.15.0';

export type ThemeMode = 'dark' | 'light';

export interface UiConfig {
  fontSize: number;
  theme: ThemeMode;
  autoSaveOnQuit: boolean;
  shortcuts: ShortcutMap;
}

export interface AppConfig {
  llm: LlmConfig;
  nlu: NluConfig;
  translation: TranslationConfig;
  ui: UiConfig;
}

const DEFAULT_NLU: NluConfig = {
  backend: 'rules',
  local: {
    enabled: false,
    baseUrl: 'http://127.0.0.1:8080/v1',
    model: 'qwen3-0.6b',
    modelPath: '',
    apiKey: '',
    temperature: 0.1,
    timeoutMs: 12000,
  },
  cloud: {
    enabled: false,
    baseUrl: 'https://api.openai.com/v1',
    model: 'gpt-4o-mini',
    modelPath: '',
    apiKey: '',
    temperature: 0.2,
    timeoutMs: 30000,
  },
  freeChat: false,
  maxTokens: 512,
};

export const DEFAULT_CONFIG: AppConfig = {
  llm: {
    enabled: true,
    baseUrl: 'http://127.0.0.1:11434/v1',
    model: 'qwen2.5:7b-instruct',
    modelPath: '',
    apiKey: '',
    temperature: 0.2,
    timeoutMs: 60000,
  },
  nlu: DEFAULT_NLU,
  translation: {
    mode: 'tm',
    showOriginal: false,
  },
  ui: {
    fontSize: 16,
    theme: 'dark',
    autoSaveOnQuit: true,
    shortcuts: DEFAULT_SHORTCUTS,
  },
};

const SECRET_PREFIX = 'enc:v1:';
let cached: AppConfig | null = null;

function configPath() {
  return path.join(app.getPath('userData'), 'config.json');
}

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function text(value: unknown, fallback: string, maxLength = 2048) {
  return typeof value === 'string' ? value.slice(0, maxLength) : fallback;
}

function flag(value: unknown, fallback: boolean) {
  return typeof value === 'boolean' ? value : fallback;
}

function numberIn(value: unknown, fallback: number, min: number, max: number) {
  const parsed = typeof value === 'number' && Number.isFinite(value) ? value : fallback;
  return Math.min(max, Math.max(min, parsed));
}

function oneOf<T extends string>(value: unknown, options: readonly T[], fallback: T): T {
  return typeof value === 'string' && options.includes(value as T) ? (value as T) : fallback;
}

function endpoint(value: unknown, fallback: ModelEndpoint): ModelEndpoint {
  const raw = record(value);
  return {
    enabled: flag(raw.enabled, fallback.enabled),
    baseUrl: text(raw.baseUrl, fallback.baseUrl).trim(),
    model: text(raw.model, fallback.model, 200).trim(),
    modelPath: text(raw.modelPath, fallback.modelPath, 4096).trim(),
    apiKey: text(raw.apiKey, fallback.apiKey, 8192),
    temperature: numberIn(raw.temperature, fallback.temperature, 0, 2),
    timeoutMs: numberIn(raw.timeoutMs, fallback.timeoutMs, 1000, 120000),
  };
}

export function normalizeConfig(value: unknown): AppConfig {
  const raw = record(value);
  const llm = record(raw.llm);
  const nlu = record(raw.nlu);
  const translation = record(raw.translation);
  const ui = record(raw.ui);

  return {
    llm: {
      enabled: flag(llm.enabled, DEFAULT_CONFIG.llm.enabled),
      baseUrl: text(llm.baseUrl, DEFAULT_CONFIG.llm.baseUrl).trim(),
      model: text(llm.model, DEFAULT_CONFIG.llm.model, 200).trim(),
      modelPath: text(llm.modelPath, DEFAULT_CONFIG.llm.modelPath, 4096).trim(),
      apiKey: text(llm.apiKey, DEFAULT_CONFIG.llm.apiKey, 8192),
      temperature: numberIn(llm.temperature, DEFAULT_CONFIG.llm.temperature, 0, 2),
      timeoutMs: numberIn(llm.timeoutMs, DEFAULT_CONFIG.llm.timeoutMs, 1000, 120000),
    },
    nlu: {
      backend: oneOf<NluBackend>(nlu.backend, ['rules', 'local', 'cloud'], DEFAULT_NLU.backend),
      local: endpoint(nlu.local, DEFAULT_NLU.local),
      cloud: endpoint(nlu.cloud, DEFAULT_NLU.cloud),
      freeChat: flag(nlu.freeChat, DEFAULT_NLU.freeChat),
      maxTokens: numberIn(nlu.maxTokens, DEFAULT_NLU.maxTokens, 64, 4096),
    },
    translation: {
      mode: oneOf(translation.mode, ['tm', 'tm+llm', 'off'] as const, DEFAULT_CONFIG.translation.mode),
      showOriginal: flag(translation.showOriginal, DEFAULT_CONFIG.translation.showOriginal),
    },
    ui: {
      fontSize: numberIn(ui.fontSize, DEFAULT_CONFIG.ui.fontSize, 12, 24),
      theme: oneOf(ui.theme, ['dark', 'light'] as const, DEFAULT_CONFIG.ui.theme),
      autoSaveOnQuit: flag(ui.autoSaveOnQuit, DEFAULT_CONFIG.ui.autoSaveOnQuit),
      shortcuts: Object.fromEntries(
        SHORTCUT_ACTIONS.map((action) => [
          action,
          normalizeShortcut(record(ui.shortcuts)[action]) ?? DEFAULT_SHORTCUTS[action],
        ])
      ) as ShortcutMap,
    },
  };
}

async function encryptSecret(value: string) {
  if (!value || value.startsWith(SECRET_PREFIX)) return value;
  try {
    if (!(await safeStorage.isAsyncEncryptionAvailable())) return value;
    return `${SECRET_PREFIX}${(await safeStorage.encryptStringAsync(value)).toString('base64')}`;
  } catch {
    return value;
  }
}

async function decryptSecret(value: string) {
  if (!value.startsWith(SECRET_PREFIX)) return value;
  try {
    if (!(await safeStorage.isAsyncEncryptionAvailable())) return '';
    const decrypted = await safeStorage.decryptStringAsync(
      Buffer.from(value.slice(SECRET_PREFIX.length), 'base64')
    );
    return decrypted.result;
  } catch {
    return '';
  }
}

export async function loadConfig(): Promise<AppConfig> {
  if (cached) return cached;
  try {
    const parsed = normalizeConfig(JSON.parse(fs.readFileSync(configPath(), 'utf8')));
    parsed.llm.apiKey = await decryptSecret(parsed.llm.apiKey);
    parsed.nlu.local.apiKey = await decryptSecret(parsed.nlu.local.apiKey);
    parsed.nlu.cloud.apiKey = await decryptSecret(parsed.nlu.cloud.apiKey);
    cached = parsed;
  } catch {
    cached = structuredClone(DEFAULT_CONFIG);
  }
  return cached;
}

export async function saveConfig(next: unknown): Promise<AppConfig> {
  cached = normalizeConfig(next);
  const disk = structuredClone(cached);
  disk.llm.apiKey = await encryptSecret(disk.llm.apiKey);
  disk.nlu.local.apiKey = await encryptSecret(disk.nlu.local.apiKey);
  disk.nlu.cloud.apiKey = await encryptSecret(disk.nlu.cloud.apiKey);
  fs.mkdirSync(path.dirname(configPath()), { recursive: true });
  const temporary = `${configPath()}.tmp`;
  fs.writeFileSync(temporary, JSON.stringify(disk, null, 2), 'utf8');
  fs.renameSync(temporary, configPath());
  return cached;
}
