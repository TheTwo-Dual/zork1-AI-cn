import { useRef } from 'react';
import type { CommandDiagnostics, DiagnosticsFinal } from '../types';
import { useFocusTrap } from '../useFocusTrap';

interface DiagnosticsPanelProps {
  open: boolean;
  diagnostics: CommandDiagnostics | null;
  final: DiagnosticsFinal | null;
  query: string;
  busy: boolean;
  error: string;
  onQueryChange: (value: string) => void;
  onDiagnose: (value: string) => void;
  onClose: () => void;
}

const KIND_LABELS: Record<string, string> = {
  verb: '动词',
  noun: '名词',
  direction: '方位',
  function: '虚词',
  measure: '量词',
  pronoun: '代词',
  demonstrative: '指示',
  particle: '助词',
  politeness: '礼貌语',
  meta: '元命令',
  unknown: '未知',
};

const SOURCE_LABELS: Record<string, string> = {
  rules: '规则解析',
  local: '本地模型',
  cloud: '云端模型',
  llm: '语言模型',
};

function sourceLabel(source?: string): string {
  return (source && SOURCE_LABELS[source]) || source || '未知来源';
}

function confidenceLabel(value?: number): string {
  if (typeof value !== 'number' || Number.isNaN(value)) return '—';
  return `${Math.round(value * 100)}%`;
}

export function DiagnosticsPanel({
  open,
  diagnostics,
  final,
  query,
  busy,
  error,
  onQueryChange,
  onDiagnose,
  onClose,
}: DiagnosticsPanelProps) {
  const ref = useRef<HTMLDivElement>(null);
  useFocusTrap(open, ref);
  if (!open) return null;

  const rule = diagnostics?.rule ?? null;
  const finalCommand = final ? (final.command ?? null) : (rule?.command ?? null);
  const finalSource = final ? (final.source ?? '') : (rule?.source ?? '');
  const finalConfidence = final ? final.confidence : rule?.confidence;
  const finalClarify = final ? (final.clarify ?? null) : (rule?.clarify ?? null);

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        ref={ref}
        tabIndex={-1}
        className="modal diagnostics-modal"
        role="dialog"
        aria-modal="true"
        aria-label="中文解析诊断"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="modal-body">
          <div className="panel-heading diagnostics-heading">
            <div>
              <span className="diagnostics-kicker">中文命令前端</span>
              <h2>解析诊断</h2>
            </div>
            <button type="button" className="drawer-close" onClick={onClose} aria-label="关闭诊断">
              ×
            </button>
          </div>

          <form
            className="diagnostics-search"
            onSubmit={(event) => {
              event.preventDefault();
              onDiagnose(query);
            }}
          >
            <input
              value={query}
              onChange={(event) => onQueryChange(event.target.value)}
              placeholder="输入一句话，例如：把蛋拿起来放进邮箱"
              aria-label="要诊断的中文命令"
              autoComplete="off"
              spellCheck={false}
            />
            <button type="submit" disabled={busy || !query.trim()}>
              {busy ? '解析中…' : '诊断'}
            </button>
          </form>

          {error && <p className="diagnostics-error">{error}</p>}

          {!diagnostics ? (
            <p className="diagnostics-empty">
              输入一句中文命令，这里会显示分词、规则命中的语义框架、上下文和最终发给游戏的英文命令。
            </p>
          ) : (
            <>
              <div className="diagnostics-utterance">
                <span>输入</span>
                <strong>{diagnostics.utterance}</strong>
              </div>

              <section className="diagnostics-result" aria-label="解析结果">
                <div className="diagnostics-command">
                  <span>最终命令</span>
                  <code>{finalCommand || '未生成可执行命令'}</code>
                </div>
                <div className="diagnostics-meta">
                  <span className={`diagnostics-source source-${finalSource || 'unknown'}`}>
                    {sourceLabel(finalSource)}
                  </span>
                  <span>置信度 {confidenceLabel(finalConfidence)}</span>
                </div>
              </section>

              {finalClarify && <p className="diagnostics-clarify">{finalClarify}</p>}

              <section className="diagnostics-section">
                <h3>分词</h3>
                <div className="diagnostics-tokens">
                  {diagnostics.tokens.map((token, index) => (
                    <span
                      key={`${token.text}-${index}`}
                      className={`diag-token diag-token-${token.kind}`}
                      title={[
                        KIND_LABELS[token.kind] || token.kind,
                        token.action ? `动作：${token.action}` : '',
                        token.entry ? `英文：${token.entry.en}` : '',
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    >
                      <b>{token.text}</b>
                      <small>
                        {KIND_LABELS[token.kind] || token.kind}
                        {token.entry?.en ? ` · ${token.entry.en}` : token.action ? ` · ${token.action}` : ''}
                      </small>
                    </span>
                  ))}
                </div>
              </section>

              <section className="diagnostics-section">
                <h3>规则解析</h3>
                {rule ? (
                  <div className="diagnostics-grid">
                    <div>
                      <span>命令</span>
                      <code>{rule.command || '未生成'}</code>
                    </div>
                    <div>
                      <span>置信度</span>
                      <b>{confidenceLabel(rule.confidence)}</b>
                    </div>
                    <div>
                      <span>来源</span>
                      <b>{sourceLabel(rule.source)}</b>
                    </div>
                    <div>
                      <span>待补全动作</span>
                      <b>{rule.pending ? rule.pending.verb : '无'}</b>
                    </div>
                  </div>
                ) : (
                  <p className="diagnostics-empty">规则解析没有命中。</p>
                )}
                {rule?.pending && (
                  <p className="diagnostics-note">
                    候选物品：{rule.pending.candidates.join('、')}
                  </p>
                )}
                {rule?.clarify && <p className="diagnostics-note">{rule.clarify}</p>}
              </section>

              <section className="diagnostics-section">
                <h3>上下文</h3>
                <div className="diagnostics-context-line">
                  <span>{diagnostics.context.room || '未知地点'}</span>
                  <span>{diagnostics.context.score} 分</span>
                  <span>{diagnostics.context.turns} 步</span>
                </div>
                {diagnostics.context.pending && (
                  <p className="diagnostics-note">
                    当前待补全：{diagnostics.context.pending.verb} · 候选：
                    {diagnostics.context.pending.candidates.join('、')}
                  </p>
                )}
                {diagnostics.context.visible?.length ? (
                  <p className="diagnostics-note">
                    可见物品：
                    {(diagnostics.context.visibleLabels ?? diagnostics.context.visible).join('、')}
                  </p>
                ) : null}
                {diagnostics.context.scenery?.length ? (
                  <p className="diagnostics-note">
                    场景事物：
                    {(diagnostics.context.sceneryLabels ?? diagnostics.context.scenery).join('、')}
                  </p>
                ) : null}
                {diagnostics.context.inventory?.length ? (
                  <p className="diagnostics-note">
                    随身物品：
                    {(diagnostics.context.inventoryLabels ?? diagnostics.context.inventory).join('、')}
                  </p>
                ) : null}
                {diagnostics.context.observation ? (
                  <details className="diagnostics-observation">
                    <summary>最近场景</summary>
                    <p>{diagnostics.context.observation}</p>
                  </details>
                ) : null}
                {diagnostics.context.recent.length > 0 ? (
                  <ol className="diagnostics-recent">
                    {diagnostics.context.recent.map((item, index) => (
                      <li key={`${item.zh}-${index}`}>
                        <span>{item.zh}</span>
                        <code>{item.en}</code>
                      </li>
                    ))}
                  </ol>
                ) : (
                  <p className="diagnostics-empty">还没有最近的命令。</p>
                )}
              </section>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
