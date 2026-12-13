import { useEffect, useRef, useState } from 'react';
import { useFocusTrap } from '../useFocusTrap';
import type { SaveSlot } from '../types';

interface SaveSlotsModalProps {
  open: boolean;
  mode: 'save' | 'restore';
  slots: SaveSlot[];
  defaultName: string;
  currentSummary: string;
  busy: boolean;
  error: string;
  onSave: (name: string, slotId?: string) => void;
  onRestore: (slotId: string) => void;
  onDelete: (slotId: string) => void;
  onRefresh: () => void;
  onCancel: () => void;
}

function formatTime(iso: string) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString('zh-CN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function SaveSlotsModal({
  open,
  mode,
  slots,
  defaultName,
  currentSummary,
  busy,
  error,
  onSave,
  onRestore,
  onDelete,
  onRefresh,
  onCancel,
}: SaveSlotsModalProps) {
  const [name, setName] = useState(defaultName);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  useFocusTrap(open, ref);

  useEffect(() => {
    if (open) {
      setName(defaultName);
      setConfirmId(null);
    }
  }, [open, defaultName]);

  if (!open) return null;

  return (
    <div className="modal-backdrop" onClick={busy ? undefined : onCancel}>
      <div
        ref={ref}
        tabIndex={-1}
        className="modal save-modal"
        onClick={(event) => event.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label={mode === 'save' ? '保存进度' : '读取进度'}
      >
        <div className="modal-body">
          <div className="save-heading">
            <div>
              <span className="drawer-kicker">SAVE ROOM</span>
              <h2>{mode === 'save' ? '保存进度' : '读取进度'}</h2>
            </div>
            <button type="button" className="drawer-close" onClick={onCancel} aria-label="关闭">
              ×
            </button>
          </div>

          <p className="save-context">
            当前：{currentSummary}
          </p>

          {mode === 'save' && (
            <>
              <label>
                存档名称
                <input
                  value={name}
                  maxLength={40}
                  onChange={(event) => setName(event.target.value)}
                  onFocus={(event) => event.currentTarget.select()}
                  placeholder="例如：刚进入白房子"
                  autoFocus
                  data-autofocus
                />
              </label>
              <div className="save-primary">
                <button
                  type="button"
                  className="primary"
                  disabled={busy || !name.trim()}
                  onClick={() => onSave(name.trim())}
                >
                  保存为新槽位
                </button>
                <button type="button" onClick={onRefresh} disabled={busy}>
                  刷新槽位
                </button>
              </div>
            </>
          )}

          {mode === 'restore' && (
            <div className="save-primary">
              <button type="button" onClick={onRefresh} disabled={busy}>
                刷新槽位
              </button>
            </div>
          )}

          {error && <p className="save-error">{error}</p>}

          <div className="save-section-title">
            <span>{mode === 'save' ? '覆盖已有槽位' : '选择存档'}</span>
            <span>{slots.length} 个</span>
          </div>

          {!slots.length && (
            <p className="save-empty">
              {mode === 'save' ? '还没有存档。给这次旅程起个名字吧。' : '还没有存档槽位。'}
            </p>
          )}

          <div className="save-list">
            {slots.map((slot) => (
              <div key={slot.id} className="save-slot">
                <div className="save-slot-main">
                  <strong>{slot.name}</strong>
                  <span>{slot.summary}</span>
                  <small>更新于 {formatTime(slot.updatedAt)}</small>
                </div>
                <div className="save-slot-actions">
                  {mode === 'save' ? (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => onSave(slot.name, slot.id)}
                    >
                      覆盖
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="primary"
                      disabled={busy}
                      onClick={() => onRestore(slot.id)}
                    >
                      读取
                    </button>
                  )}
                  {confirmId === slot.id ? (
                    <>
                      <button
                        type="button"
                        className="danger"
                        disabled={busy}
                        onClick={() => {
                          setConfirmId(null);
                          onDelete(slot.id);
                        }}
                      >
                        确认删除
                      </button>
                      <button type="button" disabled={busy} onClick={() => setConfirmId(null)}>
                        取消
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => setConfirmId(slot.id)}
                    >
                      删除
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>

          <div className="modal-actions">
            <span className="spacer" />
            <button type="button" onClick={onCancel} disabled={busy}>
              取消
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
