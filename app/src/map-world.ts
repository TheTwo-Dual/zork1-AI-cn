import { edgeIsAligned, roomLabel, type MapRoom, type MapState, type MoveDirection } from './map';

export const MAP_WIDTH = 2000;
export const MAP_HEIGHT = 1400;
export const MAP_CELL = 120;
const ORIGIN_X = MAP_WIDTH / 2;
const ORIGIN_Y = MAP_HEIGHT / 2;

export interface Point {
  x: number;
  y: number;
}

export interface Bounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

export type TerrainKind = 'forest' | 'cliff' | 'water' | 'clearing';
export type ObjectKind = 'mailbox' | 'table' | 'chimney' | 'stairs' | 'window' | 'door';

export interface TerrainPatch {
  kind: TerrainKind;
  point: Point;
  seed: number;
}

export interface BuildingRoom {
  id: string;
  name: string;
  label: string;
  floor: number;
  bounds: Bounds;
}

export interface Building {
  id: string;
  baseId: string;
  label: string;
  bounds: Bounds;
  interior: boolean;
  doorSide: 'west' | 'east' | 'north' | 'south';
  rooms: BuildingRoom[];
  floor: number;
  floors: number[];
}

interface BuildingRule {
  id: string;
  label: string;
  pattern: RegExp;
  interior: RegExp;
  doorSide: Building['doorSide'];
}

const BUILDING_RULES: BuildingRule[] = [
  {
    id: 'white-house',
    label: '白房子',
    pattern: /白房子|屋后|厨房|客厅|阁楼|楼上|地窖|地下室|white house|west of house|north of house|south of house|east of house|behind house|kitchen|living room|attic|upstairs|cellar|basement/i,
    interior: /厨房|客厅|阁楼|楼上|地窖|地下室|kitchen|living room|attic|upstairs|cellar|basement/i,
    doorSide: 'west',
  },
  {
    id: 'studio',
    label: '画室',
    pattern: /画室|studio/i,
    interior: /画室|studio/i,
    doorSide: 'south',
  },
  {
    id: 'machine-room',
    label: '机器房',
    pattern: /机器房|machine room/i,
    interior: /机器房|machine room/i,
    doorSide: 'west',
  },
];

export const TERRAIN_LABEL: Record<TerrainKind, string> = {
  forest: '树林',
  cliff: '断崖',
  water: '水流',
  clearing: '空地',
};

export const OBJECT_LABEL: Record<ObjectKind, string> = {
  mailbox: '邮箱',
  table: '桌子',
  chimney: '烟囱',
  stairs: '楼梯',
  window: '窗户',
  door: '门',
};

const DIRECTION_VECTOR: Record<MoveDirection, Point> = {
  north: { x: 0, y: -1 },
  south: { x: 0, y: 1 },
  east: { x: 1, y: 0 },
  west: { x: -1, y: 0 },
  northeast: { x: 1, y: -1 },
  northwest: { x: -1, y: -1 },
  southeast: { x: 1, y: 1 },
  southwest: { x: -1, y: 1 },
  up: { x: 0, y: 0 },
  down: { x: 0, y: 0 },
  in: { x: 0, y: 1 },
  out: { x: 0, y: -1 },
};

const TERRAIN_PATTERNS: Array<[TerrainKind, RegExp]> = [
  ['forest', /森林|树林|树木|林中|林间|forest|woods|tree/i],
  ['cliff', /悬崖|峭壁|峡谷|深渊|崖|canyon|cliff|ledge|gorge|chasm/i],
  ['water', /溪|河|水流|stream|river|water/i],
  ['clearing', /空地|草地|林间空地|clearing|field/i],
];

const OBJECT_PATTERNS: Array<[ObjectKind, RegExp]> = [
  ['mailbox', /邮箱|mailbox/i],
  ['table', /桌|table/i],
  ['chimney', /烟囱|chimney/i],
  ['stairs', /楼梯|stairs/i],
  ['window', /窗|window/i],
  ['door', /门|door/i],
];

export function roomPoint(room: MapRoom): Point {
  return {
    x: ORIGIN_X + room.x * MAP_CELL,
    y: ORIGIN_Y + room.y * MAP_CELL,
  };
}

export function seedFrom(text: string): number {
  let hash = 0;
  for (let index = 0; index < text.length; index += 1) {
    hash = (hash * 31 + text.charCodeAt(index)) | 0;
  }
  return Math.abs(hash);
}

function ruleForRoom(name: string) {
  return BUILDING_RULES.find((rule) => rule.pattern.test(name)) ?? null;
}

function exteriorAnchor(name: string, point: Point): Point {
  const offset = MAP_CELL * 1.15;
  if (/西侧|west of/i.test(name)) return { x: point.x + offset, y: point.y };
  if (/东侧|east of/i.test(name)) return { x: point.x - offset, y: point.y };
  if (/北侧|north of/i.test(name)) return { x: point.x, y: point.y + offset };
  if (/南侧|south of/i.test(name)) return { x: point.x, y: point.y - offset };
  if (/屋后|behind/i.test(name)) return { x: point.x - offset, y: point.y };
  return point;
}

function average(points: Point[]): Point {
  return {
    x: points.reduce((sum, point) => sum + point.x, 0) / points.length,
    y: points.reduce((sum, point) => sum + point.y, 0) / points.length,
  };
}

interface GroupedRoom {
  room: MapRoom;
  point: Point;
  interior: boolean;
  floor: number;
}

function layoutInterior(rooms: GroupedRoom[], state: MapState) {
  const ids = new Set(rooms.map((item) => item.room.id));
  const relative = new Map<string, Point>();
  const neighbours = new Map<string, Array<{ id: string; dx: number; dy: number }>>();
  for (const edge of state.edges) {
    if (!ids.has(edge.from) || !ids.has(edge.to) || !edgeIsAligned(state, edge)) continue;
    const vector = DIRECTION_VECTOR[edge.direction];
    if (!vector || (vector.x === 0 && vector.y === 0)) continue;
    const forward = neighbours.get(edge.from) ?? [];
    forward.push({ id: edge.to, dx: vector.x, dy: vector.y });
    neighbours.set(edge.from, forward);
    const backward = neighbours.get(edge.to) ?? [];
    backward.push({ id: edge.from, dx: -vector.x, dy: -vector.y });
    neighbours.set(edge.to, backward);
  }

  const queue: string[] = [];
  for (const item of rooms) {
    if (relative.has(item.room.id)) continue;
    const placed = [...relative.values()];
    const start = placed.length
      ? { x: Math.max(...placed.map((point) => point.x)) + 1, y: 0 }
      : { x: 0, y: 0 };
    relative.set(item.room.id, start);
    queue.push(item.room.id);
    while (queue.length) {
      const current = queue.shift()!;
      const base = relative.get(current)!;
      for (const next of neighbours.get(current) ?? []) {
        if (relative.has(next.id)) continue;
        relative.set(next.id, { x: base.x + next.dx, y: base.y + next.dy });
        queue.push(next.id);
      }
    }
  }
  return relative;
}

export function collectBuildings(state: MapState): Building[] {
  const groups = new Map<string, { rule: BuildingRule; rooms: GroupedRoom[] }>();

  for (const room of Object.values(state.rooms)) {
    const rule = ruleForRoom(room.name);
    if (!rule) continue;
    const group = groups.get(rule.id) ?? { rule, rooms: [] };
    group.rooms.push({
      room,
      point: roomPoint(room),
      interior: rule.interior.test(room.name),
      floor: Number.isFinite(room.floor) ? room.floor : 0,
    });
    groups.set(rule.id, group);
  }

  const buildings: Building[] = [];
  for (const { rule, rooms } of groups.values()) {
    const floors = Array.from(new Set(rooms.map((room) => room.floor))).sort(
      (a, b) => a - b
    );
    const interiorRooms = rooms.filter((room) => room.interior);
    const baseCenter = average(
      (interiorRooms.length ? interiorRooms : rooms).map((room) => room.point)
    );

    for (const floor of floors) {
      const floorRooms = rooms.filter((room) => room.floor === floor);
      const floorInterior = floorRooms.filter((room) => room.interior);
      if (!floorInterior.length) {
        if (floor !== 0) continue;
        const xs = floorRooms.map((room) => room.point.x);
        const ys = floorRooms.map((room) => room.point.y);
        const center =
          floorRooms.length === 1
            ? exteriorAnchor(floorRooms[0].room.name, floorRooms[0].point)
            : average(floorRooms.map((room) => room.point));
        const width =
          floorRooms.length === 1
            ? MAP_CELL * 1.4
            : Math.max(MAP_CELL * 0.55, Math.max(...xs) - Math.min(...xs) - MAP_CELL * 0.4);
        const height =
          floorRooms.length === 1
            ? MAP_CELL * 1.3
            : Math.max(MAP_CELL * 0.55, Math.max(...ys) - Math.min(...ys) - MAP_CELL * 0.4);
        buildings.push({
          id: `${rule.id}@${floor}`,
          baseId: rule.id,
          label: rule.label,
          bounds: { x: center.x - width / 2, y: center.y - height / 2, width, height },
          interior: false,
          doorSide: rule.doorSide,
          rooms: [],
          floor,
          floors,
        });
        continue;
      }

      const padding = 14;
      const cellWidth = MAP_CELL * 0.92;
      const cellHeight = MAP_CELL * 0.72;
      const relative = layoutInterior(floorInterior, state);
      const minRelX = Math.min(...[...relative.values()].map((point) => point.x));
      const minRelY = Math.min(...[...relative.values()].map((point) => point.y));
      const maxRelX = Math.max(...[...relative.values()].map((point) => point.x));
      const maxRelY = Math.max(...[...relative.values()].map((point) => point.y));
      const layoutWidth = (maxRelX - minRelX + 1) * cellWidth;
      const layoutHeight = (maxRelY - minRelY + 1) * cellHeight;
      const interiorCenter = average(floorInterior.map((room) => room.point));
      const exteriorPoints = floorRooms
        .filter((room) => !room.interior)
        .map((room) => room.point);
      const containsExterior = (center: Point) =>
        exteriorPoints.some(
          (point) =>
            point.x > center.x - layoutWidth / 2 - 8 &&
            point.x < center.x + layoutWidth / 2 + 8 &&
            point.y > center.y - layoutHeight / 2 - 8 &&
            point.y < center.y + layoutHeight / 2 + 8
        );
      let center = floor === 0 ? interiorCenter : baseCenter;
      if (floor === 0) {
        let bestDistance = Number.POSITIVE_INFINITY;
        for (let dy = -4; dy <= 4; dy += 1) {
          for (let dx = -4; dx <= 4; dx += 1) {
            const candidate = {
              x: interiorCenter.x + dx * cellWidth * 0.5,
              y: interiorCenter.y + dy * cellHeight * 0.5,
            };
            const distance = Math.abs(dx) + Math.abs(dy);
            if (distance >= bestDistance || containsExterior(candidate)) continue;
            bestDistance = distance;
            center = candidate;
          }
        }
      }

      const roomCells = floorInterior.map((room) => {
        const rel = relative.get(room.room.id)!;
        return {
          id: room.room.id,
          name: room.room.name,
          label: roomLabel(state, room.room.id),
          floor,
          bounds: {
            x: center.x - layoutWidth / 2 + (rel.x - minRelX) * cellWidth,
            y: center.y - layoutHeight / 2 + (rel.y - minRelY) * cellHeight,
            width: cellWidth,
            height: cellHeight,
          },
        };
      });
      const minX = Math.min(...roomCells.map((room) => room.bounds.x));
      const maxX = Math.max(...roomCells.map((room) => room.bounds.x + room.bounds.width));
      const minY = Math.min(...roomCells.map((room) => room.bounds.y));
      const maxY = Math.max(...roomCells.map((room) => room.bounds.y + room.bounds.height));
      buildings.push({
        id: `${rule.id}@${floor}`,
        baseId: rule.id,
        label: rule.label,
        bounds: {
          x: minX - padding,
          y: minY - padding,
          width: maxX - minX + padding * 2,
          height: maxY - minY + padding * 2,
        },
        interior: true,
        doorSide: rule.doorSide,
        rooms: roomCells,
        floor,
        floors,
      });
    }
  }
  return buildings;
}

export function terrainPatches(
  name: string,
  description: string,
  point: Point,
  seed: number
): TerrainPatch[] {
  const isBuilding = BUILDING_RULES.some((rule) => rule.pattern.test(name));
  let matched = TERRAIN_PATTERNS.filter(([, pattern]) => pattern.test(name));
  if (!matched.length && !isBuilding) {
    matched = TERRAIN_PATTERNS.filter(([, pattern]) => pattern.test(description));
  }
  if (isBuilding) {
    matched = matched.filter(
      ([kind]) => kind === 'clearing' && /空地|草地|clearing|field/i.test(description)
    );
  }
  return matched.map(([kind]) => ({ kind, point, seed }));
}

export function objectKinds(name: string, description: string): ObjectKind[] {
  const text = `${name} ${description}`;
  const isBuilding = BUILDING_RULES.some((rule) => rule.pattern.test(name));
  return OBJECT_PATTERNS.filter(
    ([kind, pattern]) =>
      pattern.test(text) && !(isBuilding && (kind === 'window' || kind === 'door'))
  ).map(([kind]) => kind);
}
