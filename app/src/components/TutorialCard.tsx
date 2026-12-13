interface TutorialCardProps {
  open: boolean;
  onLook: () => void;
  onInventory: () => void;
  onNorth: () => void;
  onDismiss: () => void;
}

export function TutorialCard({
  open,
  onLook,
  onInventory,
  onNorth,
  onDismiss,
}: TutorialCardProps) {
  if (!open) return null;
  return (
    <aside className="tutorial-card" role="dialog" aria-label="新手引导">
      <span className="drawer-kicker">FIRST STEPS</span>
      <h3>从这里开始</h3>
      <p>不用记命令，先试这三个动作。熟悉之后，直接用中文说话就行。</p>
      <div className="tutorial-actions">
        <button type="button" onClick={onLook}>
          <kbd>看</kbd>
          <span>观察四周</span>
        </button>
        <button type="button" onClick={onInventory}>
          <kbd>物品栏</kbd>
          <span>看看带了什么</span>
        </button>
        <button type="button" onClick={onNorth}>
          <kbd>北</kbd>
          <span>往北走</span>
        </button>
      </div>
      <button type="button" className="tutorial-dismiss" onClick={onDismiss}>
        知道了，开始探索
      </button>
    </aside>
  );
}
