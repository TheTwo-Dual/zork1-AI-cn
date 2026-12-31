import { MAP_CELL, MAP_HEIGHT, MAP_WIDTH, type Point } from './map-world';

export const ISO_TILE_WIDTH = 112;
export const ISO_TILE_HEIGHT = 56;
export const ISO_FLOOR_HEIGHT = 72;

const ORIGIN_X = MAP_WIDTH / 2;
const ORIGIN_Y = MAP_HEIGHT / 2;

export interface GridPoint {
  gx: number;
  gy: number;
}

export interface IsoPoint {
  x: number;
  y: number;
  depth: number;
}

export interface IsoBounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  width: number;
  height: number;
}

export function worldToGrid(point: Point): GridPoint {
  return {
    gx: (point.x - ORIGIN_X) / MAP_CELL,
    gy: (point.y - ORIGIN_Y) / MAP_CELL,
  };
}

export function gridToWorld(point: GridPoint): Point {
  return {
    x: ORIGIN_X + point.gx * MAP_CELL,
    y: ORIGIN_Y + point.gy * MAP_CELL,
  };
}

export function projectGrid(gx: number, gy: number, floor = 0): IsoPoint {
  return {
    x: (gx - gy) * (ISO_TILE_WIDTH / 2),
    y: (gx + gy) * (ISO_TILE_HEIGHT / 2) - floor * ISO_FLOOR_HEIGHT,
    depth: gx + gy + floor * 0.001,
  };
}

export function projectPoint(point: Point, floor = 0): IsoPoint {
  const grid = worldToGrid(point);
  return projectGrid(grid.gx, grid.gy, floor);
}

export function unprojectPoint(point: Point, floor = 0): Point {
  const a = point.x / (ISO_TILE_WIDTH / 2);
  const b = (point.y + floor * ISO_FLOOR_HEIGHT) / (ISO_TILE_HEIGHT / 2);
  return gridToWorld({
    gx: (a + b) / 2,
    gy: (b - a) / 2,
  });
}

export function boundsOf(points: Point[]): IsoBounds {
  if (!points.length) {
    return { minX: 0, minY: 0, maxX: 0, maxY: 0, width: 0, height: 0 };
  }
  const xs = points.map((point) => point.x);
  const ys = points.map((point) => point.y);
  const minX = Math.min(...xs);
  const minY = Math.min(...ys);
  const maxX = Math.max(...xs);
  const maxY = Math.max(...ys);
  return { minX, minY, maxX, maxY, width: maxX - minX, height: maxY - minY };
}

export function projectBounds(points: Point[], floor = 0): IsoBounds {
  return boundsOf(points.map((point) => projectPoint(point, floor)));
}

export function sortByDepth<T extends { depth: number }>(items: T[]): T[] {
  return items.slice().sort((a, b) => a.depth - b.depth);
}

export function diamondPath(center: IsoPoint, halfWidth = ISO_TILE_WIDTH / 2, halfHeight = ISO_TILE_HEIGHT / 2): string {
  return [
    `M ${center.x} ${center.y - halfHeight}`,
    `L ${center.x + halfWidth} ${center.y}`,
    `L ${center.x} ${center.y + halfHeight}`,
    `L ${center.x - halfWidth} ${center.y}`,
    'Z',
  ].join(' ');
}

export function projectedPolygonPath(points: Point[], floor = 0): string {
  return `${points
    .map((point, index) => {
      const projected = projectPoint(point, floor);
      return `${index === 0 ? 'M' : 'L'} ${projected.x} ${projected.y}`;
    })
    .join(' ')} Z`;
}
