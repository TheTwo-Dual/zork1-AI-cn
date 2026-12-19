import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const APP_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const CONFIG_PATH = process.env.AI_CONFIG || path.join(APP_DIR, 'ai-config.json');

export const DEFAULTS = {
  gameExe: '',
  llmBaseUrl: 'https://api.openai.com/v1',
  llmModel: 'gpt-4o-mini',
  llmApiKey: '',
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
  return {
    ...DEFAULTS,
    ...loaded,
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
  writeFileSync(CONFIG_PATH, `${JSON.stringify(config, null, 2)}\n`);
}
