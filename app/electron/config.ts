import fs from 'node:fs';
import path from 'node:path';
import { app } from 'electron';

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

export interface UiConfig {
  fontSize: number;
}

export interface AppConfig {
  llm: LlmConfig;
  translation: TranslationConfig;
  ui: UiConfig;
}

export const DEFAULT_CONFIG: AppConfig = {
  llm: {
    enabled: true,
    baseUrl: 'http://127.0.0.1:11434/v1',
    model: 'qwen2.5:7b-instruct',
    apiKey: '',
    temperature: 0.2,
    timeoutMs: 60000,
  },
  translation: {
    mode: 'tm',
    showOriginal: false,
  },
  ui: {
    fontSize: 16,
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
    translation: { ...DEFAULT_CONFIG.translation, ...(next.translation || {}) },
    ui: { ...DEFAULT_CONFIG.ui, ...(next.ui || {}) },
  };
  fs.mkdirSync(path.dirname(configPath()), { recursive: true });
  fs.writeFileSync(configPath(), JSON.stringify(cached, null, 2), 'utf8');
  return cached;
}
