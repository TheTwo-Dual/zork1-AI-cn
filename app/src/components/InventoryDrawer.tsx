import { useRef } from 'react';
import type { InventoryItem } from '../types';
import { useFocusTrap } from '../useFocusTrap';

interface InventoryDrawerProps {
  open: boolean;
  items: InventoryItem[];
  loading: boolean;
  error: string;
  message: string;
  selectedId: string | null;
  showOriginal: boolean;
  onSelect: (id: string) => void;
  onRefresh: () => void;
  onClose: () => void;
}

export function InventoryDrawer({
  open,
  items,
  loading,
  error,
  message,
  selectedId,
  showOriginal,
  onSelect,
  onRefresh,
  onClose,
}: InventoryDrawerProps) {
  const ref = useRef<HTMLElement>(null);
  useFocusTrap(open, ref);
  if (!open) return null;
  const selected = items.find((item) => item.id === selectedId) ?? items[0] ?? null;

  return (
    <>
      <div className="drawer-backdrop" onClick={onClose} />
      <aside
        ref={ref}
        tabIndex={-1}
        className="inventory-drawer"
        role="dialog"
        aria-modal="true"
        aria-label="物品栏"
      >
        <header className="drawer-header">
          <div>
            <span className="drawer-kicker">物品</span>
            <h2>物品栏</h2>
          </div>
          <div className="drawer-header-actions">
            <button type="button" onClick={onRefresh} disabled={loading}>
              {loading ? '读取中…' : '刷新'}
            </button>
            <button type="button" className="drawer-close" onClick={onClose} aria-label="关闭物品栏">
              ×
            </button>
          </div>
        </header>

        {error && <p className="drawer-error">{error}</p>}
        {loading && !items.length && <p className="drawer-empty">正在整理背包…</p>}
        {!loading && !items.length && (
          <p className="drawer-empty">{message || '身上没有携带任何东西。'}</p>
        )}

        {items.length > 0 && (
          <div className="inventory-layout">
            <div className="inventory-list" role="list">
              {items.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  role="listitem"
                  className={`inventory-item${selected?.id === item.id ? ' active' : ''}`}
                  onClick={() => onSelect(item.id)}
                >
                  <span>{item.name}</span>
                  {showOriginal && <small>{item.original}</small>}
                </button>
              ))}
            </div>
            <div className="inventory-detail">
              {selected ? (
                <>
                  <span className="detail-kicker">查看</span>
                  <h3>{selected.name}</h3>
                  {showOriginal && <p className="detail-original">{selected.original}</p>}
                  <p>{selected.description}</p>
                  {selected.note && <p className="detail-note">{selected.note}</p>}
                </>
              ) : (
                <p className="drawer-empty">选择一件物品查看描述。</p>
              )}
            </div>
          </div>
        )}

        <footer className="drawer-footer">
          物品描述来自本地物品档案；读取物品栏会向游戏查询一次。
        </footer>
      </aside>
    </>
  );
}
