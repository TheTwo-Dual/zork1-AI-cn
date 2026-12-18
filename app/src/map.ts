export type MoveDirection =
  | 'north'
  | 'south'
  | 'east'
  | 'west'
  | 'northeast'
  | 'northwest'
  | 'southeast'
  | 'southwest'
  | 'up'
  | 'down'
  | 'in'
  | 'out';

export interface MapRoom {
  id: string;
  name: string;
  source?: string;
  objectId?: number;
  x: number;
  y: number;
  floor: number;
  visits: number;
  description?: string;
  step?: number;
  direction?: MoveDirection;
}

export interface MapBlockedMove {
  roomId: string;
  direction: MoveDirection;
  count: number;
}

export interface MapEdge {
  from: string;
  to: string;
  direction: MoveDirection;
  step?: number;
  count?: number;
}

export interface MapState {
  rooms: Record<string, MapRoom>;
  edges: MapEdge[];
  currentRoomId?: string;
  blockedMoves?: MapBlockedMove[];
  stepCount?: number;
}

// v1 maps may contain same-named rooms merged without object ids; start clean.
const STORAGE_KEY = 'zork1-cn-map-v2';

const VECTORS: Record<MoveDirection, { x: number; y: number }> = {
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

const COMMANDS: Record<string, MoveDirection> = {
  n: 'north',
  north: 'north',
  s: 'south',
  south: 'south',
  e: 'east',
  east: 'east',
  w: 'west',
  west: 'west',
  ne: 'northeast',
  northeast: 'northeast',
  nw: 'northwest',
  northwest: 'northwest',
  se: 'southeast',
  southeast: 'southeast',
  sw: 'southwest',
  southwest: 'southwest',
  u: 'up',
  up: 'up',
  d: 'down',
  down: 'down',
  enter: 'in',
  in: 'in',
  exit: 'out',
  out: 'out',
  北: 'north',
  南: 'south',
  东: 'east',
  西: 'west',
  东北: 'northeast',
  西北: 'northwest',
  东南: 'southeast',
  西南: 'southwest',
  上: 'up',
  下: 'down',
  进入: 'in',
  进去: 'in',
  离开: 'out',
  出去: 'out',
};

export function directionFromCommand(command?: string): MoveDirection | null {
  if (!command) return null;
  const words = command.trim().toLowerCase().split(/\s+/);
  if (words.length === 1) {
    if (['climb', 'clamber', 'ascend'].includes(words[0])) return 'up';
    if (words[0] === 'descend') return 'down';
    const direct = COMMANDS[words[0]];
    if (direct) return direct;
    const stripped = words[0].replace(/^(往|向|朝)/, '').replace(/走$/, '');
    return COMMANDS[stripped] ?? null;
  }
  if (['climb', 'clamber', 'ascend'].includes(words[0])) {
    return words[1] === 'down' ? 'down' : 'up';
  }
  if (words[0] === 'descend') return 'down';
  if (['go', 'walk', 'run', 'move'].includes(words[0])) {
    return COMMANDS[words[1]] ?? null;
  }
  if (['enter', 'in'].includes(words[0])) return 'in';
  if (['exit', 'leave', 'out'].includes(words[0])) return 'out';
  return null;
}

export function floorFromName(name: string): number {
  if (/阁楼|楼上|树上|树顶|upstairs|attic|up a tree|treetop/i.test(name)) return 1;
  if (/地窖|地下室|cellar|basement/i.test(name)) return -1;
  return 0;
}

export function emptyMap(): MapState {
  return { rooms: {}, edges: [] };
}

const UP_A_TREE = /^(?:树上|树顶|树冠|up a tree|treetop)$/i;
const FOREST_PATH = /^(?:森林小径|林中小径|forest path)$/i;

function isUpATree(room: MapRoom): boolean {
  return UP_A_TREE.test(room.name) || /^up a tree$/i.test(room.source ?? '');
}

function isForestPath(room: MapRoom): boolean {
  return FOREST_PATH.test(room.name) || /^forest path$/i.test(room.source ?? '');
}

// Older maps recorded climb commands without a direction, which left the tree
// on the ground floor in a free cell instead of above Forest Path.
export function repairMap(state: MapState): MapState {
  const trees = Object.values(state.rooms).filter(isUpATree);
  if (!trees.length) return state;
  const anchors = Object.values(state.rooms).filter(isForestPath);
  const anchor = anchors.find((room) => room.floor === 0) ?? anchors[0];
  const rooms = { ...state.rooms };
  const edges = state.edges.slice();
  for (const tree of trees) {
    const next = {
      ...tree,
      floor: 1,
      ...(anchor ? { x: anchor.x, y: anchor.y } : {}),
    };
    if (next.floor !== tree.floor || next.x !== tree.x || next.y !== tree.y) {
      rooms[tree.id] = next;
    }
    if (
      anchor &&
      !edges.some(
        (edge) => edge.from === anchor.id && edge.to === tree.id && edge.direction === 'up'
      )
    ) {
      edges.push({ from: anchor.id, to: tree.id, direction: 'up' });
    }
  }
  return edges.length === state.edges.length
    ? { ...state, rooms }
    : { ...state, rooms, edges };
}

export function edgeIsAligned(state: MapState, edge: MapEdge): boolean {
  const from = state.rooms[edge.from];
  const to = state.rooms[edge.to];
  if (!from || !to) return false;
  if (edge.direction === 'up' || edge.direction === 'down') return true;
  if (edge.direction === 'in' || edge.direction === 'out') return true;
  const vector = VECTORS[edge.direction];
  return Boolean(vector) && to.x === from.x + vector.x && to.y === from.y + vector.y;
}

export function findRoomId(state: MapState, name: string, objectId?: number): string | undefined {
  if (objectId !== undefined && Number.isFinite(objectId)) {
    return Object.values(state.rooms).find((room) => room.objectId === objectId)?.id;
  }
  return Object.values(state.rooms).find((room) => room.name === name)?.id;
}

const DIAGONAL_DIRECTIONS = new Set<MoveDirection>([
  'northeast',
  'northwest',
  'southeast',
  'southwest',
]);

export function isDisorientingLoop(
  state: MapState,
  fromId: string,
  toId: string,
  direction: MoveDirection
): boolean {
  if (!fromId || !toId || fromId === toId) return false;
  // The map deliberately draws only cardinal roads. A valid diagonal return
  // is therefore not evidence of a layout problem.
  if (DIAGONAL_DIRECTIONS.has(direction)) return false;
  return !edgeIsAligned(state, { from: fromId, to: toId, direction });
}

function resolveRoom(state: MapState, key?: string, preferredId?: string): MapRoom | undefined {
  if (!key) return undefined;
  if (preferredId && state.rooms[preferredId]?.name === key) {
    return state.rooms[preferredId];
  }
  if (state.currentRoomId && state.rooms[state.currentRoomId]?.name === key) {
    return state.rooms[state.currentRoomId];
  }
  if (state.rooms[key]) return state.rooms[key];
  return Object.values(state.rooms).find((room) => room.name === key);
}

export function roomLabel(state: MapState, id: string): string {
  return state.rooms[id]?.name || '';
}

export function loadMap(): MapState {
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
    if (!parsed || typeof parsed !== 'object' || !parsed.rooms || !Array.isArray(parsed.edges)) {
      return emptyMap();
    }

    const rooms: Record<string, MapRoom> = {};
    const legacyIds = new Map<string, string>();
    const validDirections = new Set(Object.keys(VECTORS));
    for (const [key, value] of Object.entries(parsed.rooms as Record<string, any>)) {
      if (!value || !Number.isFinite(value.x) || !Number.isFinite(value.y)) continue;
      const name =
        typeof value.name === 'string' && value.name.trim() ? value.name.trim() : key;
      let id = typeof value.id === 'string' && value.id.trim() ? value.id.trim() : key;
      if (rooms[id]) {
        let suffix = 2;
        while (rooms[`${id}#${suffix}`]) suffix += 1;
        id = `${id}#${suffix}`;
      }
      rooms[id] = {
        id,
        name,
        ...(typeof value.source === 'string' && value.source.trim()
          ? { source: value.source.trim() }
          : {}),
        ...(Number.isFinite(value.objectId) && Number(value.objectId) > 0
          ? { objectId: Number(value.objectId) }
          : {}),
        x: Number(value.x),
        y: Number(value.y),
        floor: Number.isFinite(value.floor) ? Number(value.floor) : floorFromName(name),
        visits: Number.isFinite(value.visits) ? Number(value.visits) : 1,
        ...(typeof value.description === 'string' && value.description.trim()
          ? { description: value.description.trim() }
          : {}),
        ...(Number.isFinite(value.step) ? { step: Math.max(0, Number(value.step)) } : {}),
        ...(validDirections.has(value.direction) ? { direction: value.direction } : {}),
      };
      if (!legacyIds.has(key)) legacyIds.set(key, id);
      if (!legacyIds.has(name)) legacyIds.set(name, id);
    }

    const edgeKeys = new Set<string>();
    const edges: MapEdge[] = [];
    for (const edge of parsed.edges as any[]) {
      if (!edge || typeof edge.from !== 'string' || typeof edge.to !== 'string') continue;
      const from = legacyIds.get(edge.from) ?? edge.from;
      const to = legacyIds.get(edge.to) ?? edge.to;
      if (!rooms[from] || !rooms[to] || typeof edge.direction !== 'string') continue;
      const key = `${from}\u0000${to}\u0000${edge.direction}`;
      if (edgeKeys.has(key)) continue;
      edgeKeys.add(key);
      edges.push({
        from,
        to,
        direction: edge.direction as MoveDirection,
        ...(Number.isFinite(edge.step) ? { step: Math.max(0, Number(edge.step)) } : {}),
        ...(Number.isFinite(edge.count) ? { count: Math.max(1, Number(edge.count)) } : {}),
      });
    }

    const blockedMoves: MapBlockedMove[] = [];
    if (Array.isArray(parsed.blockedMoves)) {
      for (const item of parsed.blockedMoves) {
        if (
          item &&
          typeof item.roomId === 'string' &&
          rooms[item.roomId] &&
          typeof item.direction === 'string' &&
          validDirections.has(item.direction)
        ) {
          const count = Number.isFinite(item.count) ? Math.max(1, Number(item.count)) : 1;
          blockedMoves.push({
            roomId: item.roomId,
            direction: item.direction as MoveDirection,
            count,
          });
        }
      }
    }

    const currentRoomId =
      typeof parsed.currentRoomId === 'string' && rooms[parsed.currentRoomId]
        ? parsed.currentRoomId
        : undefined;
    const stepCount = Number.isFinite(parsed.stepCount)
      ? Math.max(0, Number(parsed.stepCount))
      : Math.max(0, ...Object.values(rooms).map((room) => room.step ?? 0));
    return repairMap({
      rooms,
      edges,
      ...(currentRoomId ? { currentRoomId } : {}),
      ...(blockedMoves.length ? { blockedMoves } : {}),
      ...(stepCount ? { stepCount } : {}),
    });
  } catch {
    return emptyMap();
  }
}

export function saveMap(state: MapState) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Map persistence is best-effort.
  }
}

function preferredDescription(current?: string, next?: string) {
  if (!next) return current;
  if (!current) return next;
  return next.length > current.length ? next : current;
}

function preferredName(current: string, next: string) {
  if (!current) return next;
  if (/[\u3400-\u9fff]/.test(next) && !/[\u3400-\u9fff]/.test(current)) return next;
  return current;
}

function occupied(state: MapState, x: number, y: number, floor: number, except?: string) {
  return Object.values(state.rooms).some(
    (room) => room.id !== except && room.floor === floor && room.x === x && room.y === y
  );
}

function findFreeCell(state: MapState, x: number, y: number, floor: number) {
  if (!occupied(state, x, y, floor)) return { x, y };
  for (let radius = 1; radius < 20; radius += 1) {
    for (let dy = -radius; dy <= radius; dy += 1) {
      for (let dx = -radius; dx <= radius; dx += 1) {
        if (Math.abs(dx) !== radius && Math.abs(dy) !== radius) continue;
        if (!occupied(state, x + dx, y + dy, floor)) return { x: x + dx, y: y + dy };
      }
    }
  }
  return { x, y };
}

function latestStep(state: MapState) {
  return Math.max(
    Number.isFinite(state.stepCount) ? state.stepCount! : 0,
    ...Object.values(state.rooms).map((room) => room.step ?? 0)
  );
}

function nextRoomId(state: MapState, name: string) {
  if (!state.rooms[name]) return name;
  let suffix = 2;
  while (state.rooms[`${name}#${suffix}`]) suffix += 1;
  return `${name}#${suffix}`;
}

export function recordVisit(
  state: MapState,
  room: string,
  from?: string,
  direction?: MoveDirection | null,
  description?: string,
  fromId?: string,
  source?: string,
  objectId?: number
): MapState {
  if (!room) return state;
  const rooms = { ...state.rooms };
  const edges = state.edges.slice();
  const trimmedDescription = description?.trim();
  const sourceKey = source?.trim();
  const objectKey = Number.isFinite(objectId) && Number(objectId) > 0 ? Number(objectId) : undefined;
  const fromRoom = resolveRoom(state, from, fromId);
  const step = fromRoom && direction ? latestStep(state) + 1 : undefined;
  const vertical = direction === 'up' || direction === 'down';
  const floorDelta = direction === 'up' ? 1 : direction === 'down' ? -1 : 0;
  const vector = direction ? VECTORS[direction] : null;

  const targetFloor = fromRoom
    ? vertical
      ? fromRoom.floor + floorDelta
      : fromRoom.floor
    : floorFromName(room);
  const targetX = fromRoom
    ? vertical
      ? fromRoom.x
      : fromRoom.x + (vector?.x ?? 0)
    : 0;
  const targetY = fromRoom
    ? vertical
      ? fromRoom.y
      : fromRoom.y + (vector?.y ?? 0)
    : 0;

  let target: MapRoom | undefined;
  if (objectKey !== undefined) {
    // Object ids are authoritative: different objects can share the same name
    // (Forest/Clearing), and the same object can be reached from several sides.
    target = Object.values(rooms).find((item) => item.objectId === objectKey);
    if (!target) {
      // Attach an object id to a pre-object-id map entry only when it is
      // unambiguous and occupies the expected cell.
      const legacy = Object.values(rooms).filter(
        (item) =>
          item.objectId === undefined &&
          item.floor === targetFloor &&
          item.x === targetX &&
          item.y === targetY &&
          (sourceKey
            ? item.source === sourceKey || (!item.source && item.name === room)
            : item.name === room)
      );
      if (legacy.length === 1) target = legacy[0];
    }
  } else {
    if (fromRoom && direction) {
      const edge = edges.find(
        (item) =>
          item.from === fromRoom.id &&
          item.direction === direction &&
          rooms[item.to]?.name === room
      );
      if (edge) target = rooms[edge.to];
    }
    if (!target && fromRoom && direction) {
      target = Object.values(rooms).find(
        (item) =>
          item.name === room &&
          item.floor === targetFloor &&
          item.x === targetX &&
          item.y === targetY
      );
    }
    if (!target && fromRoom && direction && sourceKey) {
      target = Object.values(rooms).find(
        (item) =>
          item.source === sourceKey &&
          item.floor === targetFloor &&
          item.x === targetX &&
          item.y === targetY
      );
    }
    if (!target && fromRoom && direction && sourceKey && room !== fromRoom.name) {
      const sameSource = Object.values(rooms).filter(
        (item) => item.source === sourceKey && item.floor === targetFloor
      );
      if (sameSource.length === 1) {
        target = sameSource[0];
      } else if (trimmedDescription) {
        const sameDescription = sameSource.filter(
          (item) => item.description === trimmedDescription
        );
        if (sameDescription.length === 1) target = sameDescription[0];
      }
    }
    if (!target && fromRoom && !direction && fromRoom.name === room) {
      target = fromRoom;
    }
    if (!target && fromRoom && !direction && sourceKey && fromRoom.source === sourceKey) {
      target = fromRoom;
    }
    if (!target && !fromRoom) {
      if (state.currentRoomId && rooms[state.currentRoomId]?.name === room) {
        target = rooms[state.currentRoomId];
      }
      if (!target) {
        const candidates = Object.values(rooms).filter((item) => item.name === room);
        if (candidates.length === 1) target = candidates[0];
      }
      if (!target && sourceKey) {
        const candidates = Object.values(rooms).filter((item) => item.source === sourceKey);
        if (candidates.length === 1) target = candidates[0];
      }
    }
  }

  if (!target) {
    const floor = fromRoom
      ? vertical
        ? fromRoom.floor + floorDelta
        : fromRoom.floor
      : floorFromName(room);
    let position: { x: number; y: number };
    if (fromRoom && direction) {
      const proposed = {
        x: vertical ? fromRoom.x : fromRoom.x + (vector?.x ?? 0),
        y: vertical ? fromRoom.y : fromRoom.y + (vector?.y ?? 0),
      };
      position = occupied(state, proposed.x, proposed.y, floor)
        ? findFreeCell(state, proposed.x, proposed.y, floor)
        : proposed;
    } else {
      position = findFreeCell(state, 0, 0, floor);
    }
    target = {
      id: nextRoomId(state, room),
      name: room,
      ...(sourceKey ? { source: sourceKey } : {}),
      ...(objectKey !== undefined ? { objectId: objectKey } : {}),
      ...position,
      floor,
      visits: 1,
      ...(trimmedDescription ? { description: trimmedDescription } : {}),
      ...(step !== undefined ? { step, direction: direction! } : {}),
    };
    rooms[target.id] = target;
  } else {
    const nextDescription = preferredDescription(target.description, trimmedDescription);
    rooms[target.id] = {
      ...target,
      name: preferredName(target.name, room),
      ...(sourceKey && (!target.source || target.source === sourceKey)
        ? { source: sourceKey }
        : {}),
      ...(objectKey !== undefined && target.objectId === undefined
        ? { objectId: objectKey }
        : {}),
      visits: target.visits + 1,
      ...(nextDescription ? { description: nextDescription } : {}),
      ...(target.step === undefined && step !== undefined
        ? { step, direction: direction! }
        : {}),
    };
  }

  if (fromRoom && direction && fromRoom.id !== target.id) {
    const edgeIndex = edges.findIndex(
      (edge) =>
        edge.from === fromRoom.id && edge.to === target.id && edge.direction === direction
    );
    if (edgeIndex >= 0) {
      edges[edgeIndex] = {
        ...edges[edgeIndex],
        ...(step !== undefined ? { step } : {}),
        count: (edges[edgeIndex].count ?? 1) + 1,
      };
    } else {
      edges.push({
        from: fromRoom.id,
        to: target.id,
        direction,
        ...(step !== undefined ? { step } : {}),
        count: 1,
      });
    }
  }

  const blockedMoves = state.blockedMoves?.filter(
    (item) => !(item.roomId === fromRoom?.id && item.direction === direction)
  );

  const nextState = {
    rooms,
    edges,
    currentRoomId: target.id,
    ...(step !== undefined ? { stepCount: step } : {}),
    ...(blockedMoves?.length ? { blockedMoves } : {}),
  };
  return fromRoom && direction ? repairMap(nextState) : nextState;
}

export function recordBlockedMove(
  state: MapState,
  room: string,
  direction: MoveDirection,
  roomId?: string
): MapState {
  const target = resolveRoom(state, room, roomId);
  if (!target) return state;
  const blockedMoves = (state.blockedMoves ?? []).map((item) => ({ ...item }));
  const existing = blockedMoves.find(
    (item) => item.roomId === target.id && item.direction === direction
  );
  if (existing) {
    existing.count += 1;
  } else {
    blockedMoves.push({ roomId: target.id, direction, count: 1 });
  }
  return { ...state, blockedMoves };
}

export function setRoomDescription(
  state: MapState,
  room: string,
  description?: string
): MapState {
  const trimmed = description?.trim();
  const target = resolveRoom(state, room, state.currentRoomId);
  if (!target || !trimmed) return state;
  const next = preferredDescription(target.description, trimmed);
  if (!next || target.description === next) return state;
  return {
    ...state,
    rooms: {
      ...state.rooms,
      [target.id]: { ...target, description: next },
    },
  };
}

export function clearMap(): MapState {
  const next = emptyMap();
  saveMap(next);
  return next;
}
