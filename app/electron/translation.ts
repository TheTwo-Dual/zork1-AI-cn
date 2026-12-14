import fs from 'node:fs';
import type { AppConfig } from './config';
import type { GameLine } from './game-session';
import { llmTranslate, type GlossaryEntry } from './llm';

export interface TranslatedLine extends GameLine {
  original: string;
  translated: boolean;
}

function normalize(text: string): string {
  return text
    .replace(/\r/g, '')
    .split('\n')
    .map((line) => line.trim())
    .join('\n')
    .trim();
}

function normalizeKey(text: string): string {
  return normalize(text).replace(/\s+/g, ' ').trim();
}

function flattenTranslation(text: string): string {
  return normalizeKey(text).replace(
    /(?<=[\u4e00-\u9fff，。！？；：、])\s+(?=[\u4e00-\u9fff，。！？；：、])/g,
    ''
  );
}

function escapeRegex(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function compilePattern(source: string, template: string) {
  const names: string[] = [];
  let regex = '^';
  let last = 0;
  const placeholder = /\{([a-zA-Z_][a-zA-Z0-9_]*)\}/g;
  let match: RegExpExecArray | null;
  while ((match = placeholder.exec(source))) {
    regex += escapeRegex(source.slice(last, match.index));
    names.push(match[1]);
    regex += '(.+?)';
    last = match.index + match[0].length;
  }
  regex += escapeRegex(source.slice(last)) + '$';
  return { regex: new RegExp(regex), names, template };
}

export class Translator {
  private readonly bySource = new Map<string, string>();
  private readonly byLine = new Map<string, string>();
  private readonly bySingle = new Map<string, string>();
  private readonly byParagraph = new Map<string, string>();
  private readonly enToZh = new Map<string, string>();
  private readonly patterns: Array<{ regex: RegExp; names: string[]; template: string }> = [];

  constructor(tmFile: string, glossary: GlossaryEntry[]) {
    for (const entry of glossary) {
      const key = entry.en.trim().toLowerCase();
      if (key && !this.enToZh.has(key)) this.enToZh.set(key, entry.zh);
    }
    try {
      const data = JSON.parse(fs.readFileSync(tmFile, 'utf8'));
      for (const entry of Object.values(data.entries || {}) as any[]) {
        const source = normalize(String(entry.source || ''));
        const translation = String(entry.translation || '').trim();
        if (!source || !translation) continue;
        if (entry.category === 'pattern') {
          this.patterns.push(compilePattern(source, translation));
          continue;
        }
        this.bySource.set(source, translation);
        this.bySingle.set(normalizeKey(source), flattenTranslation(translation));
        const sourceLines = source.split('\n');
        const translationLines = translation.split('\n');
        if (sourceLines.length > 1 && sourceLines.length === translationLines.length) {
          for (let index = 0; index < sourceLines.length; index += 1) {
            if (sourceLines[index] && translationLines[index]) {
              this.byLine.set(sourceLines[index], translationLines[index]);
            }
          }
        } else if (sourceLines.length === 1) {
          this.byLine.set(source, translation);
        }
        const sourceParagraphs = source
          .split(/\n\s*\n+/)
          .map((paragraph) => normalizeKey(paragraph))
          .filter(Boolean);
        const translationParagraphs = translation
          .split(/\n\s*\n+/)
          .map((paragraph) => paragraph.trim())
          .filter(Boolean);
        if (
          sourceParagraphs.length > 1 &&
          sourceParagraphs.length === translationParagraphs.length
        ) {
          for (let index = 0; index < sourceParagraphs.length; index += 1) {
            this.byParagraph.set(sourceParagraphs[index], translationParagraphs[index]);
          }
        }
      }
    } catch {
      // No translation memory yet: the UI falls back to English.
    }
  }

  get size() {
    return this.bySource.size;
  }

  translateTerm(term: string): string {
    const key = term.trim().toLowerCase();
    const withoutArticle = key.replace(/^(?:the|a|an)\s+/i, '');
    return (
      this.enToZh.get(key) ??
      this.enToZh.get(withoutArticle) ??
      this.bySingle.get(normalizeKey(term)) ??
      this.bySingle.get(normalizeKey(withoutArticle)) ??
      this.byLine.get(normalize(term)) ??
      this.byLine.get(normalize(withoutArticle)) ??
      term
    );
  }

  private translatePattern(text: string): string | undefined {
    const key = normalizeKey(text);
    for (const pattern of this.patterns) {
      const match = key.match(pattern.regex);
      if (!match) continue;
      let output = pattern.template;
      pattern.names.forEach((name, index) => {
        const value = this.translateTerm(match[index + 1] ?? '');
        output = output.split(`{${name}}`).join(value);
      });
      return output;
    }
    return undefined;
  }

  async translateLines(lines: GameLine[], config: AppConfig, glossary: GlossaryEntry[]): Promise<TranslatedLine[]> {
    if (config.translation.mode === 'off') {
      return lines.map((line) => ({ ...line, original: line.text, translated: false }));
    }
    const output: TranslatedLine[] = [];
    let index = 0;
    while (index < lines.length) {
      const line = lines[index];
      if (line.style === 'input' || !line.text.trim() || line.text.trim() === '>') {
        output.push({ ...line, original: line.text, translated: false });
        index += 1;
        continue;
      }

      let end = index;
      while (end < lines.length && lines[end].text.trim() && lines[end].style !== 'input') end += 1;
      const block = lines.slice(index, end);
      const blockSource = block.map((item) => item.text.trim()).join('\n');
      const blockTranslation = this.bySource.get(blockSource);
      if (blockTranslation) {
        output.push({
          style: 'block',
          text: blockTranslation,
          original: blockSource,
          translated: true,
        });
        index = end;
        continue;
      }
      const paragraphTranslation = this.byParagraph.get(normalizeKey(blockSource));
      if (paragraphTranslation) {
        output.push({
          style: 'block',
          text: paragraphTranslation,
          original: blockSource,
          translated: true,
        });
        index = end;
        continue;
      }

      for (const item of block) {
        const key = normalize(item.text);
        const translation =
          this.bySingle.get(normalizeKey(item.text)) ??
          this.byLine.get(key) ??
          this.translatePattern(item.text);
        output.push({
          ...item,
          original: item.text,
          translated: Boolean(translation),
          text: translation ?? item.text,
        });
      }
      index = end;
    }

    if (config.translation.mode !== 'tm+llm' || !config.llm.enabled) return output;

    let attempts = 0;
    for (const line of output) {
      if (attempts >= 12) break;
      if (
        line.translated ||
        !line.text.trim() ||
        line.style === 'input' ||
        line.text.trim() === '>'
      ) {
        continue;
      }
      attempts += 1;
      try {
        const translated = await llmTranslate(line.text, config, glossary);
        if (translated) {
          line.text = translated;
          line.translated = true;
        }
      } catch {
        // Keep English on translation failure.
      }
    }
    return output;
  }
}
