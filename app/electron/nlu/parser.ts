export interface RawCommand {
  command: string | null;
  confidence: number;
  clarify: string | null;
}

export function extractJson(text: string): unknown {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const raw = fenced ? fenced[1] : text;
  const start = raw.indexOf('{');
  const end = raw.lastIndexOf('}');
  if (start < 0 || end < start) throw new Error('模型没有返回 JSON');
  return JSON.parse(raw.slice(start, end + 1));
}

export function parseCommandResponse(text: string): RawCommand {
  const value = extractJson(text) as Record<string, unknown>;
  const command = typeof value.command === 'string' ? value.command : null;
  const confidence = Number(value.confidence ?? 0.5);
  const clarify = typeof value.clarify === 'string' ? value.clarify : null;
  return {
    command,
    confidence: Number.isFinite(confidence) ? Math.max(0, Math.min(1, confidence)) : 0.5,
    clarify,
  };
}

export function parseChatResponse(text: string): string {
  return text
    .replace(/^\s*```(?:text)?\s*/i, '')
    .replace(/\s*```\s*$/i, '')
    .trim();
}
