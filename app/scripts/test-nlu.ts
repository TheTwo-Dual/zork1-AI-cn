import http from 'node:http';
import { NluService } from '../electron/nlu';
import type { NluConfig } from '../electron/nlu/types';
import type { GlossaryEntry } from '../electron/llm';

const glossary: GlossaryEntry[] = [
  { zh: '邮箱', en: 'mailbox', type: 'item', note: '' },
  { zh: '灯', en: 'lamp', type: 'item', note: '' },
  { zh: '蛋', en: 'egg', type: 'item', note: '' },
];
const vocabulary = new Set(['examine', 'mailbox', 'turn', 'on', 'lamp', 'north', 'take', 'egg']);
const context = { room: '白房子西侧', score: 0, turns: 0, recent: [] };

function assert(condition: boolean, message: string) {
  if (!condition) throw new Error(message);
  console.log(`✓ ${message}`);
}

const rulesConfig: NluConfig = {
  backend: 'rules',
  local: {
    enabled: false,
    baseUrl: '',
    model: '',
    modelPath: '',
    apiKey: '',
    temperature: 0,
    timeoutMs: 1000,
  },
  cloud: {
    enabled: false,
    baseUrl: '',
    model: '',
    modelPath: '',
    apiKey: '',
    temperature: 0,
    timeoutMs: 1000,
  },
  freeChat: false,
  maxTokens: 128,
};

async function main() {
  const rules = new NluService(rulesConfig, glossary, vocabulary);
  const ruleResult = await rules.interpret('看看邮箱', context);
  assert(ruleResult.command === 'examine mailbox', '规则解析：看看邮箱 -> examine mailbox');
  assert(ruleResult.source === 'rules', '规则模式来源正确');

  const bareTake = await rules.interpret('拿起', context);
  assert(bareTake.command === 'take', '规则解析：拿起 -> take');
  const contextualTake = await rules.interpret('拿起', {
    ...context,
    observation: 'In the bird\'s nest is a large egg encrusted with precious jewels.',
  });
  assert(contextualTake.command === 'take egg', '拿起结合场景 -> take egg');
  const ambiguous = await rules.interpret('拿起', {
    ...context,
    observation: 'There is a small mailbox here. A lamp is on the table.',
  });
  assert(ambiguous.command === null, '多物品时命令应为空');
  assert(ambiguous.pending?.verb === 'take', '多物品时应保留待补全动作');
  const answered = await rules.interpret('邮箱', {
    ...context,
    observation: 'There is a small mailbox here. A lamp is on the table.',
    pending: ambiguous.pending,
  });
  assert(answered.command === 'take mailbox', '回答物品名后补成 take mailbox');
  const followUpTake = await rules.interpret('蛋', {
    ...context,
    recent: [{ zh: '拿起', en: 'take' }],
  });
  assert(followUpTake.command === 'take egg', '拿起后的物品名补成 take egg');

  const darkResult = await rules.interpret('这里太黑了', context);
  assert(darkResult.command === 'turn on lamp', '规则解析：这里太黑了 -> turn on lamp');
  assert(darkResult.source === 'rules', '黑暗提示走规则模式');

  const windowLook = await rules.interpret('进入窗户', { ...context, room: '白房子北侧' });
  assert(windowLook.command === 'examine window', '普通窗户：进入窗户回退为查看');
  const windowEnter = await rules.interpret('进入窗户', { ...context, room: '屋后' });
  assert(windowEnter.command === 'enter window', '屋后窗户：进入窗户保留进入');

  const englishHelp = await rules.interpret('what can i do next', context);
  assert(englishHelp.command === null, '英文提问不直接发送给游戏');
  assert(Boolean(englishHelp.clarify?.includes('玩法')), '英文提问返回中文玩法提示');
  const englishNoise = await rules.interpret('bad game', context);
  assert(englishNoise.command === null, '无效英文不会变成 Zork 命令');

  let requests = 0;
const server = http.createServer((request, response) => {
  let body = '';
  request.on('data', (chunk) => {
    body += chunk;
  });
  request.on('end', () => {
    requests += 1;
    const payload = JSON.parse(body) as {
      messages?: Array<{ content?: string }>;
    };
    const system = payload.messages?.[0]?.content ?? '';
    const content = system.includes('游戏助手')
      ? '这是自由对话的回复。'
      : '```json\n{"command":"turn on lamp","confidence":0.92,"clarify":null}\n```';
    response.writeHead(200, { 'Content-Type': 'application/json' });
    response.end(
      JSON.stringify({
        choices: [{ message: { content } }],
      })
    );
  });
});
await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
const address = server.address();
if (!address || typeof address === 'string') throw new Error('测试服务器启动失败');
const baseUrl = `http://127.0.0.1:${address.port}/v1`;

const cloudConfig: NluConfig = {
  ...rulesConfig,
  backend: 'cloud',
  cloud: {
    enabled: true,
    baseUrl,
    model: 'test-model',
    modelPath: '',
    apiKey: '',
    temperature: 0.1,
    timeoutMs: 5000,
  },
  freeChat: true,
};

const cloud = new NluService(cloudConfig, glossary, vocabulary);
const cloudResult = await cloud.interpret('伸手不见五指', context);
assert(cloudResult.command === 'turn on lamp', '云端后端解析自然语言');
assert(cloudResult.source === 'cloud', '云端来源正确');

const chat = await cloud.chat('我该怎么开始？', context, []);
assert(chat.reply === '这是自由对话的回复。', '自由对话返回模型回复');
assert(chat.source === 'cloud', '自由对话来源正确');

const noChat = new NluService({ ...cloudConfig, freeChat: false }, glossary, vocabulary);
const blocked = await noChat.chat('你好', context, []);
assert(blocked.source === 'rules' && blocked.reply.includes('未开启'), '未开启自由对话时拒绝对话');

const localConfig: NluConfig = {
  ...cloudConfig,
  backend: 'local',
  local: { ...cloudConfig.cloud, enabled: true },
};
const local = new NluService(localConfig, glossary, vocabulary);
const warmed = await local.warmup();
assert(warmed.state === 'ready', '本地模型预热后状态就绪');
assert(warmed.backend === 'local', '预热后来源为本地模型');
assert(requests === 3, '预热、命令与对话共发起三次模型请求');

const offlineConfig: NluConfig = {
  ...localConfig,
  local: {
    ...localConfig.local,
    baseUrl: 'http://127.0.0.1:1/v1',
    timeoutMs: 300,
  },
};
const offline = new NluService(offlineConfig, glossary, vocabulary);
const offlineStatus = await offline.warmup();
assert(offlineStatus.state === 'unavailable', '模型不可用时状态为 unavailable');
assert(offlineStatus.backend === 'rules', '模型不可用时显示规则模式');
const offlineResult = await offline.interpret('伸手不见五指', context);
assert(offlineResult.source === 'rules', '模型不可用时自动回退规则模式');
assert(Boolean(offlineResult.warning?.includes('规则模式')), '回退时提示规则模式');

server.close();
  console.log('NLU_OK');
}

void main();
