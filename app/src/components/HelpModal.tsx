import { useRef } from 'react';
import { useFocusTrap } from '../useFocusTrap';
import { COMMAND_HELP } from '../commands';

interface HelpModalProps {
  open: boolean;
  onClose: () => void;
}

export const SHORTCUTS = [
  ['控制键 + M', '地图'],
  ['控制键 + I', '物品栏'],
  ['控制键 + S', '存档'],
  ['控制键 + O', '读档'],
  ['控制键 + ,', '设置'],
  ['控制键 + /', '帮助'],
  ['控制键 + Shift + D', '解析诊断'],
  ['↑ / ↓', '历史命令'],
  ['制表键', '补全命令'],
  ['退出键', '关闭面板'],
];

export function HelpModal({ open, onClose }: HelpModalProps) {
  const ref = useRef<HTMLDivElement>(null);
  useFocusTrap(open, ref);
  if (!open) return null;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        ref={ref}
        tabIndex={-1}
        className="modal help-modal"
        role="dialog"
        aria-modal="true"
        aria-label="指令与快捷键"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="modal-body">
          <div className="panel-heading">
            <h2>指令与快捷键</h2>
            <button type="button" className="drawer-close" onClick={onClose} aria-label="关闭">
              ×
            </button>
          </div>

          <div className="help-columns">
            <section>
              <h3>指令</h3>
              <dl className="help-list">
                {COMMAND_HELP.map(([command, description]) => (
                  <div key={command}>
                    <dt>{command}</dt>
                    <dd>{description}</dd>
                  </div>
                ))}
              </dl>
            </section>
            <section>
              <h3>快捷键</h3>
              <dl className="help-list">
                {SHORTCUTS.map(([keys, description]) => (
                  <div key={keys}>
                    <dt>
                      <kbd>{keys}</kbd>
                    </dt>
                    <dd>{description}</dd>
                  </div>
                ))}
              </dl>
            </section>
          </div>
        </div>
      </div>
    </div>
  );
}
