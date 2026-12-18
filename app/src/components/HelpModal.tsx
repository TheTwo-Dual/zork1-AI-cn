import { useRef } from 'react';
import { useFocusTrap } from '../useFocusTrap';
import { COMMAND_HELP } from '../commands';
import {
  FIXED_SHORTCUTS,
  SHORTCUT_ITEMS,
  formatShortcut,
  type ShortcutMap,
} from '../../shared/shortcuts';

interface HelpModalProps {
  open: boolean;
  onClose: () => void;
  shortcuts: ShortcutMap;
}

export function HelpModal({ open, onClose, shortcuts }: HelpModalProps) {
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
                {SHORTCUT_ITEMS.map(({ action, description }) => (
                  <div key={action}>
                    <dt>
                      <kbd>{formatShortcut(shortcuts[action])}</kbd>
                    </dt>
                    <dd>{description}</dd>
                  </div>
                ))}
                {FIXED_SHORTCUTS.map(([keys, description]) => (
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
