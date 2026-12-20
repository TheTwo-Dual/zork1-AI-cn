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
const ENABLE_TOOLS = !/^(0|false|no|off)$/i.test(process.env.ENABLE_TOOLS || '1');
const SHOW_REASONING = !/^(0|false|no|off)$/i.test(process.env.SHOW_REASONING || '1');
const REASONING_EFFORT = ['low', 'medium', 'high'].includes(
  String(process.env.REASONING_EFFORT || '').toLowerCase()
)
  ? String(process.env.REASONING_EFFORT).toLowerCase()
  : 'off';
const THINKING_BUDGET = Math.max(0, Number(process.env.THINKING_BUDGET || 0));
const TOOL_ROUNDS = Math.max(1, Number(process.env.TOOL_ROUNDS || 4));
const CONFIGURED_MAX_TOKENS = Math.max(0, Number(process.env.MAX_TOKENS || 0));
const MAX_TOKENS =
  CONFIGURED_MAX_TOKENS > 0 ? CONFIGURED_MAX_TOKENS : REASONING_EFFORT === 'off' ? 256 : 1024;
const MAX_STATE_CHARS = Math.max(1000, Number(process.env.MAX_STATE_CHARS || 4000));
const MAX_TOOL_CHARS = Math.max(500, Number(process.env.MAX_TOOL_CHARS || 3000));
const MAX_HISTORY_MESSAGES = Math.max(0, Number(process.env.MAX_HISTORY_MESSAGES || 12));
const MAX_HISTORY_CHARS = Math.max(0, Number(process.env.MAX_HISTORY_CHARS || 6000));
const MAX_HISTORY_COMMANDS = Math.max(1, Number(process.env.MAX_HISTORY_COMMANDS || 12));
const LLM_TIMEOUT_MS = Math.max(5000, Number(process.env.LLM_TIMEOUT_MS || 120000));
const LLM_RETRIES = Math.max(0, Number(process.env.LLM_RETRIES || 2));
const LLM_RETRY_BASE_MS = Math.max(250, Number(process.env.LLM_RETRY_BASE_MS || 1000));
const MAX_MODEL_FAILURES = Math.max(1, Number(process.env.MAX_MODEL_FAILURES || 5));
const THINKING_TEMPLATE = /qwen3|qwq|deepseek-r1|reason/i.test(LLM_MODEL);

const TOOLS = [
  {
    type: 'function',
    function: {
      name: 'view_map',
      description: '查看已经探索过的地图文字版：房间、楼层、出口和受阻方向。',
      parameters: { type: 'object', properties: {}, additionalProperties: false },
    },
  },
  {
    type: 'function',
    function: {
      name: 'view_inventory',
      description: '查看当前物品栏中的物品文字列表。',
      parameters: { type: 'object', properties: {}, additionalProperties: false },
    },
  },
];

const TOOL_PROMPT = `

【可用工具】
- view_map：需要确认已探索路线、出口或受阻方向时调用。
- view_inventory：需要确认背包里有什么时调用。
如果接口不支持函数调用，也可以只输出一行 TOOL view_map 或 TOOL view_inventory 来请求工具。
工具只用于辅助决策；拿到结果后，最终仍然只输出下一条中文游戏命令。`;

const EFFORT_PROMPT = {
  low: '\n\n【思考强度：低】只做必要判断，思考保持简短。',
  medium: '\n\n【思考强度：中】简要比较路线、出口和物品，再决定下一步。',
  high: '\n\n【思考强度：高】仔细检查地图、出口、风险和最近失败，再决定下一步。',
}[REASONING_EFFORT] || '';

const SYSTEM_PROMPT_FILE = process.env.SYSTEM_PROMPT_FILE || '';
const DEFAULT_PROMPT_FILE = new URL('../prompts/zork-player.txt', import.meta.url);
const BASE_SYSTEM_PROMPT = SYSTEM_PROMPT_FILE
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
const SYSTEM_PROMPT = `${BASE_SYSTEM_PROMPT}${ENABLE_TOOLS ? TOOL_PROMPT : ''}${EFFORT_PROMPT}`;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function truncate(text, max = 4000) {
  return text.length > max ? `${text.slice(0, max)}\n…（已截断）` : text;
}

function tailTruncate(text, max) {
  return text.length > max ? `…（前面已省略）\n${text.slice(-max)}` : text;
}

async function requestJson(url, options = {}) {
  let response;
  try {
    response = await fetch(url, {
      ...options,
      signal: AbortSignal.timeout(LLM_TIMEOUT_MS),
    });
  } catch (cause) {
    const timedOut = cause?.name === 'TimeoutError' || cause?.name === 'AbortError';
    const error = new Error(
      `${url} ${timedOut ? '请求超时' : `网络错误：${cause instanceof Error ? cause.message : cause}`}`
    );
    error.retryable = true;
    error.cause = cause;
    throw error;
  }
  const body = await response.text();
  let payload;
  try {
    payload = body ? JSON.parse(body) : {};
  } catch {
    const error = new Error(`${url} 返回了非 JSON 内容：${body.slice(0, 200)}`);
    error.status = response.status;
    if (response.ok) error.fatal = true;
    throw error;
  }
  if (!response.ok) {
    const error = new Error(`${url} HTTP ${response.status}: ${body.slice(0, 300)}`);
    error.status = response.status;
    const retryAfter = response.headers.get('retry-after');
    if (retryAfter) {
      const seconds = Number(retryAfter);
      const date = Date.parse(retryAfter);
      if (Number.isFinite(seconds)) error.retryAfterMs = Math.max(0, seconds * 1000);
      else if (Number.isFinite(date)) error.retryAfterMs = Math.max(0, date - Date.now());
    }
    throw error;
  }
  return payload;
}

function llmCompletionUrl() {
  return LLM_BASE.endsWith('/chat/completions') ? LLM_BASE : `${LLM_BASE}/chat/completions`;
}

function isRetryable(error) {
  if (error?.fatal) return false;
  const status = Number(error?.status);
  if (Number.isFinite(status) && status > 0) {
    return status === 408 || status === 409 || status === 425 || status === 429 || status >= 500;
  }
  return error?.retryable !== false;
}

function describeError(error) {
  if (error?.status) return `HTTP ${error.status}`;
  return error instanceof Error ? error.message : String(error);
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

async function runTool(call) {
  if (call.name === 'view_map') {
    const payload = await requestJson(`${GAME_API}/map`, { headers: gameHeaders() });
    return truncate(String(payload.map ?? payload.text ?? '地图不可用。'), MAX_TOOL_CHARS);
  }
  if (call.name === 'view_inventory') {
    const payload = await requestJson(`${GAME_API}/inventory`, { headers: gameHeaders() });
    return truncate(String(payload.text ?? '物品栏不可用。'), Math.min(MAX_TOOL_CHARS, 1500));
  }
  return `未知工具：${call.name || '(空)'}`;
}

function parseTextTool(content) {
  const json = content.match(/\{[^}]*"tool"\s*:\s*"(view_map|view_inventory)"/i);
  if (json) return json[1];
  const line = content.match(
    /(?:^|\n)\s*(?:TOOL|工具)\s*[:：]?\s*(view_map|view_inventory)\b/i
  );
  return line ? line[1] : '';
}

function splitThinking(content) {
  const match = content.match(/<think(?:ing)?>([\s\S]*?)<\/think(?:ing)?>/i);
  if (!match) return { content: content.trim(), reasoning: '' };
  return {
    content: content.replace(match[0], '').trim(),
    reasoning: match[1].trim(),
  };
}

function reasoningFrom(message, payload) {
  const candidates = [
    message?.reasoning_content,
    message?.reasoning,
    message?.thinking,
    payload?.reasoning_content,
    payload?.reasoning,
  ];
  return candidates.find((value) => typeof value === 'string' && value.trim())?.trim() || '';
}

function buildBody(messages, tools) {
  const body = {
    model: LLM_MODEL,
    messages,
    temperature: 0.2,
    max_tokens: MAX_TOKENS,
    stream: false,
  };
  if (tools.length) {
    body.tools = tools;
    body.tool_choice = 'auto';
  }
  if (REASONING_EFFORT !== 'off') {
    body.reasoning_effort = REASONING_EFFORT;
    if (THINKING_BUDGET > 0) body.reasoning_budget = THINKING_BUDGET;
    if (THINKING_TEMPLATE) body.chat_template_kwargs = { enable_thinking: true };
  } else if (THINKING_TEMPLATE) {
    body.chat_template_kwargs = { enable_thinking: false };
  }
  return body;
}

async function postChat(body) {
  const headers = { 'Content-Type': 'application/json' };
  if (LLM_API_KEY) headers.Authorization = `Bearer ${LLM_API_KEY}`;
  let lastError;
  for (let attempt = 0; attempt <= LLM_RETRIES; attempt += 1) {
    try {
      const payload = await requestJson(llmCompletionUrl(), {
        method: 'POST',
        headers,
        body: JSON.stringify(body),
      });
      if (payload?.error) {
        const error = new Error(
          `模型接口返回错误：${payload.error.message || JSON.stringify(payload.error).slice(0, 300)}`
        );
        error.fatal = true;
        throw error;
      }
      const choice = payload?.choices?.[0];
      if (!choice) {
        const error = new Error('模型接口没有返回 choices。');
        error.fatal = true;
        throw error;
      }
      const message = choice.message ?? {};
      const rawContent = typeof message.content === 'string' ? message.content : '';
      const split = splitThinking(rawContent);
      const reasoning = [split.reasoning, reasoningFrom(message, payload)].filter(Boolean).join('\n');
      const toolCalls = Array.isArray(message.tool_calls)
        ? message.tool_calls.map((call, index) => {
            const args = call?.function?.arguments;
            return {
              id: call?.id || `tool-${index + 1}`,
              name: call?.function?.name || '',
              arguments: typeof args === 'string' ? args : JSON.stringify(args ?? {}),
            };
          })
        : [];
      if (choice.finish_reason === 'length' && !split.content && !toolCalls.length) {
        console.warn('模型输出达到 max_tokens 上限，内容为空；将重试。');
        const error = new Error('模型输出被 max_tokens 截断。');
        error.retryable = true;
        error.truncated = true;
        throw error;
      }
      return { content: split.content, reasoning, toolCalls, toolsSupported: true };
    } catch (error) {
      lastError = error;
      if (!isRetryable(error) || attempt === LLM_RETRIES) throw error;
      if (error.truncated) {
        body = { ...body, max_tokens: Math.min(4096, (body.max_tokens || MAX_TOKENS) * 2) };
        console.warn(`提高 max_tokens 到 ${body.max_tokens} 后重试。`);
      }
      const delay = Math.min(30000, error.retryAfterMs ?? LLM_RETRY_BASE_MS * 2 ** attempt);
      console.warn(
        `模型请求失败（${describeError(error)}），${Math.round(delay / 1000)} 秒后重试 ${attempt + 1}/${LLM_RETRIES}…`
      );
      await sleep(delay);
    }
  }
  throw lastError;
}

async function chat(messages, { tools = [] } = {}) {
  let body = buildBody(messages, tools);
  try {
    return await postChat(body);
  } catch (error) {
    if (![400, 422].includes(error.status)) throw error;

    if ('reasoning_effort' in body || 'reasoning_budget' in body) {
      body = { ...body };
      delete body.reasoning_effort;
      delete body.reasoning_budget;
      console.warn('模型不支持思考强度参数，保留思考模板并重试。');
      try {
        return await postChat(body);
      } catch (retryError) {
        error = retryError;
        if (![400, 422].includes(error.status)) throw error;
      }
    }
    if ('chat_template_kwargs' in body) {
      body = { ...body };
      delete body.chat_template_kwargs;
      console.warn('模型不支持思考模板参数，已回退为默认思考设置。');
      try {
        return await postChat(body);
      } catch (retryError) {
        error = retryError;
        if (![400, 422].includes(error.status)) throw error;
      }
    }
    if (body.tools?.length) {
      body = { ...body };
      delete body.tools;
      delete body.tool_choice;
      console.warn('模型不支持工具调用，已回退为纯文本模式。');
      return { ...(await postChat(body)), toolsSupported: false };
    }
    throw error;
  }
}

function printReasoning(reasoning) {
  if (!SHOW_REASONING || !reasoning) return;
  console.log(`\n[思考]\n${truncate(reasoning, 6000)}`);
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
    .slice(-MAX_HISTORY_COMMANDS)
    .map((item) => {
      const result = item.ok ? '成功' : `失败：${item.clarify || '未知原因'}`;
      const where = item.room ? `；到达 ${item.room}（${item.score ?? 0} 分）` : '';
      return `- ${item.command} → ${result}${where}`;
    })
    .join('\n');
}

function trimConversation(messages) {
  if (!MAX_HISTORY_MESSAGES) return [];
  let trimmed = messages.slice(-MAX_HISTORY_MESSAGES);
  let chars = trimmed.reduce((total, message) => total + String(message.content || '').length, 0);
  while (trimmed.length > 2 && MAX_HISTORY_CHARS > 0 && chars > MAX_HISTORY_CHARS) {
    const removed = trimmed.shift();
    chars -= String(removed.content || '').length;
  }
  return trimmed;
}

function statePrompt(state, history, repeatCount, lastCommand, noEffect = 0) {
  const inventory = state.inventory.length
    ? state.inventory.map((item) => item.name || item).join('、')
    : '（空）';
  return [
    `地点：${state.room}｜分数：${state.score}｜步数：${state.turns}`,
    `物品栏：${inventory}`,
    `当前画面：\n${tailTruncate(state.gameText || state.text, MAX_STATE_CHARS)}`,
    `\n最近命令：\n${recentContext(history)}`,
    repeatCount >= 2 ? `\n注意：你已连续重复「${lastCommand}」${repeatCount} 次，必须换一个命令。` : '',
    noEffect >= 2 ? `\n注意：最近 ${noEffect} 条命令没有产生新的游戏文本，必须换动作或换方向。` : '',
    '\n需要路线或背包信息时先调用工具；否则请只输出下一条中文命令。',
  ].join('\n');
}

async function nextCommand(state, history, repeatCount, lastCommand, conversation = [], noEffect = 0) {
  const messages = [
    { role: 'system', content: SYSTEM_PROMPT },
    ...conversation,
    { role: 'user', content: statePrompt(state, history, repeatCount, lastCommand, noEffect) },
  ];
  let toolsAvailable = ENABLE_TOOLS;
  let response = null;

  for (let round = 0; round <= TOOL_ROUNDS; round += 1) {
    response = await chat(messages, { tools: toolsAvailable ? TOOLS : [] });
    if (!response.toolsSupported) toolsAvailable = false;
    printReasoning(response.reasoning);

    if (!response.toolCalls.length) {
      const textTool = parseTextTool(response.content);
      if (textTool) {
        const output = await runTool({ name: textTool });
        console.log(`  [工具] ${textTool}：`);
        console.log(output.split('\n').map((line) => `    ${line}`).join('\n'));
        messages.push({ role: 'assistant', content: response.content });
        messages.push({
          role: 'user',
          content: `工具结果：\n${output}\n\n请根据结果只输出下一条中文游戏命令。`,
        });
        if (round === TOOL_ROUNDS) {
          response = await chat(messages, { tools: [] });
          printReasoning(response.reasoning);
          if (parseTextTool(response.content)) response = { ...response, content: '' };
          break;
        }
        continue;
      }
      break;
    }

    const assistant = {
      role: 'assistant',
      content: response.content || null,
      tool_calls: response.toolCalls.map((call) => ({
        id: call.id,
        type: 'function',
        function: { name: call.name, arguments: call.arguments },
      })),
    };
    messages.push(assistant);
    for (const call of response.toolCalls) {
      const output = await runTool(call);
      console.log(`  [工具] ${call.name || '未知'}：`);
      console.log(output.split('\n').map((line) => `    ${line}`).join('\n'));
      messages.push({ role: 'tool', tool_call_id: call.id, content: output });
    }

    if (round === TOOL_ROUNDS) {
      messages.push({
        role: 'user',
        content: '工具调用次数已达上限。请根据已有信息，只输出下一条中文游戏命令。',
      });
      response = await chat(messages, { tools: [] });
      printReasoning(response.reasoning);
    }
  }

  return response ? extractCommand(response.content) : '';
}

const FATAL_MODEL_STATUSES = new Set([400, 401, 403, 404, 405, 422]);

function isFatalModelError(error) {
  return Boolean(error?.fatal) || FATAL_MODEL_STATUSES.has(Number(error?.status));
}

async function main() {
  console.log(`游戏 API：${GAME_API}`);
  console.log(`模型：${LLM_MODEL} @ ${LLM_BASE}`);
  console.log(
    `思考：${REASONING_EFFORT === 'off' ? '关闭' : REASONING_EFFORT}${SHOW_REASONING ? '（显示思考链）' : ''}`
  );
  console.log(`工具：${ENABLE_TOOLS ? '地图 / 物品栏' : '关闭'}`);
  console.log(SPECTATE ? '旁观模式：命令会显示在游戏窗口里。' : '接口模式：只通过 HTTP 发送命令。');
  if (RESET) {
    const reset = await requestJson(`${GAME_API}/restart`, {
      method: 'POST',
      headers: gameHeaders(),
    });
    console.log(`重新开始：${reset.ok ? '成功' : reset.error || '失败'}`);
  }

  const history = [];
  let conversation = [];
  let lastCommand = '';
  let repeatCount = 0;
  let modelFailures = 0;
  let actions = 0;
  let attempts = 0;
  let noEffect = 0;

  while (actions < MAX_STEPS) {
    const state = await gameState();
    const beforeGameText = state.gameText || state.text || '';
    console.log(
      `\n[动作 ${actions + 1} · 尝试 ${attempts + 1}] ${state.room} · ${state.score} 分 · ${state.turns} 步`
    );
    if (state.score >= GOAL_SCORE) {
      console.log(`达到目标分数 ${GOAL_SCORE}，停止。`);
      return;
    }
    if (/Master Adventurer|游戏结束|你已通关/i.test(state.text)) {
      console.log('检测到通关/结束提示，停止。');
      return;
    }

    let command;
    try {
      command = await nextCommand(
        state,
        history,
        repeatCount,
        lastCommand,
        conversation,
        noEffect
      );
    } catch (error) {
      attempts += 1;
      modelFailures += 1;
      const detail = error instanceof Error ? error.message : String(error);
      console.error(`模型调用失败（${describeError(error)}）：${detail}`);
      if (isFatalModelError(error)) {
        console.error('这是配置或请求错误，停止自动试玩。请检查 API 地址、Key、模型名和上下文长度。');
        process.exitCode = 1;
        return;
      }
      if (modelFailures >= MAX_MODEL_FAILURES) {
        console.error(`连续 ${modelFailures} 次模型调用失败，停止自动试玩。`);
        process.exitCode = 1;
        return;
      }
      const delay = Math.min(30000, LLM_RETRY_BASE_MS * 2 ** (modelFailures - 1));
      console.error(`${Math.round(delay / 1000)} 秒后重试（${modelFailures}/${MAX_MODEL_FAILURES}）…`);
      await sleep(delay);
      continue;
    }
    if (!command) {
      attempts += 1;
      modelFailures += 1;
      console.error(
        `模型没有返回可执行命令（连续 ${modelFailures}/${MAX_MODEL_FAILURES} 次）；本轮没有动作，游戏步数不变。`
      );
      if (modelFailures >= MAX_MODEL_FAILURES) {
        console.error('连续多次没有拿到命令，停止自动试玩。');
        process.exitCode = 1;
        return;
      }
      await sleep(LLM_RETRY_BASE_MS);
      continue;
    }
    attempts += 1;
    modelFailures = 0;

    if (command === lastCommand) repeatCount += 1;
    else {
      lastCommand = command;
      repeatCount = 0;
    }

    const result = await gameCommand(command);
    actions += 1;
    const next = result.state;
    const afterGameText = next?.gameText || next?.text || '';
    if (afterGameText === beforeGameText) noEffect += 1;
    else noEffect = 0;

    console.log(`[动作 ${actions}] > ${command}${result.command ? `  (${result.command})` : ''}`);
    if (!result.ok) console.log(`  被拒绝：${result.clarify || '未知原因'}`);
    if (next) console.log(`  → ${next.room} · ${next.score} 分 · ${next.turns} 步`);
    if (noEffect > 0) {
      console.log(`  注意：这条命令没有产生新的游戏文本（连续 ${noEffect} 次）。`);
    }
    history.push({
      command,
      ok: Boolean(result.ok),
      clarify: result.clarify,
      room: next?.room,
      score: next?.score,
    });
    conversation.push({ role: 'assistant', content: command });
    conversation.push({
      role: 'user',
      content: `上一条命令「${command}」${result.ok ? '成功' : `失败：${result.clarify || '未知原因'}`}；现在在 ${next?.room || state.room}，${next?.score ?? state.score} 分。`,
    });
    conversation = trimConversation(conversation);
    if (noEffect >= 6) {
      console.error('连续 6 条命令没有产生新的游戏文本，停止自动试玩，避免空转。');
      process.exitCode = 1;
      return;
    }
    if (STEP_DELAY_MS > 0) await sleep(STEP_DELAY_MS);
  }

  console.log(`达到最大动作数 ${MAX_STEPS}，停止。`);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
