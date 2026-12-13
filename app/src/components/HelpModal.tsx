import { useRef } from 'react';
import { useFocusTrap } from '../useFocusTrap';

interface HelpModalProps {
  open: boolean;
  onClose: () => void;
}

const COMMANDS = [
  ['看', '观察四周'],
  ['北 / 南 / 东 / 西', '移动'],
  ['地图', '打开已探索地图'],
  ['物品栏', '打开物品栏'],
  ['存档', '打开存档槽'],
  ['读档', '打开读档槽'],
  ['设置', '打开设置'],
  ['自由对话', '切换到自由对话'],
  ['游戏命令', '切回游戏命令'],
  ['新手引导', '重新显示入门指引'],
  ['新游戏', '重新开始'],
  ['帮助', '显示本页'],
];

const SHORTCUTS = [
  ['Ctrl + M', '地图'],
  ['Ctrl + I', '物品栏'],
  ['Ctrl + S', '存档'],
  ['Ctrl + O', '读档'],
  ['Ctrl + ,', '设置'],
  ['Ctrl + /', '帮助'],
  ['↑ / ↓', '历史命令'],
  ['Esc', '关闭面板'],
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
                {COMMANDS.map(([command, description]) => (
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
