import type { MapRoom, MapState } from './map';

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

export interface Building {
  id: string;
  label: string;
  bounds: Bounds;
  interior: boolean;
  doorSide: 'west' | 'east' | 'north' | 'south';
  rooms: string[];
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
    pattern: /白房子|屋后|厨房|客厅|阁楼|地窖|white house|west of house|north of house|south of house|east of house|behind house|kitchen|living room|attic|cellar/i,
    interior: /厨房|客厅|阁楼|地窖|kitchen|living room|attic|cellar/i,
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

export function collectBuildings(state: MapState): Building[] {
  const groups = new Map<
    string,
    { rule: BuildingRule; rooms: Array<{ name: string; point: Point; interior: boolean }> }
  >();

  for (const [name, room] of Object.entries(state.rooms)) {
    const rule = ruleForRoom(name);
    if (!rule) continue;
    const group = groups.get(rule.id) ?? { rule, rooms: [] };
    group.rooms.push({
      name,
      point: roomPoint(room),
      interior: rule.interior.test(name),
    });
    groups.set(rule.id, group);
  }

  return Array.from(groups.values()).map(({ rule, rooms }) => {
    const interiorRooms = rooms.filter((room) => room.interior);
    let center: Point;
    let width: number;
    let height: number;
    if (interiorRooms.length) {
      center = average(interiorRooms.map((room) => room.point));
      const xs = interiorRooms.map((room) => room.point.x);
      const ys = interiorRooms.map((room) => room.point.y);
      width = Math.max(MAP_CELL * 1.9, Math.max(...xs) - Math.min(...xs) + MAP_CELL * 1.3);
      height = Math.max(MAP_CELL * 1.5, Math.max(...ys) - Math.min(...ys) + MAP_CELL * 1.1);
    } else if (rooms.length === 1) {
      center = exteriorAnchor(rooms[0].name, rooms[0].point);
      width = MAP_CELL * 1.4;
      height = MAP_CELL * 1.3;
    } else {
      const xs = rooms.map((room) => room.point.x);
      const ys = rooms.map((room) => room.point.y);
      const minX = Math.min(...xs);
      const maxX = Math.max(...xs);
      const minY = Math.min(...ys);
      const maxY = Math.max(...ys);
      center = { x: (minX + maxX) / 2, y: (minY + maxY) / 2 };
      width = Math.max(MAP_CELL * 0.55, maxX - minX - MAP_CELL * 0.4);
      height = Math.max(MAP_CELL * 0.55, maxY - minY - MAP_CELL * 0.4);
    }

    return {
      id: rule.id,
      label: rule.label,
      bounds: {
        x: center.x - width / 2,
        y: center.y - height / 2,
        width,
        height,
      },
      interior: interiorRooms.length > 0,
      doorSide: rule.doorSide,
      rooms: rooms.map((room) => room.name),
    };
  });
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
