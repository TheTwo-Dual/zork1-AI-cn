import {
  ISO_FLOOR_HEIGHT,
  ISO_TILE_HEIGHT,
  ISO_TILE_WIDTH,
  boundsOf,
  diamondPath,
  projectBounds,
  projectPoint,
  projectedPolygonPath,
  sortByDepth,
  unprojectPoint,
  worldToGrid,
} from '../src/map-iso';
import { MAP_CELL, MAP_HEIGHT, MAP_WIDTH } from '../src/map-world';

function check(condition: unknown, message: string) {
  if (!condition) throw new Error(message);
  console.log(`✓ ${message}`);
}

function close(a: number, b: number, tolerance = 0.0001) {
  return Math.abs(a - b) <= tolerance;
}

const origin = { x: MAP_WIDTH / 2, y: MAP_HEIGHT / 2 };

const start = projectPoint(origin);
check(close(start.x, 0) && close(start.y, 0), '地图原点投影到屏幕原点');
check(close(start.depth, 0), '地图原点深度为 0');

const east = projectPoint({ x: origin.x + MAP_CELL, y: origin.y });
check(close(east.x, ISO_TILE_WIDTH / 2), '向东一格落在等距图右半格');
check(close(east.y, ISO_TILE_HEIGHT / 2), '向东一格落在等距图下半格');
check(close(east.depth, 1), '向东一格深度为 1');

const north = projectPoint({ x: origin.x, y: origin.y - MAP_CELL });
check(close(north.x, ISO_TILE_WIDTH / 2), '向北一格落在等距图右半格');
check(close(north.y, -ISO_TILE_HEIGHT / 2), '向北一格落在等距图上半格');
check(close(north.depth, -1), '向北一格深度为 -1');

const upper = projectPoint({ x: origin.x + MAP_CELL, y: origin.y }, 1);
check(close(upper.y, east.y - ISO_FLOOR_HEIGHT), '楼层偏移等于 FLOOR_HEIGHT');

const grid = worldToGrid({ x: origin.x + 2.5 * MAP_CELL, y: origin.y - 1.25 * MAP_CELL });
check(close(grid.gx, 2.5) && close(grid.gy, -1.25), '世界坐标转网格坐标');

for (const point of [
  { x: 0, y: 0 },
  { x: 137, y: 913 },
  { x: MAP_WIDTH, y: MAP_HEIGHT },
  { x: origin.x - 3 * MAP_CELL, y: origin.y + 2 * MAP_CELL },
]) {
  for (const floor of [-1, 0, 1]) {
    const projected = projectPoint(point, floor);
    const restored = unprojectPoint(projected, floor);
    check(
      close(restored.x, point.x) && close(restored.y, point.y),
      `投影往返保持坐标（${point.x},${point.y}, floor ${floor}）`
    );
  }
}

const sorted = sortByDepth([
  { id: 'east', depth: 1 },
  { id: 'north', depth: -1 },
  { id: 'origin', depth: 0 },
  { id: 'south', depth: 1 },
]);
check(
  sorted.map((item) => item.id).join(',') === 'north,origin,east,south',
  '深度排序从后往前'
);

const bounds = boundsOf([
  { x: -10, y: 20 },
  { x: 30, y: -5 },
]);
check(bounds.minX === -10 && bounds.maxX === 30, '包围盒横向范围正确');
check(bounds.minY === -5 && bounds.maxY === 20, '包围盒纵向范围正确');
check(bounds.width === 40 && bounds.height === 25, '包围盒尺寸正确');

const projected = projectBounds(
  [
    { x: origin.x, y: origin.y },
    { x: origin.x + MAP_CELL, y: origin.y },
    { x: origin.x, y: origin.y + MAP_CELL },
  ],
  0
);
check(projected.width > 0 && projected.height > 0, '投影包围盒有有效尺寸');

const diamond = diamondPath(start);
check(diamond.startsWith('M 0 -28'), '菱形路径从顶点开始');
check(diamond.endsWith('Z'), '菱形路径闭合');

const polygon = projectedPolygonPath(
  [
    { x: origin.x, y: origin.y },
    { x: origin.x + MAP_CELL, y: origin.y },
    { x: origin.x, y: origin.y + MAP_CELL },
  ],
  0
);
check(polygon.startsWith('M 0 0') && polygon.endsWith('Z'), '投影多边形路径闭合');

const empty = boundsOf([]);
check(empty.width === 0 && empty.height === 0, '空点集返回零尺寸包围盒');

console.log('MAP ISO OK (projection, floor, depth, bounds)');
