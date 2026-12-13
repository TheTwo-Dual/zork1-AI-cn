import { useState } from 'react';
import type { MapState, MoveDirection } from '../map';

interface MapPanelProps {
  map: MapState;
  currentRoom: string;
  onClear: () => void;
}

const CELL = 88;
const BOX = 30;
const PADDING = 36;

const OPPOSITE: Record<MoveDirection, MoveDirection> = {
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

const DIRECTION_LABEL: Record<MoveDirection, string> = {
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

export function MapPanel({ map, currentRoom, onClear }: MapPanelProps) {
  const [selected, setSelected] = useState(currentRoom);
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
  const xs = entries.map(([, room]) => room.x);
  const ys = entries.map(([, room]) => room.y);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  const width = (maxX - minX) * CELL + PADDING * 2 + BOX;
  const height = (maxY - minY) * CELL + PADDING * 2 + BOX;

  const point = (name: string) => {
    const room = map.rooms[name];
    return {
      x: (room.x - minX) * CELL + PADDING + BOX / 2,
      y: (room.y - minY) * CELL + PADDING + BOX / 2,
    };
  };

  const exits = Array.from(
    new Set(
      map.edges.flatMap((edge) => {
        if (edge.from === selectedName) return [DIRECTION_LABEL[edge.direction]];
        if (edge.to === selectedName) return [DIRECTION_LABEL[OPPOSITE[edge.direction]]];
        return [];
      })
    )
  );

  return (
    <section className="card map-card">
      <h3>
        地图
        <span className="map-count">{entries.length} 个地点</span>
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
                  className="map-path"
                />
              );
            })}
          </svg>
          {entries.map(([name, room]) => {
            const position = point(name);
            return (
              <button
                key={name}
                type="button"
                className={`map-node${name === currentRoom ? ' current' : ''}${
                  name === selectedName ? ' selected' : ''
                }`}
                style={{
                  left: position.x - BOX / 2,
                  top: position.y - BOX / 2,
                  width: BOX,
                  height: BOX,
                }}
                onClick={() => setSelected(name)}
                title={name}
                aria-label={`${name}，到访 ${room.visits} 次`}
              >
                <span className="map-dot" aria-hidden="true">
                  ·
                </span>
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
        {exits.length > 0 && <p className="map-exits">出口：{exits.join(' / ')}</p>}
      </div>
      <p className="map-note">方框为已记录地点，· 为记录点。点击记录点查看场景描述。</p>
    </section>
  );
}
