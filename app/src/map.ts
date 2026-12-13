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
  x: number;
  y: number;
  visits: number;
  description?: string;
}

export interface MapEdge {
  from: string;
  to: string;
  direction: MoveDirection;
}

export interface MapState {
  rooms: Record<string, MapRoom>;
  edges: MapEdge[];
}

const STORAGE_KEY = 'zork1-cn-map-v1';

const VECTORS: Record<MoveDirection, { x: number; y: number }> = {
  north: { x: 0, y: -1 },
  south: { x: 0, y: 1 },
  east: { x: 1, y: 0 },
  west: { x: -1, y: 0 },
  northeast: { x: 1, y: -1 },
  northwest: { x: -1, y: -1 },
  southeast: { x: 1, y: 1 },
  southwest: { x: -1, y: 1 },
  up: { x: 0, y: -1 },
  down: { x: 0, y: 1 },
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
    const direct = COMMANDS[words[0]];
    if (direct) return direct;
    const stripped = words[0].replace(/^(往|向|朝)/, '').replace(/走$/, '');
    return COMMANDS[stripped] ?? null;
  }
  if (['go', 'walk', 'run', 'move'].includes(words[0])) {
    return COMMANDS[words[1]] ?? null;
  }
  if (['enter', 'in'].includes(words[0])) return 'in';
  if (['exit', 'leave', 'out'].includes(words[0])) return 'out';
  return null;
}

export function emptyMap(): MapState {
  return { rooms: {}, edges: [] };
}

export function loadMap(): MapState {
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
    if (!parsed || typeof parsed !== 'object' || !parsed.rooms || !Array.isArray(parsed.edges)) {
      return emptyMap();
    }
    const rooms: Record<string, MapRoom> = {};
    for (const [name, value] of Object.entries(parsed.rooms as Record<string, any>)) {
      if (!value || !Number.isFinite(value.x) || !Number.isFinite(value.y)) continue;
      rooms[name] = {
        x: Number(value.x),
        y: Number(value.y),
        visits: Number.isFinite(value.visits) ? Number(value.visits) : 1,
        ...(typeof value.description === 'string' && value.description.trim()
          ? { description: value.description.trim() }
          : {}),
      };
    }
    const edges = (parsed.edges as any[]).filter(
      (edge): edge is MapEdge =>
        Boolean(edge) &&
        typeof edge.from === 'string' &&
        typeof edge.to === 'string' &&
        typeof edge.direction === 'string'
    );
    return { rooms, edges };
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

function occupied(state: MapState, x: number, y: number, except?: string) {
  return Object.entries(state.rooms).some(
    ([name, room]) => name !== except && room.x === x && room.y === y
  );
}

function findFreeCell(state: MapState, x: number, y: number) {
  if (!occupied(state, x, y)) return { x, y };
  for (let radius = 1; radius < 20; radius += 1) {
    for (let dy = -radius; dy <= radius; dy += 1) {
      for (let dx = -radius; dx <= radius; dx += 1) {
        if (Math.abs(dx) !== radius && Math.abs(dy) !== radius) continue;
        if (!occupied(state, x + dx, y + dy)) return { x: x + dx, y: y + dy };
      }
    }
  }
  return { x, y };
}

export function recordVisit(
  state: MapState,
  room: string,
  from?: string,
  direction?: MoveDirection | null,
  description?: string
): MapState {
  if (!room) return state;
  const rooms = { ...state.rooms };
  const edges = state.edges.slice();

  const trimmedDescription = description?.trim();
  const nextDescription = preferredDescription(rooms[room]?.description, trimmedDescription);
  if (!rooms[room]) {
    const anchor = from ? rooms[from] : undefined;
    const vector = direction ? VECTORS[direction] : null;
    const position = findFreeCell(
      state,
      anchor && vector ? anchor.x + vector.x : 0,
      anchor && vector ? anchor.y + vector.y : 0
    );
    rooms[room] = {
      ...position,
      visits: 1,
      ...(nextDescription ? { description: nextDescription } : {}),
    };
  } else {
    rooms[room] = {
      ...rooms[room],
      visits: rooms[room].visits + 1,
      ...(nextDescription ? { description: nextDescription } : {}),
    };
  }

  if (from && direction && from !== room) {
    const exists = edges.some(
      (edge) =>
        edge.from === from && edge.to === room && edge.direction === direction
    );
    if (!exists) edges.push({ from, to: room, direction });
  }

  return { rooms, edges };
}

export function setRoomDescription(
  state: MapState,
  room: string,
  description?: string
): MapState {
  const trimmed = description?.trim();
  const next = preferredDescription(state.rooms[room]?.description, trimmed);
  if (!room || !next || !state.rooms[room] || state.rooms[room].description === next) {
    return state;
  }
  return {
    ...state,
    rooms: {
      ...state.rooms,
      [room]: { ...state.rooms[room], description: next },
    },
  };
}

export function clearMap(): MapState {
  const next = emptyMap();
  saveMap(next);
  return next;
}
