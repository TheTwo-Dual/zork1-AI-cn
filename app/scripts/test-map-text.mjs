import assert from 'node:assert/strict';
import { formatMapText } from './map-text.mjs';

const empty = formatMapText(null);
assert.match(empty, /地图还是空的/);

const map = {
  rooms: {
    west: { id: 'west', name: '白房子西侧', x: 0, y: 0, floor: 0 },
    north: { id: 'north', name: '白房子北侧', x: 0, y: -1, floor: 0 },
    kitchen: { id: 'kitchen', name: '厨房', x: 1, y: 0, floor: 0 },
    attic: { id: 'attic', name: '阁楼', x: 0, y: 0, floor: 1 },
  },
  edges: [
    { from: 'west', to: 'north', direction: 'north' },
    { from: 'west', to: 'kitchen', direction: 'east' },
    { from: 'west', to: 'attic', direction: 'up' },
  ],
  currentRoomId: 'west',
  blockedMoves: [{ roomId: 'west', direction: 'south', count: 2 }],
};

const text = formatMapText(map);
assert.match(text, /4 个房间/);
assert.match(text, /当前在「白房子西侧」/);
assert.match(text, /一层：/);
assert.match(text, /二层：/);
assert.match(text, /北→白房子北侧/);
assert.match(text, /东→厨房/);
assert.match(text, /上→阁楼/);
assert.match(text, /受阻：南（尝试 2 次）/);

const limited = formatMapText(map, '', { maxRooms: 2 });
assert.match(limited, /只显示前 2 个房间/);

const legacy = formatMapText({
  rooms: {
    west: { id: 'west', name: '白房子西侧', x: 0, y: 0, floor: 0 },
    north: { id: 'north', name: '白房子北侧', x: 0, y: -1, floor: 0 },
  },
  edges: [{ from: '白房子西侧', to: '白房子北侧', direction: 'north' }],
  currentRoomId: '白房子西侧',
});
assert.match(legacy, /北→白房子北侧/);

console.log('map-text tests passed');
