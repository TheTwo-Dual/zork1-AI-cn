export interface GameLine {
  style: string;
  text: string;
  original?: string;
  translated?: boolean;
}

export interface GameSnapshot {
  reset: boolean;
  lines: GameLine[];
  status: string;
  room: string;
  score: number;
  turns: number;
  input: { id: number; gen: number; maxlen: number } | null;
  special: { type: string; filetype: string; filemode: string; gameid: string } | null;
  exited: boolean;
}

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

export interface AppConfig {
  llm: LlmConfig;
  translation: TranslationConfig;
  ui: { fontSize: number };
}

export interface CommandResponse {
  ok: boolean;
  command?: string;
  confidence?: number;
  source?: 'llm' | 'rules';
  clarify?: string | null;
  warning?: string;
}

export interface StartResponse {
  ok: boolean;
  story: string;
  tmSize: number;
  glossarySize: number;
  vocabSize: number;
}

export interface Api {
  startGame(): Promise<StartResponse>;
  restartGame(): Promise<{ ok: boolean; error?: string }>;
  sendCommand(utterance: string): Promise<CommandResponse>;
  getConfig(): Promise<AppConfig>;
  setConfig(config: AppConfig): Promise<AppConfig>;
  testLlm(): Promise<{ ok: boolean; message: string }>;
  relaunchApp(): Promise<void>;
  reloadTranslation(): Promise<{ tmSize: number }>;
  translateTerm(term: string): Promise<string>;
  onSnapshot(handler: (snapshot: GameSnapshot) => void): void;
  offSnapshot(): void;
  onError(handler: (message: string) => void): void;
  offError(): void;
}

declare global {
  interface Window {
    api: Api;
  }
}
