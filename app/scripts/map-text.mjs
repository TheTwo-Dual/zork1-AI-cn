const DIRECTION_LABELS = {
  north: '北',
  south: '南',
  east: '东',
  west: '西',
  northeast: '东北',
  northwest: '西北',
  southeast: '东南',
  southwest: '西南',
  up: '上',
  down: '下',
  in: '进入',
  out: '离开',
};

const FLOOR_LABELS = {
  '-1': '地下一层',
  0: '一层',
  1: '二层',
  2: '三层',
};

function floorLabel(floor) {
  if (Number.isFinite(floor) && floor < -1) return `地下${Math.abs(floor)}层`;
  return FLOOR_LABELS[floor] ?? `${floor + 1}层`;
}

function directionLabel(direction) {
  return DIRECTION_LABELS[direction] ?? direction;
}

function roomSortKey(room) {
  return [Number(room.floor) || 0, Number(room.y) || 0, Number(room.x) || 0, room.name];
}

export function formatMapText(map, currentRoom = '', options = {}) {
  const rooms = Object.values(map?.rooms ?? {});
  if (!rooms.length) return '地图还是空的，还没有探索任何房间。';

  const byKey = new Map();
  for (const room of rooms) {
    if (room.id) byKey.set(room.id, room);
    if (room.name) byKey.set(room.name, room);
  }
  const resolveRoom = (value) => {
    if (!value) return null;
    return byKey.get(value) ?? map.rooms?.[value] ?? null;
  };
  const current =
    rooms.find((room) => currentRoom && room.name === currentRoom) ?? resolveRoom(map.currentRoomId);
  const currentId = current?.id;
  const edges = Array.isArray(map.edges) ? map.edges : [];
  const blocked = Array.isArray(map.blockedMoves) ? map.blockedMoves : [];
  const maxRooms = Number.isFinite(options.maxRooms) ? options.maxRooms : 120;
  const shown = rooms.sort(roomSortKey).slice(0, maxRooms);
  const shownIds = new Set(shown.map((room) => room.id));
  const floors = new Map();

  for (const room of shown) {
    const floor = Number(room.floor) || 0;
    if (!floors.has(floor)) floors.set(floor, []);
    floors.get(floor).push(room);
  }

  const lines = [
    `已探索地图：${rooms.length} 个房间${current ? `，当前在「${current.name}」` : ''}`,
  ];

  for (const floor of [...floors.keys()].sort((a, b) => a - b)) {
    lines.push('', `${floorLabel(floor)}：`);
    for (const room of floors.get(floor)) {
      const exits = edges
        .filter((edge) => resolveRoom(edge.from)?.id === room.id)
        .map((edge) => {
          const target = resolveRoom(edge.to);
          return target && shownIds.has(target.id)
            ? `${directionLabel(edge.direction)}→${target.name}`
            : null;
        })
        .filter(Boolean);
      const blockedHere = blocked
        .filter((item) => resolveRoom(item.roomId)?.id === room.id)
        .map((item) => `${directionLabel(item.direction)}（尝试 ${item.count ?? 1} 次）`);
      const parts = [
        `- ${room.name}${room.id === currentId ? '（当前）' : ''}`,
        `出口：${exits.length ? exits.join('、') : '无已记录出口'}`,
      ];
      if (blockedHere.length) parts.push(`受阻：${blockedHere.join('、')}`);
      lines.push(parts.join('；'));
    }
  }

  if (rooms.length > shown.length) {
    lines.push('', `（只显示前 ${shown.length} 个房间，还有 ${rooms.length - shown.length} 个未显示。）`);
  }

  return lines.join('\n');
}
