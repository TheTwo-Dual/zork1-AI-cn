import { labelBox, layoutRoomLabels, type LabelBox } from '../src/map-labels';

function check(condition: unknown, message: string) {
  if (!condition) throw new Error(message);
  console.log(`✓ ${message}`);
}

function overlaps(a: LabelBox, b: LabelBox) {
  return (
    Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x) > 0 &&
    Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y) > 0
  );
}

const samePoint = [
  { id: 'a', label: '白房子西侧', x: 200, y: 200 },
  { id: 'b', label: '白房子东侧', x: 200, y: 200 },
  { id: 'c', label: '白房子北侧', x: 200, y: 200 },
  { id: 'd', label: '白房子南侧', x: 200, y: 200 },
];
const sides = layoutRoomLabels(samePoint, [], 800, 600);
const uniqueSides = new Set(Array.from(sides.values()));
check(uniqueSides.size === 4, '四个重叠地点使用四个不同方向的标签');
const boxes = samePoint.map((anchor) => labelBox(anchor, sides.get(anchor.id)!));
check(
  boxes.every((box, index) => boxes.slice(index + 1).every((other) => !overlaps(box, other))),
  '重叠地点的标签互不遮挡'
);

const crowded = [
  { id: 'a', label: '白房子西侧', x: 210, y: 200, priority: 2 },
  { id: 'b', label: '白房子西侧', x: 200, y: 200, priority: 1 },
  { id: 'c', label: '森林小径', x: 220, y: 200 },
];
const crowdedSides = layoutRoomLabels(crowded, [], 800, 600);
const crowdedBoxes = crowded.map((anchor) => labelBox(anchor, crowdedSides.get(anchor.id)!));
check(
  crowdedBoxes.every((box, index) =>
    crowdedBoxes.slice(index + 1).every((other) => !overlaps(box, other))
  ),
  '同名且相邻的地点标签互不遮挡'
);

const edgeSides = layoutRoomLabels(
  [{ id: 'edge', label: '白房子西侧', x: 60, y: 60 }],
  [],
  800,
  600
);
const edgeBox = labelBox({ id: 'edge', label: '白房子西侧', x: 60, y: 60 }, edgeSides.get('edge')!);
check(edgeBox.x >= 4 && edgeBox.y >= 4, '靠边地点不会把标签放到画布外');

console.log('MAP LABELS OK (4 cases)');
