import {
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import type { MapState } from '../map';
import {
  MAP_HEIGHT,
  MAP_WIDTH,
  OBJECT_LABEL,
  TERRAIN_LABEL,
  collectBuildings,
  objectKinds,
  roomPoint,
  seedFrom,
  terrainPatches,
  type Building,
  type ObjectKind,
  type Point,
  type TerrainPatch,
} from '../map-world';

interface MapPanelProps {
  map: MapState;
  currentRoom: string;
  onClear: () => void;
}

const TREE_OFFSETS: Array<[number, number, number]> = [
  [-52, -28, 0.6],
  [-22, -46, 0.72],
  [22, -40, 0.62],
  [50, -18, 0.55],
  [-46, 20, 0.6],
  [12, 30, 0.55],
  [46, 26, 0.5],
];

const OBJECT_OFFSETS: Record<ObjectKind, Point> = {
  mailbox: { x: -32, y: 10 },
  table: { x: 24, y: 8 },
  chimney: { x: 30, y: -20 },
  stairs: { x: 24, y: 24 },
  window: { x: -26, y: -16 },
  door: { x: 26, y: 16 },
};

const DIRECTION_LABEL: Record<string, string> = {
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

const OPPOSITE: Record<string, string> = {
  north: 'south',
  south: 'north',
  east: 'west',
  west: 'east',
  northeast: 'southwest',
  northwest: 'southeast',
  southeast: 'northwest',
  southwest: 'northeast',
  up: 'down',
  down: 'up',
  in: 'out',
  out: 'in',
};

function Tree({ x, y, scale = 1 }: Point & { scale?: number }) {
  return (
    <g className="map-tree" transform={`translate(${x} ${y}) scale(${scale})`}>
      <path d="M0 -18 L-8 -1 L-3 -1 L-12 14 L12 14 L3 -1 L8 -1 Z" />
      <line x1="0" y1="14" x2="0" y2="23" />
    </g>
  );
}

function TerrainShape({ patch }: { patch: TerrainPatch }) {
  const { x, y } = patch.point;
  if (patch.kind === 'forest') {
    return (
      <g className="map-forest">
        {TREE_OFFSETS.map(([dx, dy, scale], index) => (
          <Tree
            key={`${dx}-${dy}`}
            x={x + dx}
            y={y + dy}
            scale={scale + ((patch.seed + index * 13) % 15) / 100}
          />
        ))}
      </g>
    );
  }
  if (patch.kind === 'cliff') {
    return (
      <g className="map-cliff" transform={`translate(${x} ${y + 40}) scale(0.72)`}>
        <path d="M-104 42 L-82 24 L-60 35 L-37 13 L-12 29 L13 7 L38 25 L61 15 L85 31 L106 21" />
        <path d="M-82 24 l-3 13 M-37 13 l-3 15 M13 7 l-2 17 M61 15 l-2 15" />
      </g>
    );
  }
  if (patch.kind === 'water') {
    return (
      <g className="map-water" transform={`translate(${x} ${y + 38}) scale(0.72)`}>
        <path d="M-112 31 C-82 13 -51 47 -21 29 S 40 11 70 31 S 100 45 121 25" />
        <path d="M-103 44 C-73 27 -43 57 -13 41 S 40 25 70 43" />
      </g>
    );
  }
  return (
    <g className="map-grass" transform={`translate(${x} ${y})`}>
      <path d="M-38 28 l4 -11 l4 11 M-13 34 l4 -10 l4 10 M15 27 l4 -12 l4 12 M38 35 l3 -9 l3 9" />
    </g>
  );
}

function ObjectShape({ kind, point }: { kind: ObjectKind; point: Point }) {
  const { x, y } = point;
  if (kind === 'mailbox') {
    return (
      <g className="map-object" transform={`translate(${x} ${y})`}>
        <line x1="0" y1="4" x2="0" y2="22" />
        <path d="M-12 -10 L10 -10 L12 -3 L10 4 L-12 4 Z" />
        <path d="M12 -7 L20 -7 L20 1" />
      </g>
    );
  }
  if (kind === 'table') {
    return (
      <g className="map-object" transform={`translate(${x} ${y})`}>
        <rect x="-13" y="-8" width="26" height="16" />
        <line x1="-10" y1="8" x2="-10" y2="14" />
        <line x1="10" y1="8" x2="10" y2="14" />
      </g>
    );
  }
  if (kind === 'chimney') {
    return (
      <g className="map-object" transform={`translate(${x} ${y})`}>
        <rect x="-8" y="-8" width="16" height="16" />
        <line x1="-5" y1="-5" x2="5" y2="5" />
      </g>
    );
  }
  if (kind === 'stairs') {
    return (
      <g className="map-object" transform={`translate(${x} ${y})`}>
        <path d="M-15 -9 L15 -9 M-12 -4 L12 -4 M-9 1 L9 1 M-6 6 L6 6" />
      </g>
    );
  }
  if (kind === 'window') {
    return (
      <g className="map-object" transform={`translate(${x} ${y})`}>
        <rect x="-9" y="-6" width="18" height="12" />
        <line x1="0" y1="-6" x2="0" y2="6" />
      </g>
    );
  }
  return (
    <g className="map-object" transform={`translate(${x} ${y})`}>
      <path d="M-8 8 L-8 -5 L8 -5 L8 8" />
      <path d="M-8 8 A16 16 0 0 1 8 8" />
    </g>
  );
}

function BuildingShape({ building }: { building: Building }) {
  const { x, y, width, height } = building.bounds;
  const centerX = x + width / 2;
  const centerY = y + height / 2;
  const door = building.doorSide;
  const doorX = door === 'west' ? x : door === 'east' ? x + width : centerX;
  const doorY = door === 'north' ? y : door === 'south' ? y + height : centerY;
  const verticalDoor = door === 'west' || door === 'east';
  return (
    <g className={`map-building map-building-${building.id}`}>
      <rect className="map-building-fill" x={x} y={y} width={width} height={height} />
      <rect
        className="map-building-inner"
        x={x + 6}
        y={y + 6}
        width={width - 12}
        height={height - 12}
      />
      {building.rooms.map((room) => (
        <g key={room.name} className="map-room">
          <rect
            className="map-room-fill"
            x={room.bounds.x}
            y={room.bounds.y}
            width={room.bounds.width}
            height={room.bounds.height}
          />
          <text
            className="map-room-label"
            x={room.bounds.x + 6}
            y={room.bounds.y + 13}
            textAnchor="start"
          >
            {room.name}
          </text>
        </g>
      ))}
      <line
        className="map-building-gap"
        x1={verticalDoor ? doorX : doorX - 12}
        y1={verticalDoor ? doorY - 10 : doorY}
        x2={verticalDoor ? doorX : doorX + 12}
        y2={verticalDoor ? doorY + 10 : doorY}
      />
      <path
        className="map-building-door"
        d={
          verticalDoor
            ? `M ${doorX} ${doorY - 10} Q ${doorX + (door === 'west' ? 16 : -16)} ${doorY} ${doorX} ${doorY + 10}`
            : `M ${doorX - 10} ${doorY} Q ${doorX} ${doorY + (door === 'north' ? 16 : -16)} ${doorX + 10} ${doorY}`
        }
      />
      {!building.interior && (
        <path
          className="map-building-window"
          d={`M ${x + width * 0.28} ${y} l0 6 M ${x + width * 0.72} ${y} l0 6`}
        />
      )}
      <text className="map-building-label" x={centerX} y={y - 10} textAnchor="middle">
        {building.label}
      </text>
    </g>
  );
}

export function MapPanel({ map, currentRoom, onClear }: MapPanelProps) {
  const [selected, setSelected] = useState(currentRoom);
  const [dragging, setDragging] = useState(false);
  const viewportRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    left: number;
    top: number;
  } | null>(null);

  useEffect(() => {
    const viewport = viewportRef.current;
    const room = map.rooms[currentRoom];
    if (!viewport || !room) return;
    const point = roomPoint(room);
    const center = () => {
      viewport.scrollLeft = Math.max(0, point.x - viewport.clientWidth / 2);
      viewport.scrollTop = Math.max(0, point.y - viewport.clientHeight / 2);
    };
    const frame = requestAnimationFrame(center);
    const timer = window.setTimeout(center, 120);
    return () => {
      cancelAnimationFrame(frame);
      window.clearTimeout(timer);
    };
  }, [currentRoom]);

  useEffect(() => {
    if (map.rooms[currentRoom]) setSelected(currentRoom);
  }, [currentRoom]);

  const entries = Object.entries(map.rooms);
  if (!entries.length) {
    return (
      <section className="card map-card">
        <h3>地图</h3>
        <p className="map-empty">还没有走过的路。向北、向南或向东走一步，地图会自己画出来。</p>
      </section>
    );
  }

  const selectedName = map.rooms[selected] ? selected : entries[0][0];
  const selectedRoom = map.rooms[selectedName];
  const buildings = collectBuildings(map);
  const buildingPoints = new Map<string, Point>();
  for (const building of buildings) {
    for (const room of building.rooms) {
      buildingPoints.set(room.name, {
        x: room.bounds.x + room.bounds.width / 2,
        y: room.bounds.y + room.bounds.height / 2,
      });
    }
  }
  const pointFor = (name: string) =>
    buildingPoints.get(name) ?? roomPoint(map.rooms[name]);
  const selectedPoint = pointFor(selectedName);
  const patches = entries.flatMap(([name, room]) => {
    const point = pointFor(name);
    return terrainPatches(name, room.description || '', point, seedFrom(name));
  });
  const objects = entries.flatMap(([name, room]) =>
    objectKinds(name, room.description || '').map((kind) => ({
      kind,
      point: {
        x: pointFor(name).x + OBJECT_OFFSETS[kind].x,
        y: pointFor(name).y + OBJECT_OFFSETS[kind].y,
      },
    }))
  );
  const nearby = Array.from(
    new Set([
      ...terrainPatches(
        selectedName,
        selectedRoom.description || '',
        selectedPoint,
        seedFrom(selectedName)
      ).map((patch) => TERRAIN_LABEL[patch.kind]),
      ...objectKinds(selectedName, selectedRoom.description || '').map(
        (kind) => OBJECT_LABEL[kind]
      ),
    ])
  );
  const exits = Array.from(
    new Set(
      map.edges.flatMap((edge) => {
        if (edge.from === selectedName) return [DIRECTION_LABEL[edge.direction]];
        if (edge.to === selectedName) return [DIRECTION_LABEL[OPPOSITE[edge.direction]]];
        return [];
      })
    )
  );

  const startDrag = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    if ((event.target as Element).closest('button')) return;
    const viewport = viewportRef.current;
    if (!viewport) return;
    dragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      left: viewport.scrollLeft,
      top: viewport.scrollTop,
    };
    viewport.setPointerCapture(event.pointerId);
    setDragging(true);
  };

  const moveDrag = (event: ReactPointerEvent<HTMLDivElement>) => {
    const viewport = viewportRef.current;
    const drag = dragRef.current;
    if (!viewport || !drag) return;
    viewport.scrollLeft = drag.left - (event.clientX - drag.startX);
    viewport.scrollTop = drag.top - (event.clientY - drag.startY);
  };

  const endDrag = (event: ReactPointerEvent<HTMLDivElement>) => {
    const viewport = viewportRef.current;
    if (viewport?.hasPointerCapture(event.pointerId)) {
      viewport.releasePointerCapture(event.pointerId);
    }
    dragRef.current = null;
    setDragging(false);
  };

  return (
    <section className="card map-card">
      <h3>
        探索地图
        <span className="map-count">{entries.length} 个地点</span>
        <button className="map-clear" type="button" onClick={onClear} title="清除已探索地图">
          清除
        </button>
      </h3>
      <div
        ref={viewportRef}
        className={`map-viewport${dragging ? ' dragging' : ''}`}
        role="region"
        aria-label="探索地图，可拖动查看"
        onPointerDown={startDrag}
        onPointerMove={moveDrag}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
      >
        <div className="map-canvas" style={{ width: MAP_WIDTH, height: MAP_HEIGHT }}>
          <svg
            className="map-world"
            width={MAP_WIDTH}
            height={MAP_HEIGHT}
            viewBox={`0 0 ${MAP_WIDTH} ${MAP_HEIGHT}`}
            aria-hidden="true"
          >
            <defs>
              <pattern id="map-grid" width="40" height="40" patternUnits="userSpaceOnUse">
                <path className="map-grid-line" d="M 40 0 L 0 0 0 40" />
              </pattern>
            </defs>
            <rect className="map-paper" width={MAP_WIDTH} height={MAP_HEIGHT} />
            <rect width={MAP_WIDTH} height={MAP_HEIGHT} fill="url(#map-grid)" />
            <g className="map-terrain">
              {patches.map((patch, index) => (
                <TerrainShape key={`${patch.kind}-${index}`} patch={patch} />
              ))}
            </g>
            <g className="map-roads">
              {map.edges.map((edge) => {
                if (!map.rooms[edge.from] || !map.rooms[edge.to]) return null;
                const from = pointFor(edge.from);
                const to = pointFor(edge.to);
                return (
                  <line
                    key={`${edge.from}-${edge.to}-${edge.direction}`}
                    className="map-road"
                    x1={from.x}
                    y1={from.y}
                    x2={to.x}
                    y2={to.y}
                  />
                );
              })}
            </g>
            <g className="map-buildings">
              {buildings.map((building) => (
                <BuildingShape key={building.id} building={building} />
              ))}
            </g>
            <g className="map-objects">
              {objects.map((object, index) => (
                <ObjectShape key={`${object.kind}-${index}`} {...object} />
              ))}
            </g>
            <g className="map-compass" transform={`translate(${MAP_WIDTH - 74} 74)`}>
              <path d="M0 -24 L8 12 L0 5 L-8 12 Z" />
              <text x="0" y="32" textAnchor="middle">
                北
              </text>
            </g>
          </svg>
          {entries.map(([name, room]) => {
            const point = pointFor(name);
            return (
              <button
                key={name}
                type="button"
                className={`map-record${name === currentRoom ? ' current' : ''}${
                  name === selectedName ? ' selected' : ''
                }`}
                style={{ left: point.x, top: point.y }}
                onClick={() => setSelected(name)}
                title={name}
                aria-label={`${name}，到访 ${room.visits} 次`}
              >
                <span className="map-record-dot" aria-hidden="true" />
                <span className="map-record-label">{name}</span>
              </button>
            );
          })}
        </div>
      </div>
      <div className="map-detail" aria-live="polite">
        <div className="map-detail-head">
          <strong>{selectedName}</strong>
          <span>
            {selectedName === currentRoom ? '当前 · ' : ''}
            到访 {selectedRoom.visits} 次
          </span>
        </div>
        <p className="map-description">
          {selectedRoom.description || '尚未记录场景描述；再次进入该地点后会补全。'}
        </p>
        {exits.length > 0 && <p className="map-exits">通路：{exits.join(' / ')}</p>}
        {nearby.length > 0 && <p className="map-exits">周边：{nearby.join(' / ')}</p>}
      </div>
      <p className="map-note">
        拖动地图查看 · 点击记录点查看场景 · 方框为建筑轮廓 · 折线为断崖 · 波浪为水流
      </p>
    </section>
  );
}
