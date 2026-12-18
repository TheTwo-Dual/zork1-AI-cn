import { existsSync, readFileSync } from 'node:fs';
import process from 'node:process';

const GAME_API = (process.env.GAME_API_URL || 'http://127.0.0.1:8787').replace(/\/$/, '');
const LLM_BASE = (process.env.LLM_BASE_URL || 'http://127.0.0.1:8080/v1').replace(/\/$/, '');
const LLM_MODEL = process.env.LLM_MODEL || 'qwen3-0.6b';
const LLM_API_KEY = process.env.LLM_API_KEY || '';
const GAME_API_TOKEN = process.env.GAME_API_TOKEN || '';
const MAX_STEPS = Number(process.env.MAX_STEPS || 200);
const GOAL_SCORE = Number(process.env.GOAL_SCORE || 350);
const RESET = process.env.RESET === '1';
const SPECTATE = process.env.SPECTATE === '1';
const STEP_DELAY_MS = Number(process.env.STEP_DELAY_MS || (SPECTATE ? 1500 : 0));

const SYSTEM_PROMPT_FILE = process.env.SYSTEM_PROMPT_FILE || '';
const DEFAULT_PROMPT_FILE = new URL('../prompts/zork-player.txt', import.meta.url);
const SYSTEM_PROMPT = SYSTEM_PROMPT_FILE
  ? readFileSync(SYSTEM_PROMPT_FILE, 'utf8')
  : process.env.SYSTEM_PROMPT ||
    (existsSync(DEFAULT_PROMPT_FILE)
      ? readFileSync(DEFAULT_PROMPT_FILE, 'utf8')
      : [
          '你在玩中文版 Zork I。根据当前画面只输出下一条要执行的命令。',
          '只输出命令本身，不要解释、编号、Markdown、引号或句号。',
          '优先探索新地点、拿取宝物，并把宝物放回白房子的奖杯柜。',
          '需要光源时先点灯；遇到敌人先评估武器。',
          '游戏追问物品时，回答具体物品名；上一条命令被拒绝时换一种说法，不要重复。',
        ].join('\n'));

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function requestJson(url, options = {}) {
  const response = await fetch(url, {
    ...options,
    signal: AbortSignal.timeout(120000),
  });
  const body = await response.text();
  let payload;
  try {
    payload = body ? JSON.parse(body) : {};
  } catch {
    throw new Error(`${url} 返回了非 JSON 内容：${body.slice(0, 200)}`);
  }
  if (!response.ok) throw new Error(`${url} HTTP ${response.status}: ${body.slice(0, 300)}`);
  return payload;
}

function gameHeaders() {
  return GAME_API_TOKEN ? { Authorization: `Bearer ${GAME_API_TOKEN}` } : {};
}

async function gameState() {
  const payload = await requestJson(`${GAME_API}/state`, { headers: gameHeaders() });
  if (!payload.ok) throw new Error(payload.error || '读取游戏状态失败。');
  return payload.state;
}

async function gameCommand(command) {
  return requestJson(`${GAME_API}/${SPECTATE ? 'say' : 'command'}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...gameHeaders() },
    body: JSON.stringify({ command }),
  });
}

async function chat(messages) {
  const headers = { 'Content-Type': 'application/json' };
  if (LLM_API_KEY) headers.Authorization = `Bearer ${LLM_API_KEY}`;
  const payload = await requestJson(`${LLM_BASE}/chat/completions`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      model: LLM_MODEL,
      messages,
      temperature: 0.2,
      max_tokens: 48,
      stream: false,
    }),
  });
  const content = payload?.choices?.[0]?.message?.content;
  if (typeof content !== 'string' || !content.trim()) {
    throw new Error('模型没有返回文本内容。');
  }
  return content;
}

function extractCommand(content) {
  const line = content
    .replace(/```[a-z]*/gi, '')
    .split('\n')
    .map((item) => item.trim())
    .find(Boolean);
  if (!line) return '';
  return line
    .replace(/^(命令|下一条命令|输入|执行)\s*[:：]\s*/i, '')
    .replace(/^["'“”‘’`]+|["'“”‘’`。！!]+$/g, '')
    .trim()
    .slice(0, 100);
}

function recentContext(history) {
  if (!history.length) return '（还没有执行过命令）';
  return history
    .slice(-8)
    .map((item) => `- ${item.command} → ${item.ok ? '成功' : `失败：${item.clarify || '未知原因'}`}`)
    .join('\n');
}

async function main() {
  console.log(`游戏 API：${GAME_API}`);
  console.log(`模型：${LLM_MODEL} @ ${LLM_BASE}`);
  console.log(SPECTATE ? '旁观模式：命令会显示在游戏窗口里。' : '接口模式：只通过 HTTP 发送命令。');
  if (RESET) {
    const reset = await requestJson(`${GAME_API}/restart`, {
      method: 'POST',
      headers: gameHeaders(),
    });
    console.log(`重新开始：${reset.ok ? '成功' : reset.error || '失败'}`);
  }

  const history = [];
  let lastCommand = '';
  let repeatCount = 0;

  for (let step = 1; step <= MAX_STEPS; step += 1) {
    const state = await gameState();
    console.log(`\n[${step}] ${state.room} · ${state.score} 分 · ${state.turns} 步`);
    if (state.score >= GOAL_SCORE) {
      console.log(`达到目标分数 ${GOAL_SCORE}，停止。`);
      return;
    }
    if (/Master Adventurer|游戏结束|你已通关/i.test(state.text)) {
      console.log('检测到通关/结束提示，停止。');
      return;
    }

    const inventory = state.inventory.length
      ? state.inventory.map((item) => item.name || item).join('、')
      : '（空）';
    const prompt = [
      `地点：${state.room}｜分数：${state.score}｜步数：${state.turns}`,
      `物品栏：${inventory}`,
      `当前画面：\n${state.text.slice(-5000)}`,
      `\n最近命令：\n${recentContext(history)}`,
      repeatCount >= 2 ? `\n注意：你已连续重复「${lastCommand}」${repeatCount} 次，必须换一个命令。` : '',
      '\n请只输出下一条中文命令。',
    ].join('\n');

    let content;
    try {
      content = await chat([
        { role: 'system', content: SYSTEM_PROMPT },
        { role: 'user', content: prompt },
      ]);
    } catch (error) {
      console.error(`模型调用失败：${error instanceof Error ? error.message : error}`);
      await sleep(2000);
      continue;
    }

    const command = extractCommand(content);
    if (!command) {
      console.error(`模型输出无法提取命令：${content.slice(0, 120)}`);
      continue;
    }

    if (command === lastCommand) repeatCount += 1;
    else {
      lastCommand = command;
      repeatCount = 0;
    }

    const result = await gameCommand(command);
    const next = result.state;
    console.log(`> ${command}${result.command ? `  (${result.command})` : ''}`);
    if (!result.ok) console.log(`  被拒绝：${result.clarify || '未知原因'}`);
    if (next) console.log(`  → ${next.room} · ${next.score} 分 · ${next.turns} 步`);
    history.push({ command, ok: Boolean(result.ok), clarify: result.clarify });
    if (STEP_DELAY_MS > 0) await sleep(STEP_DELAY_MS);
  }

  console.log(`达到最大步数 ${MAX_STEPS}，停止。`);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
