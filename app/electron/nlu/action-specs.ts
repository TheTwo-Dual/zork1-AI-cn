// Single source of truth for action synonyms, parser flags and command templates.
// Adding a synonym here updates tokenization, context handling and command output together.
export type ActionKind = 'verb' | 'meta';

export interface ActionCommandContext {
  thing: string;
  destination: string;
  tool: string;
  themeIsLamp: boolean;
}

export type ActionCommand = (context: ActionCommandContext) => string | null;

export interface ActionSpec {
  action: string;
  kind: ActionKind;
  synonyms: readonly string[];
  label?: string;
  command?: ActionCommand;
  intransitive?: boolean;
  context?: boolean;
  inventoryFirst?: boolean;
  sceneryFirst?: boolean;
  targetMarker?: boolean;
  destination?: boolean;
  serial?: 'destination' | 'attack';
  instrument?: boolean;
  instrumentBefore?: boolean;
  instrumentTarget?: boolean;
  content?: boolean;
  canGive?: boolean;
  lookWhenEmpty?: boolean;
  noObjectCommand?: boolean;
  destroyTarget?: boolean;
  nounObjects?: boolean;
  placement?: boolean;
  synthetic?: boolean;
}

const fixed = (command: string): ActionCommand => () => command;

const objectCommand = (action: string): ActionCommand => ({ thing }) =>
  thing ? `${action} ${thing}` : null;

const takeCommand: ActionCommand = ({ thing, destination }) => {
  if (thing && destination) return `give ${thing} to ${destination}`;
  return thing ? `take ${thing}` : null;
};

const placeCommand: ActionCommand = ({ thing, destination }) => {
  if (thing && destination) return `put ${thing} in ${destination}`;
  return thing ? `drop ${thing}` : null;
};

const pourCommand: ActionCommand = ({ thing, destination }) => {
  if (thing && destination) return `pour ${thing} in ${destination}`;
  return thing ? `pour ${thing}` : null;
};

const throwCommand: ActionCommand = ({ thing, destination }) => {
  if (thing && destination) return `put ${thing} in ${destination}`;
  return thing ? `throw ${thing}` : null;
};

const attackCommand: ActionCommand = ({ thing, tool }) => {
  if (!thing) return null;
  return tool ? `attack ${thing} with ${tool}` : `attack ${thing}`;
};

const destroyCommand: ActionCommand = ({ thing, tool }) => {
  if (!thing) return null;
  if (tool) return `break ${thing} with ${tool}`;
  // Zork's DESTROY syntax needs a tool; THROW is the tool-free way to smash the egg.
  return thing.toLowerCase() === 'egg' ? 'throw egg' : `break ${thing}`;
};

const openCommand: ActionCommand = ({ thing, tool, themeIsLamp }) => {
  if (themeIsLamp) return 'turn on lamp';
  if (thing && tool) return `unlock ${thing} with ${tool}`;
  return thing ? `open ${thing}` : null;
};

const closeCommand: ActionCommand = ({ thing, themeIsLamp }) => {
  if (themeIsLamp) return 'turn off lamp';
  return thing ? `close ${thing}` : null;
};

const unlockCommand: ActionCommand = ({ thing, tool }) => {
  if (!thing) return null;
  return tool ? `unlock ${thing} with ${tool}` : `unlock ${thing}`;
};

const lockCommand: ActionCommand = ({ thing, tool }) => {
  if (!thing) return null;
  return tool ? `lock ${thing} with ${tool}` : `lock ${thing}`;
};

const lightCommand: ActionCommand = ({ thing, themeIsLamp }) => {
  if (themeIsLamp) return 'turn on lamp';
  return thing ? `light ${thing}` : null;
};

const extinguishCommand: ActionCommand = ({ thing, themeIsLamp }) => {
  if (themeIsLamp) return 'turn off lamp';
  return thing ? `extinguish ${thing}` : null;
};

const listenCommand: ActionCommand = ({ thing }) =>
  thing ? `listen to ${thing}` : 'listen';

const enterCommand: ActionCommand = ({ thing }) => (thing ? `enter ${thing}` : null);

const throwAtCommand: ActionCommand = ({ thing, destination }) =>
  thing && destination ? `throw ${thing} at ${destination}` : null;

const giveCommand: ActionCommand = ({ thing, destination }) =>
  thing && destination ? `give ${thing} to ${destination}` : null;

export const ACTION_SPECS: readonly ActionSpec[] = [
  { action: 'inventory', kind: 'meta', synonyms: ['物品栏', '背包', '清单'] },
  { action: 'score', kind: 'meta', synonyms: ['得分', '分数', '成绩'] },
  { action: 'save', kind: 'meta', synonyms: ['保存游戏', '保存进度', '存档'] },
  { action: 'restore', kind: 'meta', synonyms: ['恢复游戏', '载入存档', '加载存档', '读档'] },
  { action: 'again', kind: 'meta', synonyms: ['再来一次', '再来一遍', '再来', '重复', '继续'], command: fixed('again'), intransitive: true },
  { action: 'wait', kind: 'meta', synonyms: ['等一会', '等一下', '等待', '稍等', '稍候', '等等', '等'], command: fixed('wait'), intransitive: true },
  { action: 'quit', kind: 'meta', synonyms: ['离开游戏', '结束游戏', '退出'] },
  { action: 'yes', kind: 'meta', synonyms: ['是', '是的', '对', '好'] },
  { action: 'no', kind: 'meta', synonyms: ['不', '否', '不要'] },
  { action: 'look', kind: 'meta', synonyms: ['周围', '四周', '附近', '四下'], command: fixed('look'), intransitive: true },
  { action: 'up', kind: 'meta', synonyms: ['上楼', '上去'] },
  { action: 'down', kind: 'meta', synonyms: ['下楼', '下去'] },
  { action: 'out', kind: 'meta', synonyms: ['出门', '到外面', '走到外面', '出来'] },
  { action: 'in', kind: 'meta', synonyms: ['进屋', '进来', '进去', '到里面', '走到里面'] },

  { action: 'examine', kind: 'verb', synonyms: ['环顾', '环视', '看看', '看一下', '看一看', '瞧瞧', '查看', '检查', '观察', '看'], label: '查看', command: objectCommand('examine'), context: true, sceneryFirst: true, content: true, lookWhenEmpty: true },
  { action: 'jump', kind: 'verb', synonyms: ['跳起', '跳'], command: fixed('jump'), intransitive: true },
  { action: 'listen', kind: 'verb', synonyms: ['听听', '听'], label: '听', command: listenCommand, context: true, intransitive: true },
  { action: 'swim', kind: 'verb', synonyms: ['游泳', '游'], command: fixed('swim'), intransitive: true },
  { action: 'pray', kind: 'verb', synonyms: ['祈祷', '祷告'], command: fixed('pray'), intransitive: true },
  { action: 'take', kind: 'verb', synonyms: ['拿起来', '拿出来', '拿出去', '拿走', '捡起来', '捡走', '拾起来', '取出来', '取走', '拿', '取', '捡', '拾取'], label: '拿', command: takeCommand, context: true, content: true, canGive: true },
  { action: 'drop', kind: 'verb', synonyms: ['放下来', '扔下来', '丢下来', '放下', '扔下', '丢下', '撂下', '扔掉', '丢'], label: '放下', command: objectCommand('drop'), context: true, inventoryFirst: true, targetMarker: true },
  { action: 'pour', kind: 'verb', synonyms: ['倒进', '倒入', '倒到', '倒'], label: '倒', command: pourCommand, destination: true },
  { action: 'place', kind: 'verb', synonyms: ['放置', '放进', '放入', '放到', '放在', '塞进', '塞入', '塞到', '扔进', '扔入', '扔到', '丢进', '丢入', '丢到', '投入', '投进', '投到', '放'], label: '放', command: placeCommand, destination: true, serial: 'destination', placement: true },
  { action: 'open', kind: 'verb', synonyms: ['打开', '开启', '开开', '开'], label: '打开', command: openCommand, context: true, instrument: true, instrumentBefore: true, instrumentTarget: true },
  { action: 'close', kind: 'verb', synonyms: ['关闭', '关上', '关掉', '关'], label: '关上', command: closeCommand, context: true },
  { action: 'read', kind: 'verb', synonyms: ['阅读', '读'], label: '阅读', command: objectCommand('read'), context: true, inventoryFirst: true, sceneryFirst: true },
  { action: 'wave', kind: 'verb', synonyms: ['挥动', '挥舞', '摇动', '摇晃', '挥'], label: '挥动', command: objectCommand('wave'), context: true, inventoryFirst: true },
  { action: 'light', kind: 'verb', synonyms: ['点亮', '点着', '点燃', '点开'], label: '点亮', command: lightCommand, context: true, inventoryFirst: true },
  { action: 'extinguish', kind: 'verb', synonyms: ['熄灭', '吹灭'], label: '熄灭', command: extinguishCommand, context: true, inventoryFirst: true },
  { action: 'eat', kind: 'verb', synonyms: ['吃掉', '吃'], label: '吃', command: objectCommand('eat'), context: true, inventoryFirst: true, content: true },
  { action: 'drink', kind: 'verb', synonyms: ['喝掉', '喝'], label: '喝', command: objectCommand('drink'), context: true, inventoryFirst: true, content: true },
  { action: 'wear', kind: 'verb', synonyms: ['穿上', '戴上', '穿', '戴'], label: '穿上', command: objectCommand('wear'), context: true, inventoryFirst: true },
  { action: 'take-off', kind: 'verb', synonyms: ['脱下', '摘下', '脱'], label: '脱下', command: objectCommand('take off'), context: true, inventoryFirst: true },
  { action: 'attack', kind: 'verb', synonyms: ['攻击', '砍', '杀', '打'], label: '攻击', command: attackCommand, context: true, instrument: true, instrumentBefore: true, serial: 'attack' },
  { action: 'touch', kind: 'verb', synonyms: ['触摸', '摸'], label: '触摸', command: objectCommand('touch'), context: true },
  { action: 'climb', kind: 'verb', synonyms: ['爬上', '攀上', '攀爬', '爬'], command: objectCommand('climb'), intransitive: true },
  { action: 'enter', kind: 'verb', synonyms: ['走进', '进入', '钻入', '钻进', '进'], label: '进入', command: enterCommand, nounObjects: true },
  { action: 'enter-window', kind: 'verb', synonyms: ['钻窗', '钻窗户', '穿窗', '穿窗户', '爬窗', '爬窗户', '翻窗', '翻窗户'], command: fixed('enter window'), intransitive: true },
  { action: 'lock', kind: 'verb', synonyms: ['锁上', '锁住', '锁'], command: lockCommand, instrument: true, instrumentBefore: true, instrumentTarget: true },
  { action: 'unlock', kind: 'verb', synonyms: ['解锁', '开锁'], command: unlockCommand, instrument: true, instrumentBefore: true, instrumentTarget: true },
  { action: 'turn-on', kind: 'verb', synonyms: ['点灯', '开灯'], command: fixed('turn on lamp'), noObjectCommand: true },
  { action: 'turn-off', kind: 'verb', synonyms: ['灭灯', '关灯'], command: fixed('turn off lamp'), noObjectCommand: true },
  { action: 'push', kind: 'verb', synonyms: ['推'], label: '推', command: objectCommand('push'), context: true },
  { action: 'pull', kind: 'verb', synonyms: ['拉'], label: '拉', command: objectCommand('pull'), context: true },
  { action: 'destroy', kind: 'verb', synonyms: ['砸碎', '砸烂', '砸坏', '砸破', '砸开', '砸', '打碎', '打烂', '打坏', '敲碎', '敲烂', '敲开', '敲', '摔碎', '摔烂', '弄碎', '弄坏', '搞碎', '毁掉', '摧毁', '破坏'], label: '砸', command: destroyCommand, context: true, instrument: true, destroyTarget: true },
  { action: 'throw', kind: 'verb', synonyms: ['扔', '投掷', '抛', '掷', '摔'], label: '扔', command: throwCommand, context: true, targetMarker: true, destination: true, serial: 'destination' },
  { action: 'smell', kind: 'verb', synonyms: ['闻', '嗅'], label: '闻', command: objectCommand('smell'), context: true },
  { action: 'count', kind: 'verb', synonyms: ['数'], label: '数', command: objectCommand('count'), context: true },

  { action: 'throw-at', kind: 'verb', synonyms: [], command: throwAtCommand, synthetic: true },
  { action: 'give', kind: 'verb', synonyms: [], label: '给', command: giveCommand, synthetic: true },
];

export const ACTION_BY_NAME = new Map(ACTION_SPECS.map((spec) => [spec.action, spec]));

export interface ActionLexiconEntry {
  zh: string;
  kind: ActionKind;
  action: string;
}

export const ACTION_LEXICON: ActionLexiconEntry[] = ACTION_SPECS.filter(
  (spec) => !spec.synthetic
).flatMap((spec) => spec.synonyms.map((zh) => ({ zh, kind: spec.kind, action: spec.action })));

function actionSet(key: keyof ActionSpec): Set<string> {
  return new Set(ACTION_SPECS.filter((spec) => spec[key] === true).map((spec) => spec.action));
}

export const INTRANSITIVE_ACTIONS = actionSet('intransitive');
export const CONTEXT_ACTIONS = actionSet('context');
export const INVENTORY_ACTIONS = actionSet('inventoryFirst');
export const TARGET_MARKER_ACTIONS = actionSet('targetMarker');
export const DESTINATION_ACTIONS = actionSet('destination');
export const INSTRUMENT_ACTIONS = actionSet('instrument');
export const INSTRUMENT_BEFORE_ACTIONS = actionSet('instrumentBefore');
export const INSTRUMENT_TARGET_ACTIONS = actionSet('instrumentTarget');
export const CONTENT_ACTIONS = actionSet('content');
export const SERIAL_DESTINATION_ACTIONS = new Set(
  ACTION_SPECS.filter((spec) => spec.serial === 'destination').map((spec) => spec.action)
);

export const VERB_ZH: Record<string, string> = Object.fromEntries(
  ACTION_SPECS.filter((spec) => spec.label).map((spec) => [spec.action, spec.label!])
);
