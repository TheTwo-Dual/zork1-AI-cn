import type { PendingCommand } from '../llm';

export type NluBackend = 'rules' | 'local' | 'cloud';
export type NluSource = NluBackend;
export type NluState = 'rules' | 'warming' | 'ready' | 'unavailable';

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
  backend: NluBackend;
  local: ModelEndpoint;
  cloud: ModelEndpoint;
  freeChat: boolean;
  maxTokens: number;
}

export interface NluContext {
  room: string;
  score: number;
  turns: number;
  recent: Array<{ zh: string; en: string; result?: string }>;
  observation?: string;
  visible?: string[];
  scenery?: string[];
  inventory?: string[];
  pending?: PendingCommand | null;
}

export interface NluStatus {
  backend: NluBackend;
  label: string;
  model: string;
  freeChat: boolean;
  state: NluState;
  detail: string;
}

export interface NluResult {
  command: string | null;
  confidence: number;
  clarify: string | null;
  source: NluSource;
  warning?: string;
  pending?: PendingCommand | null;
}

export interface ChatResult {
  reply: string;
  source: NluSource;
  warning?: string;
}

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}
