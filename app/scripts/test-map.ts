import { directionFromCommand, emptyMap, recordVisit } from '../src/map';
import { collectBuildings, objectKinds, roomPoint, terrainPatches } from '../src/map-world';

function check(condition: unknown, message: string) {
  if (!condition) throw new Error(message);
  console.log(`✓ ${message}`);
}

const start = recordVisit(emptyMap(), 'West of House');
check(start.rooms['West of House']?.x === 0, '起点房间落在原点');
check(start.rooms['West of House']?.y === 0, '起点房间纵坐标正确');

const north = recordVisit(start, 'North of House', 'West of House', 'north');
check(north.rooms['North of House']?.y === -1, '向北移动时房间画在上方');
check(north.edges.length === 1, '第一次移动只记录一条已探索出口');
check(north.edges[0].from === 'West of House', '出口起点正确');
check(north.edges[0].to === 'North of House', '出口终点正确');

const again = recordVisit(north, 'North of House', 'West of House', 'north');
check(again.edges.length === 1, '重复走同一条路不会重复画线');
check(again.rooms['North of House']?.visits === 2, '重复到访会增加访问次数');

const blocked = recordVisit(again, 'North of House', 'North of House', 'north');
check(blocked.edges.length === 1, '原地未移动不会新增出口');

const described = recordVisit(
  emptyMap(),
  'West of House',
  undefined,
  undefined,
  '你站在白房子西侧的一片空地上。\n这里有一个小邮箱。'
);
check(
  described.rooms['West of House']?.description?.includes('小邮箱'),
  '首次到访会记录场景描述'
);
const revisited = recordVisit(
  described,
  'West of House',
  undefined,
  undefined,
  '这里有一个小邮箱。'
);
check(
  revisited.rooms['West of House']?.description?.includes('一片空地'),
  '再次到访的短描述不会覆盖完整描述'
);

check(directionFromCommand('north') === 'north', '识别单词方向 north');
check(directionFromCommand('北') === 'north', '识别中文方向 北');
check(directionFromCommand('往北走') === 'north', '识别中文方向 往北走');
check(directionFromCommand('朝东走') === 'east', '识别中文方向 朝东走');
check(directionFromCommand('go east') === 'east', '识别 go east');
check(directionFromCommand('walk down') === 'down', '识别 walk down');
check(directionFromCommand('enter kitchen') === 'in', '识别 enter kitchen');
check(directionFromCommand('exit house') === 'out', '识别 exit house');
check(directionFromCommand('put down sword') === null, '不会把 put down 误判为移动');
check(directionFromCommand('inventory') === null, '非移动命令不产生地图出口');

const house = recordVisit(
  recordVisit(
    recordVisit(emptyMap(), 'West of House'),
    'North of House',
    'West of House',
    'north'
  ),
  'Behind House',
  'North of House',
  'east'
);
const buildings = collectBuildings(house);
check(buildings.length === 1 && buildings[0].label === '白房子', '白房子周边地点会生成建筑轮廓');
const houseBounds = buildings[0].bounds;
const outsideHouse = Object.keys(house.rooms).every((name) => {
  const point = roomPoint(house.rooms[name]);
  return (
    point.x < houseBounds.x ||
    point.x > houseBounds.x + houseBounds.width ||
    point.y < houseBounds.y ||
    point.y > houseBounds.y + houseBounds.height
  );
});
check(outsideHouse, '建筑轮廓不会把周边到达点包在屋内');
const withKitchen = recordVisit(house, 'Kitchen', 'Behind House', 'in');
const withLivingRoom = recordVisit(withKitchen, 'Living Room', 'Kitchen', 'west');
const interiorHouse = collectBuildings(withLivingRoom)[0];
check(interiorHouse.interior, '进入白房子后建筑变为室内布局');
check(
  interiorHouse.rooms.map((room) => room.name).join(',') === 'Kitchen,Living Room',
  '白房子内部按房间划分布局'
);
check(
  interiorHouse.bounds.width < 120 * 3 && interiorHouse.bounds.height < 120 * 2,
  '室内建筑尺寸贴合房间网格，不会无限放大'
);
check(
  terrainPatches('林间空地', '', { x: 0, y: 0 }, 1).some((patch) => patch.kind === 'forest'),
  '林间空地会生成树林简笔'
);
check(
  terrainPatches('峡谷远眺', '', { x: 0, y: 0 }, 1).some((patch) => patch.kind === 'cliff'),
  '峡谷地点会生成断崖简笔'
);
const kitchenObjects = objectKinds('厨房', '这里有桌子、烟囱、楼梯和窗户。');
check(
  ['table', 'chimney', 'stairs'].every((kind) => kitchenObjects.includes(kind as never)),
  '厨房会记录桌子、烟囱和楼梯'
);
check(!kitchenObjects.includes('window'), '建筑窗户由建筑轮廓表达，不重复画');

console.log('MAP_OK');
