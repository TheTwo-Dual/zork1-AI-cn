export type LabelSide = 'bottom' | 'top' | 'right' | 'left';

export interface LabelAnchor {
  id: string;
  label: string;
  x: number;
  y: number;
  priority?: number;
}

export interface LabelBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

const SIDES: LabelSide[] = ['bottom', 'top', 'right', 'left'];
const LABEL_HEIGHT = 21;
const LABEL_GAP = 11;
const MIN_LABEL_WIDTH = 44;
const MAX_LABEL_WIDTH = 180;
const BOUNDS_PADDING = 4;

function labelWidth(label: string) {
  return Math.min(
    MAX_LABEL_WIDTH,
    Math.max(MIN_LABEL_WIDTH, label.length * 10.5 + 16)
  );
}

export function labelBox(anchor: LabelAnchor, side: LabelSide): LabelBox {
  const width = labelWidth(anchor.label);
  if (side === 'top') {
    return { x: anchor.x - width / 2, y: anchor.y - LABEL_GAP - LABEL_HEIGHT, width, height: LABEL_HEIGHT };
  }
  if (side === 'right') {
    return { x: anchor.x + LABEL_GAP, y: anchor.y - LABEL_HEIGHT / 2, width, height: LABEL_HEIGHT };
  }
  if (side === 'left') {
    return {
      x: anchor.x - LABEL_GAP - width,
      y: anchor.y - LABEL_HEIGHT / 2,
      width,
      height: LABEL_HEIGHT,
    };
  }
  return { x: anchor.x - width / 2, y: anchor.y + LABEL_GAP, width, height: LABEL_HEIGHT };
}

function overlapArea(a: LabelBox, b: LabelBox) {
  const width = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x);
  const height = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y);
  return width > 0 && height > 0 ? width * height : 0;
}

function outOfBounds(box: LabelBox, width: number, height: number) {
  return (
    box.x < BOUNDS_PADDING ||
    box.y < BOUNDS_PADDING ||
    box.x + box.width > width - BOUNDS_PADDING ||
    box.y + box.height > height - BOUNDS_PADDING
  );
}

export function layoutRoomLabels(
  anchors: LabelAnchor[],
  occupied: LabelBox[],
  width: number,
  height: number
): Map<string, LabelSide> {
  const placed = [...occupied];
  const result = new Map<string, LabelSide>();
  const ordered = [...anchors].sort(
    (a, b) =>
      (b.priority ?? 0) - (a.priority ?? 0) ||
      a.y - b.y ||
      a.x - b.x ||
      a.id.localeCompare(b.id)
  );

  for (const anchor of ordered) {
    let best: { side: LabelSide; box: LabelBox; score: number } | null = null;
    for (const [index, side] of SIDES.entries()) {
      const box = labelBox(anchor, side);
      const overlap = placed.reduce((total, item) => total + overlapArea(box, item), 0);
      const score = (outOfBounds(box, width, height) ? 1e9 : 0) + overlap * 100 + index * 0.1;
      if (!best || score < best.score) best = { side, box, score };
    }
    result.set(anchor.id, best!.side);
    placed.push(best!.box);
  }
  return result;
}
