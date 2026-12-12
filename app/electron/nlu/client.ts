import type { ChatMessage, ModelEndpoint } from './types';

function completionUrl(baseUrl: string): string {
  const base = baseUrl.trim().replace(/\/$/, '');
  return base.endsWith('/chat/completions') ? base : `${base}/chat/completions`;
}

export class OpenAICompatibleClient {
  constructor(
    private readonly endpoint: ModelEndpoint,
    private readonly label: string
  ) {}

  get model(): string {
    return this.endpoint.model;
  }

  async chat(messages: ChatMessage[], maxTokens: number): Promise<string> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.endpoint.timeoutMs);
    try {
      const body: Record<string, unknown> = {
        model: this.endpoint.model,
        messages,
        temperature: this.endpoint.temperature,
        max_tokens: maxTokens,
        stream: false,
      };
      if (this.label.startsWith('本地') && /qwen3/i.test(this.endpoint.model)) {
        body.chat_template_kwargs = { enable_thinking: false };
      }
      const response = await fetch(completionUrl(this.endpoint.baseUrl), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(this.endpoint.apiKey
            ? { Authorization: `Bearer ${this.endpoint.apiKey}` }
            : {}),
        },
        body: JSON.stringify(body),
        signal: controller.signal,
      });
      if (!response.ok) {
        throw new Error(`${this.label}返回 HTTP ${response.status}`);
      }
      const data = (await response.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      const content = data.choices?.[0]?.message?.content;
      if (!content) throw new Error(`${this.label}返回了空响应`);
      return content;
    } catch (error) {
      if (error instanceof Error && error.name === 'AbortError') {
        throw new Error(`${this.label}请求超时`);
      }
      throw error;
    } finally {
      clearTimeout(timer);
    }
  }

  async test(): Promise<string> {
    const content = await this.chat(
      [{ role: 'user', content: '请只回复：OK' }],
      16
    );
    return content.trim().slice(0, 200) || '(空响应)';
  }
}
