import { spawn } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import readline from 'node:readline/promises';
import { fileURLToPath } from 'node:url';

const APP_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CONFIG_PATH = process.env.AI_CONFIG || path.join(APP_DIR, 'ai-config.json');
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const envFlag = (value) => (value === undefined ? undefined : /^(1|true|yes|on)$/i.test(value));

const DEFAULTS = {
  gameExe: '',
  llmBaseUrl: 'https://api.openai.com/v1',
  llmModel: 'gpt-4o-mini',
  llmApiKey: '',
  spectate: true,
  stepDelayMs: 2000,
  maxSteps: 200,
  goalScore: 350,
  enableTools: true,
  showReasoning: true,
  reasoningEffort: 'off',
  thinkingBudget: 0,
  maxTokens: 0,
  llmTimeoutMs: 120000,
  llmRetries: 2,
  maxModelFailures: 5,
  maxStateChars: 3000,
  maxToolChars: 2500,
  llmPreflight: true,
  cdpPort: 9222,
  apiPort: 8787,
};

function findPortableGames() {
  const roots = [APP_DIR, path.dirname(APP_DIR), process.cwd()];
  const found = [];
  for (const root of roots) {
    try {
      for (const name of readdirSync(root)) {
        if (!/^Zork-I-CN-.*Windows-x64-Portable$/i.test(name)) continue;
        const exe = path.join(root, name, 'Zork I 中文版.exe');
        if (existsSync(exe)) found.push(exe);
      }
    } catch {
      // Ignore unreadable folders and keep looking.
    }
  }
  return found;
}

function detectGame() {
  const candidates = [
    ...findPortableGames(),
    path.join(APP_DIR, 'Zork I 中文版.exe'),
    path.join(APP_DIR, 'release', 'win-unpacked', 'Zork I 中文版.exe'),
    path.join(APP_DIR, 'release', 'Zork-I-CN-v3.0.1.0.exe'),
    path.join(APP_DIR, 'release', 'Zork-I-CN-v3.0.1.0.AppImage'),
    process.env.LOCALAPPDATA &&
      path.join(process.env.LOCALAPPDATA, 'Programs', 'zork1-cn-desktop', 'Zork I 中文版.exe'),
  ].filter(Boolean);
  return candidates.find((candidate) => existsSync(candidate)) || '';
}

function loadConfig() {
  if (!existsSync(CONFIG_PATH)) return null;
  const loaded = JSON.parse(readFileSync(CONFIG_PATH, 'utf8'));
  return {
    ...DEFAULTS,
    ...loaded,
    enableTools: !/^(0|false|no|off)$/i.test(String(loaded.enableTools ?? DEFAULTS.enableTools)),
    showReasoning: !/^(0|false|no|off)$/i.test(
      String(loaded.showReasoning ?? DEFAULTS.showReasoning)
    ),
    reasoningEffort: ['low', 'medium', 'high'].includes(
      String(loaded.reasoningEffort || '').toLowerCase()
    )
      ? String(loaded.reasoningEffort).toLowerCase()
      : 'off',
    thinkingBudget: Math.max(0, Number(loaded.thinkingBudget || 0)),
    maxTokens: Math.max(0, Number(loaded.maxTokens || 0)),
    llmTimeoutMs: Math.max(5000, Number(loaded.llmTimeoutMs || DEFAULTS.llmTimeoutMs)),
    llmRetries: Math.max(0, Number(loaded.llmRetries ?? DEFAULTS.llmRetries)),
    maxModelFailures: Math.max(
      1,
      Number(loaded.maxModelFailures || DEFAULTS.maxModelFailures)
    ),
    maxStateChars: Math.max(1000, Number(loaded.maxStateChars || DEFAULTS.maxStateChars)),
    maxToolChars: Math.max(500, Number(loaded.maxToolChars || DEFAULTS.maxToolChars)),
    llmPreflight: !/^(0|false|no|off)$/i.test(
      String(loaded.llmPreflight ?? DEFAULTS.llmPreflight)
    ),
  };
}

function saveConfig(config) {
  writeFileSync(CONFIG_PATH, `${JSON.stringify(config, null, 2)}\n`);
}

async function ask(rl, label, fallback = '') {
  const suffix = fallback ? ` [${fallback}]` : '';
  const answer = (await rl.question(`${label}${suffix}: `)).trim();
  return answer || fallback;
}

async function ensureConfig() {
  const firstRun = !existsSync(CONFIG_PATH);
  let config = loadConfig();
  const envConfig = {
    gameExe: process.env.GAME_EXE,
    llmBaseUrl: process.env.LLM_BASE_URL,
    llmModel: process.env.LLM_MODEL,
    llmApiKey: process.env.LLM_API_KEY,
    spectate: process.env.SPECTATE === undefined ? undefined : process.env.SPECTATE === '1',
    stepDelayMs: process.env.STEP_DELAY_MS ? Number(process.env.STEP_DELAY_MS) : undefined,
    maxSteps: process.env.MAX_STEPS ? Number(process.env.MAX_STEPS) : undefined,
    goalScore: process.env.GOAL_SCORE ? Number(process.env.GOAL_SCORE) : undefined,
    enableTools: envFlag(process.env.ENABLE_TOOLS),
    showReasoning: envFlag(process.env.SHOW_REASONING),
    reasoningEffort: process.env.REASONING_EFFORT,
    thinkingBudget: process.env.THINKING_BUDGET
      ? Number(process.env.THINKING_BUDGET)
      : undefined,
    maxTokens: process.env.MAX_TOKENS ? Number(process.env.MAX_TOKENS) : undefined,
    llmTimeoutMs: process.env.LLM_TIMEOUT_MS ? Number(process.env.LLM_TIMEOUT_MS) : undefined,
    llmRetries: process.env.LLM_RETRIES ? Number(process.env.LLM_RETRIES) : undefined,
    maxModelFailures: process.env.MAX_MODEL_FAILURES
      ? Number(process.env.MAX_MODEL_FAILURES)
      : undefined,
    maxStateChars: process.env.MAX_STATE_CHARS ? Number(process.env.MAX_STATE_CHARS) : undefined,
    maxToolChars: process.env.MAX_TOOL_CHARS ? Number(process.env.MAX_TOOL_CHARS) : undefined,
    llmPreflight: envFlag(process.env.LLM_PREFLIGHT),
    cdpPort: process.env.CDP_PORT ? Number(process.env.CDP_PORT) : undefined,
    apiPort: process.env.API_PORT ? Number(process.env.API_PORT) : undefined,
  };
  config = { ...DEFAULTS, ...config, ...Object.fromEntries(Object.entries(envConfig).filter(([, value]) => value !== undefined)) };

  if (!process.stdin.isTTY && !existsSync(CONFIG_PATH)) {
    throw new Error(`找不到 ${CONFIG_PATH}，且当前不是交互终端。`);
  }

  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  try {
    if (!config.gameExe) {
      config.gameExe = await ask(rl, '游戏 exe 路径', detectGame());
    }
    if (!config.llmBaseUrl) config.llmBaseUrl = await ask(rl, 'API 地址', DEFAULTS.llmBaseUrl);
    if (!config.llmModel) config.llmModel = await ask(rl, '模型名', DEFAULTS.llmModel);
    if (!config.llmApiKey && !/^https?:\/\/(127\.0\.0\.1|localhost)/.test(config.llmBaseUrl)) {
      config.llmApiKey = await ask(rl, 'API Key（不会显示在日志里）');
    }
    if (!config.llmApiKey && /^https?:\/\/(127\.0\.0\.1|localhost)/.test(config.llmBaseUrl)) {
      console.log('本地 API 未设置 Key，继续。');
    }
    if (firstRun) {
      const effort = await ask(rl, '思考强度 off/low/medium/high', config.reasoningEffort || 'off');
      config.reasoningEffort = ['low', 'medium', 'high'].includes(effort.toLowerCase())
        ? effort.toLowerCase()
        : 'off';
      const reasoning = await ask(rl, '显示思考链 y/n', config.showReasoning ? 'y' : 'n');
      config.showReasoning = /^y/i.test(reasoning);
    }
    if (!config.gameExe) throw new Error('没有找到游戏 exe，请把游戏路径填到 ai-config.json。');
    saveConfig(config);
    return config;
  } finally {
    rl.close();
  }
}

function completionUrl(baseUrl) {
  const base = baseUrl.trim().replace(/\/$/, '');
  return base.endsWith('/chat/completions') ? base : `${base}/chat/completions`;
}

async function preflightLlm(config) {
  if (!config.llmPreflight) return;
  const url = completionUrl(config.llmBaseUrl);
  const timeoutMs = Math.min(60000, config.llmTimeoutMs);
  console.log(`检查模型接口：${config.llmModel} @ ${config.llmBaseUrl}`);
  let response;
  try {
    response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(config.llmApiKey ? { Authorization: `Bearer ${config.llmApiKey}` } : {}),
      },
      body: JSON.stringify({
        model: config.llmModel,
        messages: [{ role: 'user', content: '只回复 OK' }],
        max_tokens: 16,
        temperature: 0,
        stream: false,
      }),
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    throw new Error(`模型接口预检失败：${reason}。可设置 LLM_PREFLIGHT=0 跳过预检。`);
  }
  const text = await response.text();
  if (!response.ok) {
    throw new Error(
      `模型接口预检失败：HTTP ${response.status} ${text.slice(0, 200)}。请检查 API 地址、Key 和模型名；可设置 LLM_PREFLIGHT=0 跳过预检。`
    );
  }
  let payload;
  try {
    payload = JSON.parse(text);
  } catch {
    throw new Error(`模型接口预检失败：返回的不是 JSON：${text.slice(0, 200)}`);
  }
  if (payload?.error) {
    throw new Error(
      `模型接口预检失败：${payload.error.message || JSON.stringify(payload.error).slice(0, 200)}`
    );
  }
  if (!Array.isArray(payload?.choices) || !payload.choices.length) {
    throw new Error('模型接口预检失败：响应里没有 choices。');
  }
  console.log('模型接口连通。');
}

async function waitFor(url, label, timeoutMs = 30000) {
  const deadline = Date.now() + timeoutMs;
  let lastError;
  while (Date.now() < deadline) {
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(1500) });
      if (response.ok) return;
      lastError = new Error(`HTTP ${response.status}`);
    } catch (error) {
      lastError = error;
    }
    await sleep(500);
  }
  throw new Error(`${label} 没有在 ${timeoutMs / 1000} 秒内就绪：${lastError?.message || '超时'}`);
}

function startGame(config) {
  const args = [`--remote-debugging-port=${config.cdpPort}`];
  const env = { ...process.env };
  if (config.gameExe.endsWith('.AppImage')) env.APPIMAGE_EXTRACT_AND_RUN = '1';
  console.log(`启动游戏：${config.gameExe}`);
  const child = spawn(config.gameExe, args, {
    cwd: path.dirname(config.gameExe),
    env,
    detached: true,
    stdio: 'ignore',
  });
  child.on('error', (error) => console.error(`游戏启动失败：${error.message}`));
  child.unref();
  return child;
}

function startBridge(config) {
  console.log(`启动游戏 API：http://127.0.0.1:${config.apiPort}`);
  const child = spawn(process.execPath, [path.join(APP_DIR, 'scripts', 'api-play.mjs')], {
    cwd: APP_DIR,
    env: {
      ...process.env,
      CDP_URL: `http://127.0.0.1:${config.cdpPort}`,
      API_HOST: '127.0.0.1',
      API_PORT: String(config.apiPort),
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  child.stdout.on('data', (data) => process.stdout.write(`[api] ${data}`));
  child.stderr.on('data', (data) => process.stderr.write(`[api] ${data}`));
  return child;
}

function startPlayer(config) {
  const env = {
    ...process.env,
    GAME_API_URL: `http://127.0.0.1:${config.apiPort}`,
    LLM_BASE_URL: config.llmBaseUrl,
    LLM_MODEL: config.llmModel,
    LLM_API_KEY: config.llmApiKey,
    SPECTATE: config.spectate ? '1' : '0',
    STEP_DELAY_MS: String(config.stepDelayMs),
    MAX_STEPS: String(config.maxSteps),
    GOAL_SCORE: String(config.goalScore),
    ENABLE_TOOLS: config.enableTools ? '1' : '0',
    SHOW_REASONING: config.showReasoning ? '1' : '0',
    REASONING_EFFORT: config.reasoningEffort,
    THINKING_BUDGET: String(config.thinkingBudget ?? 0),
    MAX_TOKENS: String(config.maxTokens ?? 0),
    LLM_TIMEOUT_MS: String(config.llmTimeoutMs),
    LLM_RETRIES: String(config.llmRetries),
    MAX_MODEL_FAILURES: String(config.maxModelFailures),
    MAX_STATE_CHARS: String(config.maxStateChars),
    MAX_TOOL_CHARS: String(config.maxToolChars),
  };
  console.log(`开始自动试玩：${config.llmModel} @ ${config.llmBaseUrl}`);
  return spawn(process.execPath, [path.join(APP_DIR, 'scripts', 'llm-play.mjs')], {
    cwd: APP_DIR,
    env,
    stdio: 'inherit',
  });
}

async function main() {
  const config = await ensureConfig();
  await preflightLlm(config);
  const cdpUrl = `http://127.0.0.1:${config.cdpPort}/json/version`;
  const apiUrl = `http://127.0.0.1:${config.apiPort}/health`;
  let game;
  let bridge;
  let player;

  try {
    if (!(await fetch(cdpUrl, { signal: AbortSignal.timeout(1000) }).then((r) => r.ok).catch(() => false))) {
      game = startGame(config);
      await waitFor(cdpUrl, '游戏调试端口', 60000);
    } else {
      console.log('游戏已经在运行，直接使用。');
    }

    if (!(await fetch(apiUrl, { signal: AbortSignal.timeout(1000) }).then((r) => r.ok).catch(() => false))) {
      bridge = startBridge(config);
      await waitFor(apiUrl, '游戏 API');
    } else {
      console.log('游戏 API 已经在运行，直接使用。');
    }

    player = startPlayer(config);
    const code = await new Promise((resolve) => player.on('exit', (value) => resolve(value ?? 0)));
    process.exitCode = code;
  } finally {
    if (bridge && !bridge.killed) bridge.kill();
    if (player && !player.killed) player.kill();
    if (game) console.log('游戏窗口保持打开；关闭窗口即可退出游戏。');
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
