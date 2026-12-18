import {
  directionFromCommand,
  edgeIsAligned,
  emptyMap,
  findRoomId,
  isDisorientingLoop,
  recordBlockedMove,
  recordVisit,
  repairMap,
  roomLabel,
} from '../src/map';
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

const blocked = recordBlockedMove(again, 'North of House', 'north', 'North of House');
check(blocked.edges.length === 1, '原地未移动不会新增出口');
check(blocked.blockedMoves?.length === 1, '原地未移动会记录受阻行动');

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
check(directionFromCommand('西南') === 'southwest', '识别中文方向 西南');
check(directionFromCommand('go southwest') === 'southwest', '识别英文方向 southwest');
check(directionFromCommand('go east') === 'east', '识别 go east');
check(directionFromCommand('walk down') === 'down', '识别 walk down');
check(directionFromCommand('climb') === 'up', 'climb 是向上移动');
check(directionFromCommand('climb tree') === 'up', '爬树是向上移动');
check(directionFromCommand('climb down') === 'down', 'climb down 是向下移动');
check(directionFromCommand('descend stairs') === 'down', 'descend 是向下移动');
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
const northExterior = buildings[0].exteriorPoints['North of House'];
const westExterior = buildings[0].exteriorPoints['West of House'];
check(
  northExterior.x > westExterior.x,
  '白房子北侧记录点位于西侧记录点的东边'
);
check(
  northExterior.y < westExterior.y,
  '白房子北侧记录点位于西侧记录点的北边'
);
const exteriorDistance = (point: { x: number; y: number }) => {
  const dx = Math.max(
    houseBounds.x - point.x,
    point.x - (houseBounds.x + houseBounds.width),
    0
  );
  const dy = Math.max(
    houseBounds.y - point.y,
    point.y - (houseBounds.y + houseBounds.height),
    0
  );
  return Math.max(dx, dy);
};
check(
  Object.values(buildings[0].exteriorPoints).every(
    (point) => exteriorDistance(point) >= 44 && exteriorDistance(point) <= 56
  ),
  '建筑方位记录点与建筑外沿保持约 50px'
);

let alignedNorth = recordVisit(emptyMap(), '白房子西侧');
alignedNorth = recordVisit(alignedNorth, '白房子北侧', '白房子西侧', 'north');
alignedNorth = recordVisit(alignedNorth, '森林小径', '白房子北侧', 'north');
const alignedBuilding = collectBuildings(alignedNorth)[0];
const alignedWest = alignedBuilding.exteriorPoints['白房子西侧'];
const alignedNorthRoom = alignedBuilding.exteriorPoints['白房子北侧'];
const alignedPath = Object.values(alignedNorth.rooms).find((room) => room.name === '森林小径');
check(
  Boolean(alignedNorthRoom && alignedPath && alignedNorthRoom.x === roomPoint(alignedPath).x),
  '继续向北的路径与建筑北侧保持同一列'
);
check(
  Boolean(alignedWest && alignedNorthRoom && alignedNorthRoom.x > alignedWest.x),
  '建筑北侧仍在西侧的东边'
);

const withKitchen = recordVisit(house, 'Kitchen', 'Behind House', 'in');
const withLivingRoom = recordVisit(withKitchen, 'Living Room', 'Kitchen', 'west');
const interiorHouse = collectBuildings(withLivingRoom)[0];
check(interiorHouse.interior, '进入白房子后建筑变为室内布局');
check(
  interiorHouse.rooms.map((room) => room.name).join(',') === 'Kitchen,Living Room',
  '白房子内部按房间划分布局'
);
check(
  interiorHouse.bounds.width === houseBounds.width &&
    interiorHouse.bounds.height === houseBounds.height,
  '进入白房子后建筑轮廓不会因探索房间而扩大'
);
check(
  interiorHouse.bounds.width < 120 * 3 && interiorHouse.bounds.height < 120 * 2,
  '室内建筑尺寸贴合房间网格，不会无限放大'
);
const withAttic = recordVisit(withLivingRoom, 'Attic', 'Living Room', 'up');
const atticFirstFloor = collectBuildings(withAttic).find((building) => building.floor === 0);
check(
  Boolean(
    atticFirstFloor &&
      atticFirstFloor.bounds.width === interiorHouse.bounds.width &&
      atticFirstFloor.bounds.height === interiorHouse.bounds.height
  ),
  '发现楼上房间后白房子一层轮廓不会继续扩大'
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

const eastStart = recordVisit(emptyMap(), 'A');
const eastRoom = recordVisit(eastStart, 'B', 'A', 'east');
check(eastRoom.rooms['B']?.x === 1, '向东移动时房间画在右侧');
check(eastRoom.rooms['B']?.y === 0, '向东移动不会改变纵坐标');

const southRoom = recordVisit(eastStart, '南边', 'A', 'south');
const westRoom = recordVisit(eastStart, '西边', 'A', 'west');
check(southRoom.rooms['南边']?.y === 1, '向南移动时房间画在下方');
check(westRoom.rooms['西边']?.x === -1, '向西移动时房间画在左侧');

check(
  edgeIsAligned(eastRoom, { from: 'A', to: 'B', direction: 'east' }),
  '方向与坐标一致的真实道路会被保留'
);
check(
  !edgeIsAligned(eastRoom, { from: 'A', to: 'B', direction: 'north' }),
  '方向与坐标不一致的虚假道路不会被绘制'
);

let loopMap = recordVisit(emptyMap(), 'Clearing');
const loopClearingId = loopMap.currentRoomId!;
loopMap = recordVisit(
  loopMap,
  'Forest',
  'Clearing',
  'north',
  undefined,
  loopClearingId,
  'FOREST-2',
  77
);
const loopForestId = findRoomId(loopMap, 'Forest', 77)!;
loopMap = recordVisit(
  loopMap,
  'Mountains',
  'Forest',
  'east',
  undefined,
  loopForestId,
  'MOUNTAINS',
  239
);
const loopMountainsId = findRoomId(loopMap, 'Mountains', 239)!;
check(
  isDisorientingLoop(loopMap, loopMountainsId, loopForestId, 'south'),
  '东进南回同一森林会提示迷失方向'
);
check(
  !isDisorientingLoop(loopMap, loopForestId, loopMountainsId, 'east'),
  '正常向东道路不会提示迷失方向'
);
check(
  !isDisorientingLoop(loopMap, loopMountainsId, loopForestId, 'southwest'),
  '合法的西南斜向移动不会提示迷失方向'
);

let duplicates = recordVisit(emptyMap(), 'Clearing');
duplicates = recordVisit(duplicates, 'Forest', 'Clearing', 'north');
duplicates = recordVisit(duplicates, 'Forest', 'Clearing', 'east');
const forests = Object.values(duplicates.rooms).filter((room) => room.name === 'Forest');
check(forests.length === 2, '同名不同地点会生成两个独立记录点');
check(forests[0].id !== forests[1].id, '同名地点的记录点 ID 不同');
check(
  new Set(forests.map((room) => `${room.x},${room.y}`)).size === 2,
  '同名地点按实际方向落在不同坐标'
);
check(
  roomLabel(duplicates, forests[0].id) === 'Forest' &&
    roomLabel(duplicates, forests[1].id) === 'Forest',
  '同名地点保持原始名称，不显示编号后缀'
);

let repeatedForests = recordVisit(emptyMap(), 'Clearing');
repeatedForests = recordVisit(
  repeatedForests,
  '森林',
  'Clearing',
  'east',
  '这里是一片光线昏暗的森林。',
  'Clearing',
  'Forest'
);
repeatedForests = recordVisit(
  repeatedForests,
  '森林',
  '森林',
  'east',
  '林木渐渐稀疏，露出无法翻越的群山。',
  '森林',
  'Forest'
);
const repeated = Object.values(repeatedForests.rooms).filter((room) => room.name === '森林');
check(repeated.length === 2, '连续向东进入同名森林会保留两个记录点');
check(
  repeated.map((room) => room.step).join(',') === '1,2',
  '同名记录点会记录连续步数'
);
check(
  repeated.every((room) => room.direction === 'east'),
  '同名记录点会记录行走方向'
);
check(
  repeatedForests.edges.map((edge) => edge.step).join(',') === '1,2',
  '道路会记录每一步的步数'
);
check(
  duplicates.edges.length === 2 &&
    !duplicates.edges.some(
      (edge) => edge.from === forests[0].id && edge.to === forests[1].id
    ),
  '同名地点之间不会自动连出虚假道路'
);

let sourceNames = recordVisit(
  emptyMap(),
  '白房子北侧',
  undefined,
  undefined,
  undefined,
  undefined,
  'North of House'
);
sourceNames = recordVisit(
  sourceNames,
  '白房子北面',
  '白房子北侧',
  undefined,
  undefined,
  undefined,
  'North of House'
);
check(
  Object.values(sourceNames.rooms).filter((room) => room.source === 'North of House').length === 1,
  '同一原始房间的不同译名会合并为一个地点'
);
check(
  Object.values(sourceNames.rooms).length === 1,
  '不同译名不会生成重复记录点'
);

let sourceDifferent = recordVisit(
  emptyMap(),
  '森林',
  undefined,
  undefined,
  undefined,
  undefined,
  'Forest 1'
);
sourceDifferent = recordVisit(
  sourceDifferent,
  '森林',
  '森林',
  'north',
  undefined,
  undefined,
  'Forest 2'
);
check(
  Object.values(sourceDifferent.rooms).length === 2,
  '相同译名的不同原始房间会分别记录'
);


let forestLoop = recordVisit(emptyMap(), '林间空地', undefined, undefined, undefined, undefined, 'Clearing');
forestLoop = recordVisit(
  forestLoop,
  '森林小径',
  '林间空地',
  'north',
  undefined,
  undefined,
  'Forest Path'
);
forestLoop = recordVisit(
  forestLoop,
  '森林',
  '林间空地',
  'east',
  undefined,
  undefined,
  'Forest'
);
forestLoop = recordVisit(
  forestLoop,
  '森林小径',
  '森林',
  'west',
  undefined,
  undefined,
  'Forest Path'
);
check(
  Object.values(forestLoop.rooms).filter((room) => room.source === 'Forest Path').length === 1,
  '绕路返回同名原始房间时不会生成重复记录点'
);
check(
  forestLoop.edges.some(
    (edge) =>
      forestLoop.rooms[edge.from]?.source === 'Forest' &&
      forestLoop.rooms[edge.to]?.source === 'Forest Path'
  ),
  '绕路返回会保留真实通路'
);

let objectRoute = recordVisit(
  emptyMap(),
  '林间空地',
  undefined,
  undefined,
  undefined,
  undefined,
  'Clearing',
  100
);
objectRoute = recordVisit(objectRoute, '森林小径', '林间空地', 'north', undefined, undefined, 'Forest Path', 103);
objectRoute = recordVisit(objectRoute, '森林', '林间空地', 'east', '光线昏暗的森林。', undefined, 'Forest', 101);
objectRoute = recordVisit(objectRoute, '森林', '森林', 'east', '森林渐渐稀疏。', undefined, 'Forest', 102);
objectRoute = recordVisit(objectRoute, '森林', '森林', 'north', undefined, undefined, 'Forest', 101);
objectRoute = recordVisit(objectRoute, '森林小径', '森林', 'west', undefined, undefined, 'Forest Path', 103);
objectRoute = recordVisit(objectRoute, '森林深处', '森林小径', 'west', undefined, undefined, 'Forest', 104);
check(
  Object.values(objectRoute.rooms).length === 5,
  '按房间对象 ID 记录时，迷宫路线不会生成重复房间'
);
const objectForest = Object.values(objectRoute.rooms).find((room) => room.objectId === 101)!;
check(
  objectForest?.visits === 2 && objectForest.x === 1 && objectForest.y === 0,
  '返回已访问的森林房间时合并到原记录点'
);
check(
  objectRoute.edges.some(
    (edge) =>
      objectRoute.rooms[edge.from]?.objectId === 102 &&
      objectRoute.rooms[edge.to]?.objectId === 101 &&
      edge.direction === 'north'
  ) &&
    objectRoute.edges.some(
      (edge) =>
        objectRoute.rooms[edge.from]?.objectId === 101 &&
        objectRoute.rooms[edge.to]?.objectId === 103 &&
        edge.direction === 'west'
    ),
  '非网格方向仍记录为移动，地图不绘制假线'
);
check(
  !Object.values(objectRoute.rooms).some((room) => room.name === '森林' && room.x === 2 && room.y === -1),
  '同一房间的重复访问不会在错误坐标生成新节点'
);

let objectSameName = recordVisit(
  emptyMap(),
  '林间空地',
  undefined,
  undefined,
  '林间空地，南边有小路。',
  undefined,
  'Clearing',
  143
);
objectSameName = recordVisit(
  objectSameName,
  '森林',
  '林间空地',
  'east',
  '光线昏暗的森林。',
  undefined,
  'Forest',
  77
);
objectSameName = recordVisit(
  objectSameName,
  '森林',
  '森林',
  'east',
  '森林渐渐稀疏，露出群山。',
  '森林',
  'Forest',
  239
);
objectSameName = recordVisit(
  objectSameName,
  '森林',
  '森林',
  'south',
  undefined,
  '森林#2',
  'Forest',
  77
);
objectSameName = recordVisit(
  objectSameName,
  '林间空地',
  '森林',
  'south',
  '一小块林间空地，小路向东西延伸。',
  '森林',
  'Clearing',
  74
);
objectSameName = recordVisit(
  objectSameName,
  '森林',
  '林间空地',
  'south',
  '光线昏暗的森林。',
  '林间空地#2',
  'Forest',
  76
);
const sameNameRooms = Object.values(objectSameName.rooms);
check(
  sameNameRooms.length === 5,
  '对象编号不同的同名林间空地和森林会分别记录'
);
check(
  sameNameRooms.filter((room) => room.name === '林间空地').length === 2 &&
    sameNameRooms.filter((room) => room.name === '森林').length === 3,
  '同名房间按对象编号保留为多个地点'
);
check(
  sameNameRooms.some((room) => room.objectId === 143) &&
    sameNameRooms.some((room) => room.objectId === 74) &&
    sameNameRooms.some((room) => room.objectId === 76),
  '同名房间不会因为中文名或原始英文名相同而被错误合并'
);
check(
  sameNameRooms.find((room) => room.objectId === 77)?.visits === 2,
  '同一个对象编号绕回时仍会合并访问次数'
);

let collision = recordVisit(emptyMap(), 'A');
collision = recordVisit(collision, 'B', 'A', 'east');
collision = recordVisit(collision, 'C', 'B', 'north');
collision = recordVisit(collision, 'D', 'C', 'west');
collision = recordVisit(collision, 'E', 'A', 'north');
check(
  new Set(Object.values(collision.rooms).map((room) => `${room.floor}:${room.x},${room.y}`)).size ===
    Object.values(collision.rooms).length,
  '不同地点不会落在同一个地图格子上'
);

let blockedMoves = recordVisit(emptyMap(), '林间空地');
blockedMoves = recordBlockedMove(blockedMoves, '林间空地', 'north', '林间空地');
blockedMoves = recordBlockedMove(blockedMoves, '林间空地', 'north', '林间空地');
check(blockedMoves.blockedMoves?.length === 1, '受阻移动只保留一个记录点');
check(blockedMoves.blockedMoves?.[0].count === 2, '重复受阻会累加次数');
const afterBlockedMove = recordVisit(blockedMoves, '北边', '林间空地', 'north');
check(!afterBlockedMove.blockedMoves?.length, '成功移动后会清除同方向的受阻记录');

const secondForest = forests.find((room) => room.id === 'Forest#2')!;
const beyondSecond = recordVisit(
  duplicates,
  '森林深处',
  'Forest',
  'north',
  undefined,
  secondForest.id
);
check(
  beyondSecond.rooms['森林深处']?.x === secondForest.x &&
    beyondSecond.rooms['森林深处']?.y === secondForest.y - 1,
  '从同名地点移动时使用当前记录点，而不是第一个同名地点'
);

let floors = recordVisit(emptyMap(), 'Living Room');
floors = recordVisit(floors, 'Attic', 'Living Room', 'up');
floors = recordVisit(floors, 'Cellar', 'Living Room', 'down');
const attic = Object.values(floors.rooms).find((room) => room.name === 'Attic');
const cellar = Object.values(floors.rooms).find((room) => room.name === 'Cellar');
check(attic?.floor === 1 && cellar?.floor === -1, '上下楼会记录不同楼层');
check(
  attic?.x === cellar?.x && attic?.y === cellar?.y,
  '上下楼不改变平面坐标，楼层由切换按钮表达'
);
const floorBuildings = collectBuildings(floors);
check(
  floorBuildings.some((building) => building.baseId === 'white-house' && building.floor === 1),
  '白房子二层会生成独立楼层布局'
);
check(
  floorBuildings.find((building) => building.baseId === 'white-house')?.floors.length === 3,
  '楼层切换器包含地下、一层和二层'
);
const floor0Building = floorBuildings.find(
  (building) => building.baseId === 'white-house' && building.floor === 0
)!;
const floor1Building = floorBuildings.find(
  (building) => building.baseId === 'white-house' && building.floor === 1
)!;
check(
  Math.abs(
    floor0Building.bounds.x +
      floor0Building.bounds.width / 2 -
      (floor1Building.bounds.x + floor1Building.bounds.width / 2)
  ) < 1,
  '不同楼层的建筑轮廓保持同一中心'
);

let canyon = recordVisit(emptyMap(), '峡谷远眺');
canyon = recordVisit(canyon, '岩架', '峡谷远眺', 'east');
canyon = recordVisit(canyon, '峡谷底部', '岩架', 'down');
canyon = recordVisit(canyon, '彩虹尽头', '峡谷底部', 'north');
const canyonView = Object.values(canyon.rooms).find((room) => room.name === '峡谷远眺');
const ledge = Object.values(canyon.rooms).find((room) => room.name === '岩架');
const canyonBottom = Object.values(canyon.rooms).find((room) => room.name === '峡谷底部');
const rainbowEnd = Object.values(canyon.rooms).find((room) => room.name === '彩虹尽头');
check(
  canyonView?.floor === 0 && ledge?.floor === 0,
  '峡谷远眺和岩架位于地面层'
);
check(
  canyonBottom?.floor === -1 && rainbowEnd?.floor === -1,
  '峡谷底部和彩虹尽头位于地下层'
);
check(
  Boolean(
    ledge &&
      canyonBottom &&
      ledge.x === canyonBottom.x &&
      ledge.y === canyonBottom.y &&
      ledge.floor !== canyonBottom.floor
  ),
  '岩架与峡谷底部共享平面坐标但属于不同楼层，不会在同一层重叠'
);

let treePath = recordVisit(emptyMap(), '森林小径');
treePath = recordVisit(treePath, '树上', '森林小径', 'up', undefined, undefined, 'Up a Tree', 88);
const forestPath = Object.values(treePath.rooms).find((room) => room.name === '森林小径');
const tree = Object.values(treePath.rooms).find((room) => room.name === '树上');
check(tree?.floor === 1, '爬树记录到上层');
check(
  Boolean(tree && forestPath && tree.x === forestPath.x && tree.y === forestPath.y),
  '树上与森林小径共享平面坐标'
);
check(
  treePath.edges.some(
    (edge) => edge.from === forestPath?.id && edge.to === tree?.id && edge.direction === 'up'
  ),
  '爬树记录向上的地图连接'
);

let legacyTree = recordVisit(emptyMap(), '森林小径');
legacyTree = recordVisit(
  legacyTree,
  '树上',
  '森林小径',
  undefined,
  undefined,
  undefined,
  'Up a Tree',
  88
);
const beforeRepair = Object.values(legacyTree.rooms).find((room) => room.name === '树上');
check(beforeRepair?.floor === 0, '旧地图中的树上会落在地面层');
const repaired = repairMap(legacyTree);
const repairedForest = Object.values(repaired.rooms).find((room) => room.name === '森林小径');
const repairedTree = Object.values(repaired.rooms).find((room) => room.name === '树上');
check(repairedTree?.floor === 1, '载入旧地图时把树上修复到上层');
check(
  Boolean(
    repairedTree &&
      repairedForest &&
      repairedTree.x === repairedForest.x &&
      repairedTree.y === repairedForest.y
  ),
  '旧地图修复后树上与森林小径对齐'
);
check(
  repaired.edges.some(
    (edge) =>
      edge.from === repairedForest?.id &&
      edge.to === repairedTree?.id &&
      edge.direction === 'up'
  ),
  '旧地图修复后补上向上连接'
);

console.log('MAP_OK');
