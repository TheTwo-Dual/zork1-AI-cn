import {
  ruleBasedMap,
  validateCommand,
  type GlossaryEntry,
} from '../llm';
import { OpenAICompatibleClient } from './client';
import { commandMessages, chatMessages } from './prompt';
import { parseChatResponse, parseCommandResponse } from './parser';
import type {
  ChatResult,
  ModelEndpoint,
  NluConfig,
  NluContext,
  NluResult,
  NluSource,
  NluState,
  NluStatus,
} from './types';

interface ResolvedEndpoint {
  source: Exclude<NluSource, 'rules'>;
  label: string;
  endpoint: ModelEndpoint;
  client: OpenAICompatibleClient;
}

function resolveEndpoint(config: NluConfig): ResolvedEndpoint | null {
  if (config.backend === 'local' && config.local.enabled) {
    return {
      source: 'local',
      label: '本地模型',
      endpoint: config.local,
      client: new OpenAICompatibleClient(config.local, '本地模型'),
    };
  }
  if (config.backend === 'cloud' && config.cloud.enabled) {
    return {
      source: 'cloud',
      label: '云端模型',
      endpoint: config.cloud,
      client: new OpenAICompatibleClient(config.cloud, '云端模型'),
    };
  }
  if (config.backend === 'local' && config.cloud.enabled) {
    return {
      source: 'cloud',
      label: '云端模型',
      endpoint: config.cloud,
      client: new OpenAICompatibleClient(config.cloud, '云端模型'),
    };
  }
  return null;
}

export class NluService {
  private cooldownUntil = 0;
  private state: NluState = 'rules';
  private detail = '仅使用规则映射';
  private warmupPromise: Promise<void> | null = null;
  private readonly resolved: ResolvedEndpoint | null;

  constructor(
    private readonly config: NluConfig,
    private readonly glossary: GlossaryEntry[],
    private readonly vocabulary: Set<string>
  ) {
    this.resolved = resolveEndpoint(config);
    if (this.resolved) {
      this.state = 'warming';
      this.detail = `正在预热${this.resolved.label}…`;
    } else {
      this.detail = '未配置模型，仅使用规则映射';
    }
  }

  get status(): NluStatus {
    const active =
      this.resolved != null && this.state !== 'unavailable' && this.state !== 'rules';
    return {
      backend: active ? this.resolved!.source : 'rules',
      label: active ? this.resolved!.label : '规则模式',
      model: active ? this.resolved!.endpoint.model : '',
      freeChat: this.config.freeChat,
      state: this.state,
      detail: this.detail,
    };
  }

  private markReady() {
    this.state = 'ready';
    this.detail = this.resolved ? `${this.resolved.label}已就绪` : '仅使用规则映射';
    this.cooldownUntil = 0;
  }

  private markUnavailable() {
    this.state = 'unavailable';
    this.detail = this.resolved
      ? `${this.resolved.label}未连接，当前使用规则模式`
      : '仅使用规则映射';
    this.cooldownUntil = Date.now() + 15000;
  }

  async warmup(): Promise<NluStatus> {
    if (!this.resolved) {
      this.state = 'rules';
      this.detail = '未配置模型，仅使用规则映射';
      return this.status;
    }
    if (this.warmupPromise) {
      await this.warmupPromise;
      return this.status;
    }
    this.state = 'warming';
    this.detail = `正在预热${this.resolved.label}…`;
    this.warmupPromise = (async () => {
      try {
        if (this.resolved!.source === 'cloud') {
          this.state = 'ready';
          this.detail = '云端模型已配置';
          return;
        }
        await this.resolved!.client.test();
        this.markReady();
      } catch {
        this.markUnavailable();
      }
    })();
    await this.warmupPromise;
    return this.status;
  }

  get backend(): NluSource {
    return this.resolved?.source ?? 'rules';
  }

  get label(): string {
    return this.resolved?.label ?? '规则映射';
  }

  get model(): string {
    return this.resolved?.endpoint.model ?? '';
  }

  private fallback(rule: ReturnType<typeof ruleBasedMap>, warning?: string): NluResult {
    return {
      command: rule.command,
      confidence: rule.confidence,
      clarify: rule.clarify,
      source: 'rules',
      warning,
      pending: rule.pending ?? null,
    };
  }

  private windowFallback(utterance: string, context: NluContext): NluResult | null {
    const text = utterance.trim().replace(/[，。！？、；：\s]/g, '');
    if (!/^(?:进入|进|钻入|钻进)/.test(text) || !/(?:窗户|窗)/.test(text)) return null;
    const canEnter = /屋后|behind house|厨房|kitchen/i.test(context.room);
    return {
      command: canEnter ? 'enter window' : 'examine window',
      confidence: 0.9,
      clarify: null,
      source: 'rules',
    };
  }

  async interpret(utterance: string, context: NluContext): Promise<NluResult> {
    const windowFallback = this.windowFallback(utterance, context);
    if (windowFallback) return windowFallback;
    const rule = ruleBasedMap(utterance, this.glossary, this.vocabulary, context);
    if (!this.resolved) return this.fallback(rule);
    if (rule.pending) return this.fallback(rule);
    if (!rule.command && rule.confidence >= 0.85) return this.fallback(rule);
    if (rule.command && rule.confidence >= 0.85) return this.fallback(rule);
    if (Date.now() < this.cooldownUntil) {
      return this.fallback(rule, `${this.resolved.label}暂不可用，已切换到规则模式。`);
    }

    try {
      const content = await this.resolved.client.chat(
        commandMessages(utterance, context, this.glossary),
        320
      );
      this.markReady();
      const parsed = parseCommandResponse(content);
      const command = parsed.command
        ? parsed.command
            .toLowerCase()
            .replace(/[\r\n]+/g, ' ')
            .replace(/[.,!?;:]+$/g, '')
            .replace(/\s+/g, ' ')
            .trim()
            .slice(0, 80)
        : null;
      if (command && !validateCommand(command, this.vocabulary)) {
        const warning = `模型命令未通过词表校验：${command}`;
        if (rule.command) return this.fallback(rule, warning);
        return {
          command: null,
          confidence: Math.min(parsed.confidence, 0.4),
          clarify:
            parsed.clarify ||
            '我不确定这个词在游戏里怎么表达。可以换成：看 / 往北走 / 拿灯笼。',
          source: this.resolved.source,
          warning,
        };
      }
      if (command) {
        return {
          command,
          confidence: parsed.confidence,
          clarify: null,
          source: this.resolved.source,
        };
      }
      if (rule.command) return this.fallback(rule);
      return {
        command: null,
        confidence: parsed.confidence,
        clarify: parsed.clarify,
        source: this.resolved.source,
      };
    } catch (error) {
      console.warn('NLU mapping failed:', (error as Error).message);
      this.markUnavailable();
      return this.fallback(
        rule,
        `${this.resolved.label}未连接，已切换到规则模式。`
      );
    }
  }

  async chat(
    utterance: string,
    context: NluContext,
    history: Array<{ role: 'user' | 'assistant'; content: string }> = []
  ): Promise<ChatResult> {
    if (!this.config.freeChat) {
      return {
        reply: '自由对话未开启。请在设置中启用，或切回“游戏命令”模式。',
        source: 'rules',
        warning: '自由对话未开启。',
      };
    }
    if (!this.resolved) {
      return {
        reply: '当前只有规则映射，没有可用的对话模型。请在设置中选择本地或云端模型。',
        source: 'rules',
        warning: '没有可用的对话模型。',
      };
    }
    try {
      const content = await this.resolved.client.chat(
        chatMessages(utterance, context, history),
        this.config.maxTokens
      );
      const reply = parseChatResponse(content);
      if (!reply) throw new Error('模型返回了空回复');
      this.markReady();
      return { reply, source: this.resolved.source };
    } catch (error) {
      console.warn('NLU chat failed:', (error as Error).message);
      this.markUnavailable();
      return {
        reply: '对话模型暂时不可用。你仍然可以用“游戏命令”模式继续游戏。',
        source: 'rules',
        warning: `${this.resolved.label}未连接，已切换到规则模式。`,
      };
    }
  }

  async test(): Promise<{ ok: boolean; message: string }> {
    if (!this.resolved) {
      this.state = 'rules';
      this.detail = '未配置模型，仅使用规则映射';
      return {
        ok: false,
        message: '当前为规则模式，没有可测试的模型端点。',
      };
    }
    try {
      const message = await this.resolved.client.test();
      this.markReady();
      return { ok: true, message: `${this.resolved.label}：${message}` };
    } catch (error) {
      this.markUnavailable();
      return {
        ok: false,
        message: `${(error as Error).message}（当前使用规则模式）`,
      };
    }
  }
}
