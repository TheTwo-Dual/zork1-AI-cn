import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { edgeIsAligned, roomLabel, type MapState } from '../map';
import { layoutRoomLabels } from '../map-labels';
import {
  ISO_TILE_HEIGHT,
  ISO_TILE_WIDTH,
  boundsOf,
  diamondPath,
  projectPoint,
  projectedPolygonPath,
  sortByDepth,
  type IsoPoint,
} from '../map-iso';
import {
  EXTERIOR_MARGIN,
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
  mailbox: { x: -24, y: 12 },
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

const BLOCKED_OFFSET: Record<string, Point> = {
  north: { x: 0, y: -30 },
  south: { x: 0, y: 30 },
  east: { x: 30, y: 0 },
  west: { x: -30, y: 0 },
  northeast: { x: 22, y: -22 },
  northwest: { x: -22, y: -22 },
  southeast: { x: 22, y: 22 },
  southwest: { x: -22, y: 22 },
  up: { x: 0, y: -30 },
  down: { x: 0, y: 30 },
  in: { x: 0, y: 30 },
  out: { x: 0, y: -30 },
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

const FLOOR_NAMES = ['一层', '二层', '三层', '四层', '五层', '六层', '七层', '八层', '九层'];
const ISO_WALL_HEIGHT = 56;
const ISO_INTERIOR_WALL_HEIGHT = 16;
const VIEW_PADDING = 110;
const MIN_VIEW_SCALE = 0.45;
const MAX_VIEW_SCALE = 2.6;
const ZOOM_STEP = 0.2;
const MIN_ZOOM = 0.6;
const MAX_ZOOM = 2.4;
const MIN_ZOOM_SCALE = 0.2;
const MAX_ZOOM_SCALE = 8;

function floorLabel(floor: number) {
  if (floor < 0) return `地下${Math.abs(floor)}层`;
  return FLOOR_NAMES[floor] || `${floor + 1}层`;
}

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
  const wash = (
    <circle
      className={`map-terrain-wash map-terrain-wash-${patch.kind}`}
      cx={x}
      cy={y}
      r={patch.kind === 'forest' ? 72 : 82}
      fill={`url(#map-wash-${patch.kind})`}
    />
  );
  if (patch.kind === 'forest') {
    return (
      <g className="map-forest">
        {wash}
        {TREE_OFFSETS.map(([dx, dy, scale], index) => (
          <Tree
            key={`${dx}-${dy}`}
            x={x + dx + (((patch.seed + index * 17) % 9) - 4)}
            y={y + dy + (((patch.seed + index * 23) % 7) - 3)}
            scale={scale + ((patch.seed + index * 13) % 15) / 100}
          />
        ))}
      </g>
    );
  }
  if (patch.kind === 'cliff') {
    return (
      <g className="map-cliff">
        {wash}
        <g transform={`translate(${x} ${y + 40}) scale(0.72)`}>
          <path d="M-104 42 L-82 24 L-60 35 L-37 13 L-12 29 L13 7 L38 25 L61 15 L85 31 L106 21" />
          <path d="M-82 24 l-3 13 M-37 13 l-3 15 M13 7 l-2 17 M61 15 l-2 15" />
        </g>
      </g>
    );
  }
  if (patch.kind === 'water') {
    return (
      <g className="map-water">
        {wash}
        <g transform={`translate(${x} ${y + 38}) scale(0.72)`}>
          <path d="M-112 31 C-82 13 -51 47 -21 29 S 40 11 70 31 S 100 45 121 25" />
          <path d="M-103 44 C-73 27 -43 57 -13 41 S 40 25 70 43" />
        </g>
      </g>
    );
  }
  return (
    <g className="map-grass">
      {wash}
      <g transform={`translate(${x} ${y})`}>
        <path d="M-38 28 l4 -11 l4 11 M-13 34 l4 -10 l4 10 M15 27 l4 -12 l4 12 M38 35 l3 -9 l3 9" />
      </g>
    </g>
  );
}

function ObjectShape({ kind, point }: { kind: ObjectKind; point: Point }) {
  const { x, y } = point;
  if (kind === 'mailbox') {
    return (
      <g className="map-object" transform={`translate(${x} ${y})`}>
        <line x1="0" y1="2" x2="0" y2="14" />
        <path d="M-7 -6 L6 -6 L8 -2 L6 3 L-7 3 Z" />
        <path d="M8 -4 L13 -4 L13 0" />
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
  const exteriorPoints = Object.values(building.exteriorPoints ?? {});
  const hasNorthPoint = exteriorPoints.some((point) => point.y < centerY - height / 2);
  const hasSouthPoint = exteriorPoints.some((point) => point.y > centerY + height / 2);
  const labelAbove = building.doorSide === 'south';
  const labelClearance = EXTERIOR_MARGIN + 56;
  const labelY = labelAbove
    ? y - (hasNorthPoint ? labelClearance : 18)
    : y + height + (hasSouthPoint ? labelClearance : 18);
  const door = building.doorSide;
  const doorX = door === 'west' ? x : door === 'east' ? x + width : centerX;
  const doorY = door === 'north' ? y : door === 'south' ? y + height : centerY;
  const verticalDoor = door === 'west' || door === 'east';
  const exterior = building.floor === 0;
  const windowY = door === 'north' ? y + height : y;
  const windowPositions = [x + width * 0.25, x + width * 0.75];
  const doorLabel =
    door === 'west'
      ? { x: x - 8, y: centerY + 3, anchor: 'end' as const }
      : door === 'east'
        ? { x: x + width + 8, y: centerY + 3, anchor: 'start' as const }
        : door === 'north'
          ? { x: centerX, y: y - 8, anchor: 'middle' as const }
          : { x: centerX, y: y + height + 14, anchor: 'middle' as const };
  return (
    <g className={`map-building map-building-${building.baseId}`}>
      <rect className="map-building-fill" x={x} y={y} width={width} height={height} />
      <rect
        className="map-building-inner"
        x={x + 6}
        y={y + 6}
        width={width - 12}
        height={height - 12}
      />
      {exterior && (
        <>
          <path
            className="map-building-roof"
            d={`M ${x + 12} ${y + 10} L ${x + width - 12} ${y + 10}`}
          />
          <path
            className="map-building-porch"
            d={
              door === 'west'
                ? `M ${x - 16} ${centerY - 12} L ${x - 16} ${centerY + 12}`
                : door === 'east'
                  ? `M ${x + width + 16} ${centerY - 12} L ${x + width + 16} ${centerY + 12}`
                  : door === 'north'
                    ? `M ${centerX - 12} ${y - 16} L ${centerX + 12} ${y - 16}`
                    : `M ${centerX - 12} ${y + height + 24} L ${centerX + 12} ${y + height + 24}`
            }
          />
        </>
      )}
      {building.rooms.map((room) => (
        <g key={room.id} className="map-room">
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
            {room.label}
          </text>
        </g>
      ))}
      {exterior && (
        <>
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
          <text
            className="map-building-fixture-label"
            x={doorLabel.x}
            y={doorLabel.y}
            textAnchor={doorLabel.anchor}
          >
            门
          </text>
          {windowPositions.map((windowX, index) => (
            <g key={windowX} className="map-building-window">
              <rect x={windowX - 8} y={windowY - 3} width={16} height={6} />
              <line x1={windowX} y1={windowY - 3} x2={windowX} y2={windowY + 3} />
              {index === 0 && (
                <text
                  className="map-building-fixture-label"
                  x={windowX}
                  y={windowY - 8}
                  textAnchor="middle"
                >
                  窗
                </text>
              )}
            </g>
          ))}
        </>
      )}
      <text className="map-building-label" x={centerX} y={labelY} textAnchor="middle">
        {building.label}
      </text>
    </g>
  );
}

function isoPolygon(points: IsoPoint[]): string {
  return `${points
    .map((point, index) => `${index === 0 ? 'M' : 'L'} ${point.x} ${point.y}`)
    .join(' ')} Z`;
}

function isoBuildingCenter(building: Building): IsoPoint {
  return projectPoint(
    {
      x: building.bounds.x + building.bounds.width / 2,
      y: building.bounds.y + building.bounds.height / 2,
    },
    building.floor
  );
}

function IsoTerrainShape({ patch, point }: { patch: TerrainPatch; point: Point }) {
  const washRadius = patch.kind === 'forest' ? 62 : 74;
  const wash = (
    <ellipse
      className={`map-terrain-wash map-terrain-wash-${patch.kind} map-iso-wash`}
      cx={point.x}
      cy={point.y}
      rx={washRadius}
      ry={washRadius * 0.5}
      fill={`url(#map-wash-${patch.kind})`}
    />
  );
  if (patch.kind === 'forest') {
    return (
      <g className="map-forest map-iso-forest">
        {wash}
        {TREE_OFFSETS.map(([dx, dy, scale], index) => {
          const treeX = point.x + dx * 0.9 + (((patch.seed + index * 17) % 9) - 4);
          const treeY = point.y + dy * 0.48 + (((patch.seed + index * 23) % 7) - 3);
          return (
            <g key={`${dx}-${dy}`}>
              <ellipse
                className="map-iso-shadow"
                cx={treeX}
                cy={treeY + 2}
                rx={10 * scale}
                ry={4 * scale}
              />
              <Tree x={treeX} y={treeY} scale={scale} />
            </g>
          );
        })}
      </g>
    );
  }
  if (patch.kind === 'cliff') {
    return (
      <g className="map-cliff map-iso-cliff">
        {wash}
        <path
          className="map-iso-cliff-face"
          d={`M ${point.x - 48} ${point.y + 2} L ${point.x - 34} ${point.y + 30} L ${point.x + 34} ${point.y + 30} L ${point.x + 48} ${point.y + 2}`}
        />
        <path
          className="map-cliff"
          d={`M ${point.x - 48} ${point.y + 2} L ${point.x - 34} ${point.y + 30} L ${point.x - 18} ${point.y + 18} L ${point.x - 4} ${point.y + 32} L ${point.x + 12} ${point.y + 17} L ${point.x + 28} ${point.y + 31} L ${point.x + 48} ${point.y + 2}`}
        />
      </g>
    );
  }
  if (patch.kind === 'water') {
    return (
      <g className="map-water map-iso-water">
        {wash}
        <path
          d={`M ${point.x - 66} ${point.y + 10} C ${point.x - 40} ${point.y - 8} ${point.x - 14} ${point.y + 22} ${point.x + 12} ${point.y + 4} S ${point.x + 50} ${point.y - 10} ${point.x + 72} ${point.y + 10}`}
        />
        <path
          d={`M ${point.x - 52} ${point.y + 22} C ${point.x - 28} ${point.y + 8} ${point.x - 2} ${point.y + 32} ${point.x + 22} ${point.y + 18} S ${point.x + 50} ${point.y + 8} ${point.x + 62} ${point.y + 20}`}
        />
      </g>
    );
  }
  return (
    <g className="map-grass map-iso-grass">
      {wash}
      <path
        d={`M ${point.x - 30} ${point.y + 16} l 4 -11 l 4 11 M ${point.x - 8} ${point.y + 22} l 4 -10 l 4 10 M ${point.x + 18} ${point.y + 14} l 4 -12 l 4 12`}
      />
    </g>
  );
}

function IsoObjectShape({ kind, point }: { kind: ObjectKind; point: Point }) {
  return (
    <g className="map-iso-object" transform={`translate(${point.x} ${point.y})`}>
      <ellipse className="map-iso-shadow" cx="0" cy="5" rx="14" ry="5" />
      <g transform="translate(0 -8)">
        <ObjectShape kind={kind} point={{ x: 0, y: 0 }} />
      </g>
    </g>
  );
}

function IsoBuildingShape({ building }: { building: Building }) {
  const { x, y, width, height } = building.bounds;
  const wallHeight = building.interior ? ISO_INTERIOR_WALL_HEIGHT : ISO_WALL_HEIGHT;
  const base = [
    projectPoint({ x, y }, building.floor),
    projectPoint({ x: x + width, y }, building.floor),
    projectPoint({ x: x + width, y: y + height }, building.floor),
    projectPoint({ x, y: y + height }, building.floor),
  ];
  const top = base.map((point) => ({ ...point, y: point.y - wallHeight }));
  const shadow = base.map((point) => ({ ...point, y: point.y + 8 }));
  const roofCenter = projectPoint({ x: x + width / 2, y: y + height / 2 }, building.floor);
  const roofTopCenter = { ...roofCenter, y: roofCenter.y - wallHeight };
  const roofDetail = top.map((point) => ({
    ...point,
    x: point.x + (roofTopCenter.x - point.x) * 0.18,
    y: point.y + (roofTopCenter.y - point.y) * 0.18,
  }));
  const wall = (a: IsoPoint, b: IsoPoint, c: IsoPoint, d: IsoPoint) =>
    isoPolygon([a, b, c, d]);
  const doorCenter = (() => {
    if (building.doorSide === 'west') return { x, y: y + height / 2 };
    if (building.doorSide === 'east') return { x: x + width, y: y + height / 2 };
    if (building.doorSide === 'north') return { x: x + width / 2, y };
    return { x: x + width / 2, y: y + height };
  })();
  const doorBase = projectPoint(doorCenter, building.floor);
  const doorTop = { x: doorBase.x, y: doorBase.y - wallHeight * 0.62 };
  const windowOnHorizontalWall = building.doorSide === 'west' || building.doorSide === 'east';
  const windowWorld = windowOnHorizontalWall
    ? [
        { x: x + width * 0.25, y: y + height },
        { x: x + width * 0.75, y: y + height },
      ]
    : [
        { x: x + width, y: y + height * 0.25 },
        { x: x + width, y: y + height * 0.75 },
      ];
  const windowCenters = windowWorld.map((point) => projectPoint(point, building.floor));
  const windowLines = windowWorld.map((point) => {
    const span = windowOnHorizontalWall ? { x: 7, y: 0 } : { x: 0, y: 7 };
    const start = projectPoint(
      { x: point.x - span.x, y: point.y - span.y },
      building.floor
    );
    const end = projectPoint({ x: point.x + span.x, y: point.y + span.y }, building.floor);
    return {
      start: { x: start.x, y: start.y - wallHeight * 0.55 },
      end: { x: end.x, y: end.y - wallHeight * 0.55 },
    };
  });
  const roofLabelY = roofCenter.y - wallHeight - 10;
  return (
    <g className={`map-building map-building-${building.baseId} map-iso-building`}>
      <path className="map-iso-building-shadow" d={isoPolygon(shadow)} />
      <path className="map-iso-building-base" d={isoPolygon(base)} />
      <path className="map-iso-wall map-iso-wall-east" d={wall(base[1], base[2], top[2], top[1])} />
      <path className="map-iso-wall map-iso-wall-south" d={wall(base[3], base[2], top[2], top[3])} />
      {!building.interior && (
        <>
          <path className="map-iso-roof" d={isoPolygon(top)} />
          <path className="map-iso-roof-detail" d={isoPolygon(roofDetail)} />
        </>
      )}
      {building.rooms.map((room) => (
        <path
          key={room.id}
          className="map-room-fill map-iso-room-fill"
          d={projectedPolygonPath(
            [
              { x: room.bounds.x, y: room.bounds.y },
              { x: room.bounds.x + room.bounds.width, y: room.bounds.y },
              { x: room.bounds.x + room.bounds.width, y: room.bounds.y + room.bounds.height },
              { x: room.bounds.x, y: room.bounds.y + room.bounds.height },
            ],
            building.floor
          )}
        />
      ))}
      {building.interior && (
        <path className="map-iso-cutaway" d={isoPolygon(top)} />
      )}
      {!building.interior && (
        <>
          <line
            className="map-building-door map-iso-door"
            x1={doorBase.x}
            y1={doorBase.y}
            x2={doorTop.x}
            y2={doorTop.y}
          />
          <text
            className="map-building-fixture-label map-iso-fixture"
            x={doorBase.x}
            y={doorBase.y + 12}
            textAnchor="middle"
          >
            门
          </text>
          {windowCenters.map((windowPoint, index) => (
            <g key={index} className="map-building-window map-iso-window">
              <line
                x1={windowLines[index].start.x}
                y1={windowLines[index].start.y}
                x2={windowLines[index].end.x}
                y2={windowLines[index].end.y}
              />
              {index === 0 && (
                <text
                  className="map-building-fixture-label map-iso-fixture"
                  x={windowPoint.x}
                  y={windowPoint.y - wallHeight * 0.55 - 5}
                  textAnchor="middle"
                >
                  窗
                </text>
              )}
            </g>
          ))}
        </>
      )}
      <text
        className="map-building-label map-iso-building-label"
        x={roofCenter.x}
        y={roofLabelY}
        textAnchor="middle"
      >
        {building.label}
      </text>
    </g>
  );
}

function IsoCurrentBeacon({ point }: { point: Point }) {
  return (
    <g className="map-current-beacon" transform={`translate(${point.x} ${point.y})`}>
      <ellipse className="map-current-beacon-ring" cx="0" cy="0" rx="24" ry="12" />
      <line className="map-current-beacon-line" x1="0" y1="-2" x2="0" y2="-54" />
      <circle className="map-current-beacon-head" cx="0" cy="-58" r="4" />
    </g>
  );
}

function IsoSelectionRing({ point }: { point: Point }) {
  return (
    <ellipse
      className="map-iso-selection"
      cx={point.x}
      cy={point.y}
      rx="22"
      ry="11"
    />
  );
}

function pointForId(map: MapState, buildings: Building[], id: string): Point {
  for (const building of buildings) {
    const exterior = building.exteriorPoints?.[id];
    if (exterior) return exterior;
    const room = building.rooms.find((item) => item.id === id);
    if (room) {
      return {
        x: room.bounds.x + room.bounds.width / 2,
        y: room.bounds.y + room.bounds.height / 2,
      };
    }
  }
  const room = map.rooms[id];
  return room ? roomPoint(room) : { x: MAP_WIDTH / 2, y: MAP_HEIGHT / 2 };
}

export function MapPanel({ map, currentRoom, onClear }: MapPanelProps) {
  const currentId =
    (map.currentRoomId && map.rooms[map.currentRoomId] && map.currentRoomId) ||
    Object.values(map.rooms).find((room) => room.name === currentRoom)?.id ||
    Object.keys(map.rooms)[0] ||
    '';
  const [selected, setSelected] = useState(currentId);
  const [floorByBase, setFloorByBase] = useState<Record<string, number>>({});
  const [globalFloor, setGlobalFloor] = useState<number | null>(null);
  const [dragging, setDragging] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [viewMode, setViewMode] = useState<'top' | 'iso'>('top');
  const isIso = viewMode === 'iso';
  const [viewportSize, setViewportSize] = useState({ width: 1000, height: 620 });
  const zoomAnchorRef = useRef<{ x: number; y: number } | null>(null);
  const viewportRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    left: number;
    top: number;
  } | null>(null);

  const allBuildings = useMemo(() => collectBuildings(map), [map]);
  const floorGroups = new Map<string, { label: string; floors: number[] }>();
  for (const building of allBuildings) {
    const group = floorGroups.get(building.baseId) ?? {
      label: building.label,
      floors: building.floors,
    };
    group.floors = Array.from(new Set([...group.floors, ...building.floors])).sort(
      (a, b) => a - b
    );
    floorGroups.set(building.baseId, group);
  }

  const currentBuilding = allBuildings.find(
    (building) =>
      building.rooms.some((room) => room.id === currentId) ||
      building.exteriorRoomIds.includes(currentId)
  );
  const activeGlobalFloor = globalFloor ?? map.rooms[currentId]?.floor ?? 0;
  const floorLevels = Array.from(
    new Set([
      ...Object.values(map.rooms).map((room) => room.floor),
      ...allBuildings.flatMap((building) => building.floors),
    ])
  ).sort((a, b) => a - b);
  const activeFloorFor = (baseId: string, floors: number[]) => {
    const override = floorByBase[baseId];
    if (override !== undefined && floors.includes(override) && override === activeGlobalFloor) {
      return override;
    }
    if (floors.includes(activeGlobalFloor)) return activeGlobalFloor;
    return floors.includes(0) ? 0 : floors[0];
  };

  const visibleBuildings = allBuildings.filter(
    (building) => building.floor === activeGlobalFloor
  );
  const pointFor = (id: string) => pointForId(map, visibleBuildings, id);
  const displayWorldPoint = (point: Point, floor = activeGlobalFloor): Point =>
    isIso ? projectPoint(point, floor) : point;
  const displayPointFor = (id: string) =>
    displayWorldPoint(pointFor(id), map.rooms[id]?.floor ?? activeGlobalFloor);
  const buildingCorners = (building: Building): Point[] => {
    const { x, y, width, height } = building.bounds;
    return [
      { x, y },
      { x: x + width, y },
      { x: x + width, y: y + height },
      { x, y: y + height },
    ].map((point) => displayWorldPoint(point, building.floor));
  };

  const buildingByRoom = new Map<string, Building>();
  for (const building of allBuildings) {
    for (const room of building.rooms) buildingByRoom.set(room.id, building);
    for (const id of building.exteriorRoomIds) buildingByRoom.set(id, building);
  }
  const visibleEntries = Object.entries(map.rooms).filter(([id, room]) => {
    const building = buildingByRoom.get(id);
    if (!building) return room.floor === activeGlobalFloor;
    return (
      activeFloorFor(building.baseId, building.floors) === room.floor &&
      room.floor === activeGlobalFloor
    );
  });
  const visibleIds = new Set(visibleEntries.map(([id]) => id));
  const selectedId = visibleIds.has(selected)
    ? selected
    : visibleIds.has(currentId)
      ? currentId
      : visibleEntries[0]?.[0] ?? '';
  const selectedRoom = map.rooms[selectedId];

  useEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport) return;
    const update = () =>
      setViewportSize({ width: viewport.clientWidth, height: viewport.clientHeight });
    update();
    const observer = new ResizeObserver(update);
    observer.observe(viewport);
    return () => observer.disconnect();
  }, []);

  const viewportWidth = viewportSize.width || 1000;
  const viewportHeight = viewportSize.height || 620;
  const worldPoints = visibleEntries.map(([id]) => displayPointFor(id));
  for (const building of visibleBuildings) {
    worldPoints.push(...buildingCorners(building));
  }
  const worldMinX = Math.min(...worldPoints.map((point) => point.x)) - VIEW_PADDING;
  const worldMinY = Math.min(...worldPoints.map((point) => point.y)) - VIEW_PADDING;
  const worldMaxX = Math.max(...worldPoints.map((point) => point.x)) + VIEW_PADDING;
  const worldMaxY = Math.max(...worldPoints.map((point) => point.y)) + VIEW_PADDING;
  const worldWidth = Math.max(1, worldMaxX - worldMinX);
  const worldHeight = Math.max(1, worldMaxY - worldMinY);
  const fitScale = Math.max(
    MIN_VIEW_SCALE,
    Math.min(MAX_VIEW_SCALE, viewportWidth / worldWidth, viewportHeight / worldHeight)
  );
  const viewScale = Math.max(
    MIN_ZOOM_SCALE,
    Math.min(MAX_ZOOM_SCALE, fitScale * zoom)
  );
  const contentWidth = worldWidth * viewScale;
  const contentHeight = worldHeight * viewScale;
  const canvasWidth = Math.max(viewportWidth, Math.ceil(contentWidth));
  const canvasHeight = Math.max(viewportHeight, Math.ceil(contentHeight));
  const viewOffsetX = (canvasWidth - contentWidth) / 2;
  const viewOffsetY = (canvasHeight - contentHeight) / 2;
  const screenPoint = (point: Point): Point => ({
    x: (point.x - worldMinX) * viewScale + viewOffsetX,
    y: (point.y - worldMinY) * viewScale + viewOffsetY,
  });
  const worldTransform = `translate(${viewOffsetX - worldMinX * viewScale} ${
    viewOffsetY - worldMinY * viewScale
  }) scale(${viewScale})`;
  const buildingScreenBox = (building: Building) => {
    const bounds = boundsOf(buildingCorners(building));
    const topLeft = screenPoint({ x: bounds.minX, y: bounds.minY });
    return {
      x: topLeft.x,
      y: topLeft.y,
      width: bounds.width * viewScale,
      height: bounds.height * viewScale,
    };
  };

  const applyZoom = (nextZoom: number) => {
    const clamped = Math.max(
      MIN_ZOOM,
      Math.min(MAX_ZOOM, Math.round(nextZoom * 100) / 100)
    );
    if (Math.abs(clamped - zoom) < 0.001) return;
    const viewport = viewportRef.current;
    if (viewport) {
      zoomAnchorRef.current = {
        x:
          (viewport.scrollLeft + viewport.clientWidth / 2 - viewOffsetX) / viewScale +
          worldMinX,
        y:
          (viewport.scrollTop + viewport.clientHeight / 2 - viewOffsetY) / viewScale +
          worldMinY,
      };
    }
    setZoom(clamped);
  };

  const selectFloor = (floor: number) => {
    setGlobalFloor(floor);
    setFloorByBase((previous) => {
      const next = { ...previous };
      for (const building of allBuildings) {
        if (building.floors.includes(floor)) next[building.baseId] = floor;
      }
      return next;
    });
  };

  const moveFloor = (delta: number) => {
    const index = floorLevels.indexOf(activeGlobalFloor);
    if (index < 0) return;
    const next = floorLevels[index + delta];
    if (next !== undefined) selectFloor(next);
  };

  useEffect(() => {
    if (currentId) setSelected(currentId);
  }, [currentId]);

  useEffect(() => {
    const floor = map.rooms[currentId]?.floor;
    if (floor !== undefined) setGlobalFloor(floor);
  }, [currentId]);

  useEffect(() => {
    if (!currentBuilding || currentBuilding.floors.length < 2) return;
    setFloorByBase((previous) =>
      previous[currentBuilding.baseId] === currentBuilding.floor
        ? previous
        : { ...previous, [currentBuilding.baseId]: currentBuilding.floor }
    );
  }, [currentBuilding?.baseId, currentBuilding?.floor, currentBuilding?.floors.length]);

  useEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport || !currentId) return;
    const room = map.rooms[currentId];
    const point = screenPoint(
      displayWorldPoint(pointForId(map, allBuildings, currentId), room?.floor ?? activeGlobalFloor)
    );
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
  }, [currentId, map, activeGlobalFloor, viewMode, viewportSize.width, viewportSize.height]);

  useEffect(() => {
    const viewport = viewportRef.current;
    const anchor = zoomAnchorRef.current;
    if (!viewport || !anchor) return;
    zoomAnchorRef.current = null;
    const point = {
      x: (anchor.x - worldMinX) * viewScale + viewOffsetX,
      y: (anchor.y - worldMinY) * viewScale + viewOffsetY,
    };
    viewport.scrollLeft = Math.max(0, point.x - viewport.clientWidth / 2);
    viewport.scrollTop = Math.max(0, point.y - viewport.clientHeight / 2);
  }, [zoom, viewScale, viewOffsetX, viewOffsetY, worldMinX, worldMinY]);

  if (!visibleEntries.length || !selectedRoom) {
    return (
      <section className="card map-card">
        <h3>地图</h3>
        <p className="map-empty">还没有走过的路。向北、向南或向东走一步，地图会自己画出来。</p>
      </section>
    );
  }

  const selectedPoint = displayPointFor(selectedId);
  const patches = visibleEntries.flatMap(([id, room]) => {
    const point = displayPointFor(id);
    return terrainPatches(room.name, room.description || '', point, seedFrom(id));
  });
  const objects = visibleEntries.flatMap(([id, room]) =>
    objectKinds(room.name, room.description || '').map((kind) => {
      const base = pointFor(id);
      return {
        kind,
        point: displayWorldPoint(
          {
            x: base.x + OBJECT_OFFSETS[kind].x,
            y: base.y + OBJECT_OFFSETS[kind].y,
          },
          room.floor
        ),
      };
    })
  );
  const nearby = Array.from(
    new Set([
      ...terrainPatches(
        selectedRoom.name,
        selectedRoom.description || '',
        selectedPoint,
        seedFrom(selectedId)
      ).map((patch) => TERRAIN_LABEL[patch.kind]),
      ...objectKinds(selectedRoom.name, selectedRoom.description || '').map(
        (kind) => OBJECT_LABEL[kind]
      ),
    ])
  );
  const exits = Array.from(
    new Set(
      map.edges.flatMap((edge) => {
        const vertical = edge.direction === 'up' || edge.direction === 'down';
        if (edge.from === selectedId && (vertical || visibleIds.has(edge.to))) {
          return [DIRECTION_LABEL[edge.direction]];
        }
        if (edge.to === selectedId && (vertical || visibleIds.has(edge.from))) {
          return [DIRECTION_LABEL[OPPOSITE[edge.direction]]];
        }
        return [];
      })
    )
  );
  const blockedHere = (map.blockedMoves ?? []).filter(
    (item) =>
      item.roomId === selectedId &&
      visibleIds.has(item.roomId) &&
      item.direction !== 'up' &&
      item.direction !== 'down'
  );

  const blockedOffset = (item: { roomId: string; direction: string }): Point => {
    const room = map.rooms[item.roomId];
    const floor = room?.floor ?? activeGlobalFloor;
    const baseWorld = pointFor(item.roomId);
    const offset = BLOCKED_OFFSET[item.direction] ?? { x: 0, y: 0 };
    if (!isIso) return offset;
    const base = displayWorldPoint(baseWorld, floor);
    const moved = displayWorldPoint(
      { x: baseWorld.x + offset.x, y: baseWorld.y + offset.y },
      floor
    );
    return { x: (moved.x - base.x) * 2.6, y: (moved.y - base.y) * 2.6 };
  };

  const labelAnchors = visibleEntries.map(([id]) => {
    const point = screenPoint(displayPointFor(id));
    return {
      id,
      label: roomLabel(map, id),
      x: point.x,
      y: point.y,
      priority: id === currentId ? 2 : id === selectedId ? 1 : 0,
    };
  });
  const labelOccupied = [
    ...visibleEntries.map(([id]) => {
      const point = screenPoint(displayPointFor(id));
      return { x: point.x - 9, y: point.y - 9, width: 18, height: 18 };
    }),
    ...visibleBuildings.map((building) => buildingScreenBox(building)),
    ...(map.blockedMoves ?? [])
      .filter(
        (item) =>
          visibleIds.has(item.roomId) &&
          item.direction !== 'up' &&
          item.direction !== 'down'
      )
      .map((item) => {
        const point = screenPoint(displayPointFor(item.roomId));
        const offset = blockedOffset(item);
        return {
          x: point.x + offset.x * viewScale - 6,
          y: point.y + offset.y * viewScale - 6,
          width: 12,
          height: 12,
        };
      }),
    { x: canvasWidth - 104, y: 28, width: 76, height: 76 },
  ];
  const labelSides = layoutRoomLabels(
    labelAnchors,
    labelOccupied,
    canvasWidth,
    canvasHeight
  );
  const orderedPatches = isIso
    ? patches.slice().sort((a, b) => a.point.y - b.point.y)
    : patches;
  const orderedObjects = isIso
    ? objects.slice().sort((a, b) => a.point.y - b.point.y)
    : objects;
  const renderedBuildings = isIso
    ? sortByDepth(
        visibleBuildings.map((building) => ({
          building,
          depth: isoBuildingCenter(building).depth,
        }))
      ).map((item) => item.building)
    : visibleBuildings;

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
        <div className="map-level" aria-label="总地图楼层">
          <button
            type="button"
            onClick={() => moveFloor(1)}
            disabled={floorLevels.indexOf(activeGlobalFloor) >= floorLevels.length - 1}
            title="查看上一层"
            aria-label="查看上一层"
          >
            上
          </button>
          <span>{floorLabel(activeGlobalFloor)}</span>
          <button
            type="button"
            onClick={() => moveFloor(-1)}
            disabled={floorLevels.indexOf(activeGlobalFloor) <= 0}
            title="查看下一层"
            aria-label="查看下一层"
          >
            下
          </button>
        </div>
        <span
          className="map-count"
          title={`本层 ${visibleEntries.length} 个地点，共 ${Object.keys(map.rooms).length} 个地点`}
        >
          本层 {visibleEntries.length} / 共 {Object.keys(map.rooms).length} 个地点
        </span>
        <button
          className="map-view-toggle"
          type="button"
          onClick={() => setViewMode(isIso ? 'top' : 'iso')}
          title={isIso ? '切换回平面地图' : '切换为 2.5D 立体地图'}
          aria-pressed={isIso}
        >
          {isIso ? '平面' : '立体'}
        </button>
        <button className="map-clear" type="button" onClick={onClear} title="清除已探索地图">
          清除
        </button>
      </h3>
      <div className={`map-stage${isIso ? ' map-stage-iso' : ''}`}>
        <div
          ref={viewportRef}
          className={`map-viewport${dragging ? ' dragging' : ''}${isIso ? ' map-viewport-iso' : ''}`}
          role="region"
          aria-label="探索地图，可拖动查看"
          onPointerDown={startDrag}
          onPointerMove={moveDrag}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
        >
          <div
            className={`map-canvas${isIso ? ' map-canvas-iso' : ''}`}
            style={{ width: canvasWidth, height: canvasHeight }}
          >
            <svg
              className="map-world"
              width={canvasWidth}
              height={canvasHeight}
              viewBox={`0 0 ${canvasWidth} ${canvasHeight}`}
              aria-hidden="true"
            >
              <defs>
                <radialGradient id="map-paper-glow" cx="48%" cy="44%" r="78%">
                  <stop offset="0%" stopColor="var(--map-paper)" />
                  <stop offset="100%" stopColor="var(--map-viewport-bg)" />
                </radialGradient>
                {(['forest', 'cliff', 'water', 'clearing'] as const).map((kind) => (
                  <radialGradient key={kind} id={`map-wash-${kind}`} cx="50%" cy="50%" r="50%">
                    <stop offset="0%" stopColor={`var(--map-wash-${kind})`} />
                    <stop offset="100%" stopColor={`var(--map-wash-${kind})`} stopOpacity="0" />
                  </radialGradient>
                ))}
                <radialGradient id="map-terrain-fade" cx="50%" cy="50%" r="70%">
                  <stop offset="55%" stopColor="#fff" />
                  <stop offset="100%" stopColor="#fff" stopOpacity="0" />
                </radialGradient>
                <mask
                  id="map-terrain-mask"
                  maskUnits="objectBoundingBox"
                  x="0"
                  y="0"
                  width="1"
                  height="1"
                  maskContentUnits="objectBoundingBox"
                >
                  <rect x="0" y="0" width="1" height="1" fill="url(#map-terrain-fade)" />
                </mask>
                <pattern id="map-grid" width="28" height="28" patternUnits="userSpaceOnUse">
                  <circle className="map-grid-dot" cx="1" cy="1" r="0.9" />
                </pattern>
                <pattern
                  id="map-iso-grid"
                  width={ISO_TILE_WIDTH}
                  height={ISO_TILE_HEIGHT}
                  patternUnits="userSpaceOnUse"
                >
                  <path
                    className="map-iso-grid-line"
                    d={`M ${ISO_TILE_WIDTH / 2} 0 L ${ISO_TILE_WIDTH} ${ISO_TILE_HEIGHT / 2} L ${
                      ISO_TILE_WIDTH / 2
                    } ${ISO_TILE_HEIGHT} L 0 ${ISO_TILE_HEIGHT / 2} Z`}
                  />
                </pattern>
              </defs>
              <rect className="map-paper" width={canvasWidth} height={canvasHeight} />
              {!isIso && <rect width={canvasWidth} height={canvasHeight} fill="url(#map-grid)" />}
              <g transform={worldTransform}>
              {isIso && (
                <>
                  <rect
                    className="map-iso-ground"
                    x={worldMinX}
                    y={worldMinY}
                    width={worldWidth}
                    height={worldHeight}
                    fill="url(#map-iso-grid)"
                  />
                  <g className="map-iso-tiles">
                    {visibleEntries.map(([id]) => (
                      <path
                        key={id}
                        className="map-iso-tile"
                        d={diamondPath(
                          projectPoint(pointFor(id), map.rooms[id]?.floor ?? activeGlobalFloor)
                        )}
                      />
                    ))}
                  </g>
                </>
              )}
              <g className="map-terrain" mask="url(#map-terrain-mask)">
                {orderedPatches.map((patch, index) =>
                  isIso ? (
                    <IsoTerrainShape key={`${patch.kind}-${index}`} patch={patch} point={patch.point} />
                  ) : (
                    <TerrainShape key={`${patch.kind}-${index}`} patch={patch} />
                  )
                )}
              </g>
              <g className="map-roads">
                {map.edges.map((edge) => {
                  if (!visibleIds.has(edge.from) || !visibleIds.has(edge.to)) return null;
                  if (
                    edge.direction !== 'north' &&
                    edge.direction !== 'south' &&
                    edge.direction !== 'east' &&
                    edge.direction !== 'west'
                  ) {
                    return null;
                  }
                  const from = displayPointFor(edge.from);
                  const to = displayPointFor(edge.to);
                  const fromBuilding = buildingByRoom.get(edge.from);
                  const toBuilding = buildingByRoom.get(edge.to);
                  const fromExterior = fromBuilding?.exteriorRoomIds.includes(edge.from) ?? false;
                  const toExterior = toBuilding?.exteriorRoomIds.includes(edge.to) ?? false;
                  // The building outline represents movement between its own sides;
                  // keep links from an exterior side to the outside world.
                  if (
                    fromBuilding &&
                    fromBuilding === toBuilding &&
                    (fromExterior || toExterior)
                  ) {
                    return null;
                  }
                  if (!edgeIsAligned(map, edge)) return null;
                  const key = `${edge.from}-${edge.to}-${edge.direction}`;
                  const dx = to.x - from.x;
                  const dy = to.y - from.y;
                  if (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5) return null;
                  const direct = Math.abs(dx) < 0.5 || Math.abs(dy) < 0.5;
                  const bend = isIso || direct ? null : { x: to.x, y: from.y };
                  const roadPath = bend
                    ? `M ${from.x} ${from.y} L ${bend.x} ${bend.y} L ${to.x} ${to.y}`
                    : `M ${from.x} ${from.y} L ${to.x} ${to.y}`;
                  return (
                    <g key={key}>
                      <path className="map-road-shadow" d={roadPath} />
                      <path className="map-road" d={roadPath} />
                      <path className="map-road-core" d={roadPath} />
                    </g>
                  );
                })}
              </g>
              <g className="map-buildings">
                {renderedBuildings.map((building) =>
                  isIso ? (
                    <IsoBuildingShape key={building.id} building={building} />
                  ) : (
                    <BuildingShape key={building.id} building={building} />
                  )
                )}
              </g>
              <g className="map-objects">
                {orderedObjects.map((object, index) =>
                  isIso ? (
                    <IsoObjectShape key={`${object.kind}-${index}`} {...object} />
                  ) : (
                    <ObjectShape key={`${object.kind}-${index}`} {...object} />
                  )
                )}
              </g>
              {isIso && selectedId !== currentId && (
                <IsoSelectionRing point={displayPointFor(selectedId)} />
              )}
              {isIso && <IsoCurrentBeacon point={displayPointFor(currentId)} />}
              </g>
              <g className="map-compass" transform={`translate(${canvasWidth - 66} 66)`}>
                <circle className="map-compass-ring" cx="0" cy="0" r="29" />
                <path d="M0 -24 L8 12 L0 5 L-8 12 Z" />
                <text x="0" y="-34" textAnchor="middle">
                  北
                </text>
                <text x="35" y="3" textAnchor="start">
                  东
                </text>
                <text x="-35" y="3" textAnchor="end">
                  西
                </text>
                <text x="0" y="41" textAnchor="middle">
                  南
                </text>
              </g>
            </svg>
            {Array.from(floorGroups.entries()).map(([baseId, group]) => {
              // The white house already has rooms on the map; its per-building floor switch
              // overlaps record points and is not needed.
              if (group.floors.length < 2 || baseId === 'white-house') return null;
              const active = visibleBuildings.find((building) => building.baseId === baseId);
              if (!active) return null;
              const activeFloor = activeFloorFor(baseId, group.floors);
              return (
                <div
                  key={baseId}
                  className="map-floor-switch"
                  style={{
                    left: screenPoint(
                      displayWorldPoint(
                        {
                          x: active.bounds.x + active.bounds.width + 10,
                          y: active.bounds.y,
                        },
                        active.floor
                      )
                    ).x,
                    top: screenPoint(
                      displayWorldPoint(
                        {
                          x: active.bounds.x + active.bounds.width + 10,
                          y: active.bounds.y,
                        },
                        active.floor
                      )
                    ).y,
                  }}
                  onPointerDown={(event) => event.stopPropagation()}
                >
                  <span className="map-floor-label">{group.label}</span>
                  {group.floors.map((floor) => (
                    <button
                      key={floor}
                      type="button"
                      className={floor === activeFloor ? 'active' : ''}
                      onClick={() => selectFloor(floor)}
                      aria-label={`${group.label} ${floorLabel(floor)}`}
                    >
                      {floorLabel(floor)}
                    </button>
                  ))}
                </div>
              );
            })}
            {(map.blockedMoves ?? [])
              .filter(
                (item) =>
                  visibleIds.has(item.roomId) &&
                  item.direction !== 'up' &&
                  item.direction !== 'down'
              )
              .map((item) => {
                const point = screenPoint(displayPointFor(item.roomId));
                const offset = blockedOffset(item);
                const label = DIRECTION_LABEL[item.direction] || item.direction;
                const room = map.rooms[item.roomId];
                return (
                  <button
                    key={`${item.roomId}-${item.direction}`}
                    type="button"
                    className="map-blocked"
                    style={{
                      left: point.x + offset.x * viewScale,
                      top: point.y + offset.y * viewScale,
                    }}
                    title={`${roomLabel(map, item.roomId)}：向${label}走受阻${
                      item.count > 1 ? `（${item.count} 次）` : ''
                    }`}
                    aria-label={`${room?.name || ''} 向${label}走受阻`}
                    onClick={() => setSelected(item.roomId)}
                  >
                    <span className="map-blocked-tip">
                      向{label}走受阻{item.count > 1 ? ` · ${item.count} 次` : ''}
                    </span>
                  </button>
                );
              })}
            {visibleEntries.map(([id, room]) => {
              const point = screenPoint(displayPointFor(id));
              const label = roomLabel(map, id);
              const duplicate =
                Object.values(map.rooms).filter((item) => item.name === room.name).length > 1;
              return (
                <button
                  key={id}
                  type="button"
                  className={`map-record${id === currentId ? ' current' : ''}${
                    id === selectedId ? ' selected' : ''
                  }${duplicate ? ' duplicate' : ''}`}
                  style={{ left: point.x, top: point.y }}
                  onClick={() => setSelected(id)}
                  title={label}
                  aria-label={`${label}，到访 ${room.visits} 次`}
                >
                  <span className="map-record-dot" aria-hidden="true" />
                  <span className={`map-record-label map-label-${labelSides.get(id) ?? 'bottom'}`}>
                    {label}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
        <div className="map-zoom" aria-label="地图缩放">
          <button
            type="button"
            onClick={() => applyZoom(zoom - ZOOM_STEP)}
            disabled={zoom <= MIN_ZOOM}
            title="缩小地图"
            aria-label="缩小地图"
          >
            −
          </button>
          <span>{Math.round(zoom * 100)}%</span>
          <button
            type="button"
            onClick={() => applyZoom(zoom + ZOOM_STEP)}
            disabled={zoom >= MAX_ZOOM}
            title="放大地图"
            aria-label="放大地图"
          >
            ＋
          </button>
          <button
            type="button"
            className="map-zoom-reset"
            onClick={() => applyZoom(1)}
            disabled={zoom === 1}
            title="恢复适配大小"
            aria-label="恢复适配大小"
          >
            复位
          </button>
        </div>
      </div>
      <div className="map-legend" aria-label="地图图例">
        <span className="map-legend-title">图例</span>
        <span className="map-legend-item">
          <i className="legend-dot" aria-hidden="true" />地点
        </span>
        <span className="map-legend-item">
          <i className="legend-dot current" aria-hidden="true" />当前
        </span>
        <span className="map-legend-item">
          <i className="legend-dot duplicate" aria-hidden="true" />同名地点
        </span>
        <span className="map-legend-item">
          <i className="legend-road" aria-hidden="true" />通路
        </span>
        <span className="map-legend-item">
          <i className="legend-blocked" aria-hidden="true">×</i>受阻
        </span>
        <span className="map-legend-item">
          <i className="legend-building" aria-hidden="true" />建筑
        </span>
        <span className="map-legend-item">
          <i className="legend-terrain" aria-hidden="true" />地形
        </span>
        <span className="map-legend-item">
          <i className="legend-floor" aria-hidden="true">1/2</i>楼层
        </span>
      </div>
      <div className="map-detail" aria-live="polite">
        <div className="map-detail-head">
          <strong>{roomLabel(map, selectedId)}</strong>
          <span>
            {selectedId === currentId ? '当前 · ' : ''}
            {selectedRoom.floor !== 0 ? `${floorLabel(selectedRoom.floor)} · ` : ''}
            到访 {selectedRoom.visits} 次
          </span>
        </div>
        <p className="map-description">
          {selectedRoom.description || '尚未记录场景描述；再次进入该地点后会补全。'}
        </p>
        {exits.length > 0 && <p className="map-exits">通路：{exits.join(' / ')}</p>}
        {blockedHere.length > 0 && (
          <p className="map-exits">
            受阻：
            {blockedHere
              .map(
                (item) =>
                  `${DIRECTION_LABEL[item.direction]}${item.count > 1 ? `（${item.count} 次）` : ''}`
              )
              .join(' / ')}
          </p>
        )}
        {nearby.length > 0 && <p className="map-exits">周边：{nearby.join(' / ')}</p>}
      </div>
      <p className="map-note">
        地图自动适配已探索区域 · 左上角可缩放和复位 · 地点标签自动避让 · 拖动查看更远区域 · 点击记录点查看场景 ·
        北在上、南在下、东在右、西在左 · 用「上」「下」切换总地图楼层 · 只绘制横竖道路，西南等斜向通路只显示在详情里 ·
        更小的圆点表示受阻的移动（上下方向不显示） · 建筑上标出「门」「窗」
      </p>
    </section>
  );
}
