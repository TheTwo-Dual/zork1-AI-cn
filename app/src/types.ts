import type { ShortcutMap } from '../shared/shortcuts';

export interface GameLine {
  style: string;
  text: string;
  original?: string;
  translated?: boolean;
}

export interface SpecialRequest {
  type: string;
  filetype: string;
  filemode: string;
  gameid: string;
}

export interface GameSnapshot {
  reset: boolean;
  lines: GameLine[];
  status: string;
  room: string;
  roomOriginal?: string;
  roomObject?: number;
  score: number;
  turns: number;
  input: { id: number; gen: number; maxlen: number } | null;
  special: SpecialRequest | null;
  exited: boolean;
}

export interface InventoryItem {
  id: string;
  name: string;
  original: string;
  description: string;
  note?: string;
}

export interface InventoryResponse {
  ok: boolean;
  items: InventoryItem[];
  message?: string;
  error?: string;
}

export interface SaveSlot {
  id: string;
  name: string;
  createdAt: string;
  updatedAt: string;
  room: string;
  score: number;
  turns: number;
  summary: string;
}

export type SpecialResponse =
  | { action: 'save'; name: string; slotId?: string }
  | { action: 'restore'; slotId: string }
  | { action: 'cancel' };

export interface LlmConfig {
  enabled: boolean;
  baseUrl: string;
  model: string;
  modelPath: string;
  apiKey: string;
  temperature: number;
  timeoutMs: number;
}

export interface ModelEndpoint {
  enabled: boolean;
  baseUrl: string;
  model: string;
  modelPath: string;
  apiKey: string;
  temperature: number;
  timeoutMs: number;
}

export interface NluConfig {
  backend: 'rules' | 'local' | 'cloud';
  local: ModelEndpoint;
  cloud: ModelEndpoint;
  freeChat: boolean;
  maxTokens: number;
}

export interface TranslationConfig {
  mode: 'tm' | 'tm+llm' | 'off';
  showOriginal: boolean;
}

export interface AppConfig {
  llm: LlmConfig;
  nlu: NluConfig;
  translation: TranslationConfig;
  ui: {
    fontSize: number;
    theme: 'dark' | 'light';
    autoSaveOnQuit: boolean;
    shortcuts: ShortcutMap;
  };
}

export interface ModelImportResponse {
  ok: boolean;
  path?: string;
  name?: string;
  size?: number;
  canceled?: boolean;
  error?: string;
}

export interface ModelRuntimeStatus {
  state: 'idle' | 'starting' | 'ready' | 'error';
  detail: string;
  modelPath: string;
  modelName: string;
  baseUrl: string;
}

export interface DiagnosticsToken {
  text: string;
  kind: string;
  action?: string;
  entry?: { zh: string; en: string; type: string; note: string };
}

export interface DiagnosticsResult {
  command: string | null;
  confidence: number;
  clarify: string | null;
  source: 'rules' | 'llm' | string;
  pending?: { verb: string; candidates: string[] } | null;
}

export interface DiagnosticsContext {
  room: string;
  score: number;
  turns: number;
  recent: Array<{ zh: string; en: string; result?: string }>;
  visible?: string[];
  visibleLabels?: string[];
  scenery?: string[];
  sceneryLabels?: string[];
  inventory?: string[];
  inventoryLabels?: string[];
  observation?: string;
  pending?: { verb: string; candidates: string[] } | null;
}

export interface CommandDiagnostics {
  utterance: string;
  tokens: DiagnosticsToken[];
  rule: DiagnosticsResult | null;
  context: DiagnosticsContext;
}

export interface DiagnosticsFinal {
  command?: string | null;
  source?: string;
  confidence?: number;
  clarify?: string | null;
}

export interface DiagnoseResponse {
  ok: boolean;
  diagnostics?: CommandDiagnostics;
  error?: string;
}

export interface CommandResponse {
  ok: boolean;
  command?: string;
  confidence?: number;
  source?: 'rules' | 'local' | 'cloud' | 'llm';
  clarify?: string | null;
  warning?: string;
  diagnostics?: CommandDiagnostics;
}

export interface ChatResponse {
  reply: string;
  source: 'rules' | 'local' | 'cloud';
  warning?: string;
}

export interface NluStatus {
  backend: 'rules' | 'local' | 'cloud';
  label: string;
  model: string;
  freeChat: boolean;
  state: 'rules' | 'warming' | 'ready' | 'unavailable';
  detail: string;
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
  diagnoseCommand(utterance: string): Promise<DiagnoseResponse>;
  nluChat(
    utterance: string,
    history: Array<{ role: 'user' | 'assistant'; content: string }>
  ): Promise<ChatResponse>;
  getConfig(): Promise<AppConfig>;
  setConfig(config: AppConfig): Promise<AppConfig>;
  importModel(): Promise<ModelImportResponse>;
  modelStatus(): Promise<ModelRuntimeStatus>;
  testLlm(): Promise<{ ok: boolean; message: string }>;
  testNlu(): Promise<{ ok: boolean; message: string }>;
  nluStatus(): Promise<NluStatus>;
  inventory(): Promise<InventoryResponse>;
  listSaves(): Promise<SaveSlot[]>;
  respondSpecial(response: SpecialResponse): Promise<{ ok: boolean; error?: string }>;
  deleteSave(slotId: string): Promise<{ ok: boolean; error?: string }>;
  onNluStatus(handler: (status: NluStatus) => void): void;
  offNluStatus(): void;
  relaunchApp(): Promise<void>;
  appVersion(): Promise<string>;
  openReleases(): Promise<void>;
  quitApp(): Promise<void>;
  openAiConsole(): Promise<{ ok: boolean; error?: string }>;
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
