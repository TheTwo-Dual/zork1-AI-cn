import fs from 'node:fs';
import path from 'node:path';
import { app } from 'electron';
import type { NluConfig } from './nlu/types';

export interface LlmConfig {
  enabled: boolean;
  baseUrl: string;
  model: string;
  apiKey: string;
  temperature: number;
  timeoutMs: number;
}

export interface TranslationConfig {
  mode: 'tm' | 'tm+llm' | 'off';
  showOriginal: boolean;
}

export type ThemeMode = 'dark' | 'light';

export interface UiConfig {
  fontSize: number;
  theme: ThemeMode;
}

export interface AppConfig {
  llm: LlmConfig;
  nlu: NluConfig;
  translation: TranslationConfig;
  ui: UiConfig;
}

const DEFAULT_NLU: NluConfig = {
  backend: 'local',
  local: {
    enabled: true,
    baseUrl: 'http://127.0.0.1:8080/v1',
    model: 'qwen3-0.6b',
    apiKey: '',
    temperature: 0.1,
    timeoutMs: 12000,
  },
  cloud: {
    enabled: false,
    baseUrl: 'https://api.openai.com/v1',
    model: 'gpt-4o-mini',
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
  },
};

let cached: AppConfig | null = null;

function configPath() {
  return path.join(app.getPath('userData'), 'config.json');
}

export function loadConfig(): AppConfig {
  if (cached) return cached;
  try {
    const raw = JSON.parse(fs.readFileSync(configPath(), 'utf8'));
    cached = {
      llm: { ...DEFAULT_CONFIG.llm, ...(raw.llm || {}) },
      nlu: {
        ...DEFAULT_NLU,
        ...(raw.nlu || {}),
        local: { ...DEFAULT_NLU.local, ...(raw.nlu?.local || {}) },
        cloud: { ...DEFAULT_NLU.cloud, ...(raw.nlu?.cloud || {}) },
      },
      translation: { ...DEFAULT_CONFIG.translation, ...(raw.translation || {}) },
      ui: { ...DEFAULT_CONFIG.ui, ...(raw.ui || {}) },
    };
  } catch {
    cached = structuredClone(DEFAULT_CONFIG);
  }
  return cached;
}

export function saveConfig(next: AppConfig): AppConfig {
  cached = {
    llm: { ...DEFAULT_CONFIG.llm, ...(next.llm || {}) },
    nlu: {
      ...DEFAULT_NLU,
      ...(next.nlu || {}),
      local: { ...DEFAULT_NLU.local, ...(next.nlu?.local || {}) },
      cloud: { ...DEFAULT_NLU.cloud, ...(next.nlu?.cloud || {}) },
    },
    translation: { ...DEFAULT_CONFIG.translation, ...(next.translation || {}) },
    ui: { ...DEFAULT_CONFIG.ui, ...(next.ui || {}) },
  };
  fs.mkdirSync(path.dirname(configPath()), { recursive: true });
  fs.writeFileSync(configPath(), JSON.stringify(cached, null, 2), 'utf8');
  return cached;
}
