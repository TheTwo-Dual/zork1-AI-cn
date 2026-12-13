import { directionFromCommand, emptyMap, recordVisit } from '../src/map';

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
check(directionFromCommand('go east') === 'east', '识别 go east');
check(directionFromCommand('walk down') === 'down', '识别 walk down');
check(directionFromCommand('put down sword') === null, '不会把 put down 误判为移动');
check(directionFromCommand('inventory') === null, '非移动命令不产生地图出口');

console.log('MAP_OK');
