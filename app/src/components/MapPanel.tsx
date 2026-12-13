import type { MapState } from '../map';

interface MapPanelProps {
  map: MapState;
  currentRoom: string;
  onClear: () => void;
}

const CELL = 92;
const NODE_WIDTH = 84;
const NODE_HEIGHT = 44;
const PADDING = 22;

function rotationFor(name: string) {
  let value = 0;
  for (const character of name) value = (value * 31 + character.charCodeAt(0)) % 100;
  return ((value % 7) - 3) * 0.55;
}

export function MapPanel({ map, currentRoom, onClear }: MapPanelProps) {
  const entries = Object.entries(map.rooms);
  if (!entries.length) {
    return (
      <section className="card map-card">
        <h3>地图</h3>
        <p className="map-empty">还没有走过的路。向北、向南或向东走一步，地图会自己画出来。</p>
      </section>
    );
  }

  const xs = entries.map(([, room]) => room.x);
  const ys = entries.map(([, room]) => room.y);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  const width = (maxX - minX + 1) * CELL + PADDING * 2;
  const height = (maxY - minY + 1) * CELL + PADDING * 2;

  const point = (name: string) => {
    const room = map.rooms[name];
    return {
      x: (room.x - minX) * CELL + PADDING + NODE_WIDTH / 2,
      y: (room.y - minY) * CELL + PADDING + NODE_HEIGHT / 2,
    };
  };

  return (
    <section className="card map-card">
      <h3>
        地图
        <span className="map-count">{entries.length} 个房间</span>
        <button className="map-clear" type="button" onClick={onClear} title="清除已探索地图">
          清除
        </button>
      </h3>
      <div className="map-viewport">
        <div className="map-canvas" style={{ width, height }}>
          <svg className="map-lines" width={width} height={height} aria-hidden="true">
            {map.edges.map((edge) => {
              if (!map.rooms[edge.from] || !map.rooms[edge.to]) return null;
              const from = point(edge.from);
              const to = point(edge.to);
              return (
                <line
                  key={`${edge.from}-${edge.to}-${edge.direction}`}
                  x1={from.x}
                  y1={from.y}
                  x2={to.x}
                  y2={to.y}
                  className="map-edge"
                />
              );
            })}
          </svg>
          {entries.map(([name, room]) => {
            const position = point(name);
            return (
              <div
                key={name}
                className={`map-node${name === currentRoom ? ' current' : ''}`}
                style={{
                  left: position.x - NODE_WIDTH / 2,
                  top: position.y - NODE_HEIGHT / 2,
                  width: NODE_WIDTH,
                  minHeight: NODE_HEIGHT,
                  transform: `rotate(${rotationFor(name)}deg)`,
                }}
                title={`${name} · 到访 ${room.visits} 次`}
              >
                <span>{name}</span>
              </div>
            );
          })}
        </div>
      </div>
      <p className="map-note">只绘制走过的房间和出口，未探索的方向不会出现。</p>
    </section>
  );
}
