import { spawn } from 'node:child_process';
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import process from 'node:process';
import { APP_DIR, CONFIG_PATH, DEFAULTS, defaultPrompt, detectGame, loadConfig, saveConfig } from './ai-config.mjs';

const HOST = process.env.AI_UI_HOST || '127.0.0.1';
const BASE_PORT = Math.max(1, Number(process.env.AI_UI_PORT || 8790));
const TOKEN = process.env.AI_UI_TOKEN || randomBytes(32).toString('hex');
let actualPort = BASE_PORT;
const MAX_LOG_LINES = 500;
let HTML;
let UI_SCRIPT;
try {
  HTML = readFileSync(new URL('./ai-ui.html', import.meta.url), 'utf8');
  UI_SCRIPT = readFileSync(new URL('./ai-ui.js', import.meta.url), 'utf8');
} catch (error) {
  console.error(`缺少 ai-ui.html 或 ai-ui.js：${error instanceof Error ? error.message : error}`);
  process.exit(1);
}

let child = null;
let logs = [];
let sessionApiKey = process.env.AI_LLM_API_KEY || process.env.LLM_API_KEY || '';
const clients = new Set();

function pushLog(text) {
  if (!text) return;
  for (const line of String(text).split(/\r?\n/)) {
    if (!line) continue;
    logs.push(line);
    broadcast({ type: 'log', text: line });
  }
  if (logs.length > MAX_LOG_LINES) logs = logs.slice(-MAX_LOG_LINES);
}

function broadcast(message) {
  const data = `data: ${JSON.stringify(message)}\n\n`;
  for (const client of clients) {
    try {
      client.write(data);
    } catch {
      clients.delete(client);
    }
  }
}

function broadcastStatus() {
  broadcast({ type: 'status', running: Boolean(child) });
}

function bool(value, fallback) {
  if (value === undefined) return fallback;
  return !/^(0|false|no|off)$/i.test(String(value));
}

function number(value, fallback, min = 0) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? Math.max(min, parsed) : fallback;
}

function normalize(input) {
  const current = loadConfig() ?? { ...DEFAULTS };
  const next = { ...current, ...input };
  next.gameExe = String(next.gameExe || '')
    .trim()
    .replace(/^"(.*)"$/, '$1');
  next.llmBaseUrl = String(next.llmBaseUrl || DEFAULTS.llmBaseUrl).trim();
  next.llmModel = String(next.llmModel || DEFAULTS.llmModel).trim();
  next.llmApiKey =
    String(input.llmApiKey || '').trim() || sessionApiKey || String(current.llmApiKey || '');
  if (next.llmApiKey) sessionApiKey = next.llmApiKey;
  next.systemPrompt = String(next.systemPrompt ?? current.systemPrompt ?? '').trim();
  next.spectate = bool(next.spectate, DEFAULTS.spectate);
  next.enableTools = bool(next.enableTools, DEFAULTS.enableTools);
  next.showReasoning = bool(next.showReasoning, DEFAULTS.showReasoning);
  next.llmPreflight = bool(next.llmPreflight, DEFAULTS.llmPreflight);
  next.reasoningEffort = ['low', 'medium', 'high'].includes(String(next.reasoningEffort).toLowerCase())
    ? String(next.reasoningEffort).toLowerCase()
    : 'off';
  next.thinkingBudget = number(next.thinkingBudget, DEFAULTS.thinkingBudget, 0);
  next.maxTokens = number(next.maxTokens, DEFAULTS.maxTokens, 0);
  next.stepDelayMs = number(next.stepDelayMs, DEFAULTS.stepDelayMs, 0);
  next.maxSteps = number(next.maxSteps, DEFAULTS.maxSteps, 1);
  next.goalScore = number(next.goalScore, DEFAULTS.goalScore, 1);
  next.llmTimeoutMs = number(next.llmTimeoutMs, DEFAULTS.llmTimeoutMs, 5000);
  next.llmRetries = number(next.llmRetries, DEFAULTS.llmRetries, 0);
  next.maxModelFailures = number(next.maxModelFailures, DEFAULTS.maxModelFailures, 1);
  next.maxStateChars = number(next.maxStateChars, DEFAULTS.maxStateChars, 1000);
  next.maxToolChars = number(next.maxToolChars, DEFAULTS.maxToolChars, 500);
  next.maxHistoryMessages = number(next.maxHistoryMessages, DEFAULTS.maxHistoryMessages, 0);
  next.maxHistoryChars = number(next.maxHistoryChars, DEFAULTS.maxHistoryChars, 0);
  next.maxHistoryCommands = number(next.maxHistoryCommands, DEFAULTS.maxHistoryCommands, 1);
  next.cdpPort = number(next.cdpPort, DEFAULTS.cdpPort, 1);
  next.apiPort = number(next.apiPort, DEFAULTS.apiPort, 1);
  return next;
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', (chunk) => {
      body += chunk;
      if (body.length > 1024 * 1024) {
        reject(new Error('请求体过大。'));
        req.destroy();
      }
    });
    req.on('end', () => resolve(body));
    req.on('error', reject);
  });
}

function json(res, status, payload) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  });
  res.end(JSON.stringify(payload));
}

function publicConfig(config) {
  const { llmApiKey, ...rest } = config;
  return { ...rest, llmApiKey: '', hasApiKey: Boolean(llmApiKey) };
}

function authorized(req, url) {
  const header = String(req.headers.authorization || '');
  const supplied =
    header.replace(/^Bearer\s+/i, '') ||
    String(req.headers['x-ai-token'] || '') ||
    url.searchParams.get('token') ||
    '';
  if (!supplied) return false;
  const suppliedBuffer = Buffer.from(supplied);
  const tokenBuffer = Buffer.from(TOKEN);
  if (suppliedBuffer.length !== tokenBuffer.length) return false;
  return timingSafeEqual(suppliedBuffer, tokenBuffer);
}

function uiUrl() {
  return `http://${HOST}:${actualPort}/#token=${encodeURIComponent(TOKEN)}`;
}

function startAi(input) {
  if (child) throw new Error('AI 已经在运行，请先停止。');
  const config = normalize(input);
  if (!config.gameExe) config.gameExe = detectGame();
  if (!config.gameExe) throw new Error('没有找到游戏 exe。请填写完整路径，或把游戏便携版放在工具包旁边。');
  if (!existsSync(config.gameExe)) throw new Error(`游戏 exe 不存在：${config.gameExe}`);
  if (!/^https?:\/\/(127\.0\.0\.1|localhost)/.test(config.llmBaseUrl) && !config.llmApiKey) {
    throw new Error('远程 API 需要填写 API Key。');
  }
  saveConfig(config);
  logs = [];
  pushLog('--- 启动 AI 自动试玩 ---');
  const childEnv = { ...process.env, AI_CONFIG: CONFIG_PATH };
  if (config.llmApiKey) {
    childEnv.AI_LLM_API_KEY = config.llmApiKey;
    childEnv.LLM_API_KEY = config.llmApiKey;
  } else {
    delete childEnv.AI_LLM_API_KEY;
    delete childEnv.LLM_API_KEY;
  }
  // 用户在控制台里明确填写的游戏路径优先于启动器自动探测到的 GAME_EXE。
  if (config.gameExe) delete childEnv.GAME_EXE;
  child = spawn(process.execPath, [path.join(APP_DIR, 'scripts', 'start-ai.mjs')], {
    cwd: APP_DIR,
    env: childEnv,
    detached: process.platform !== 'win32',
    stdio: ['ignore', 'pipe', 'pipe'],
    windowsHide: true,
  });
  child.stdout?.on('data', (chunk) => pushLog(chunk.toString('utf8')));
  child.stderr?.on('data', (chunk) => pushLog(chunk.toString('utf8')));
  child.on('error', (error) => pushLog(`启动失败：${error.message}`));
  child.on('exit', (code) => {
    pushLog(`--- AI 已退出（代码 ${code ?? 0}）---`);
    child = null;
    broadcastStatus();
  });
  broadcastStatus();
  return config;
}

async function stopAi() {
  const current = child;
  if (!current) return false;
  pushLog('--- 正在停止 AI ---');
  const exited = new Promise((resolve) => {
    if (current.exitCode !== null) resolve();
    else current.once('exit', resolve);
  });
  if (process.platform === 'win32') {
    spawn('taskkill', ['/pid', String(current.pid), '/T', '/F'], {
      stdio: 'ignore',
      windowsHide: true,
    });
  } else {
    try {
      process.kill(-current.pid, 'SIGTERM');
    } catch {
      current.kill('SIGTERM');
    }
    setTimeout(() => {
      if (current.exitCode === null) {
        try {
          process.kill(-current.pid, 'SIGKILL');
        } catch {
          current.kill('SIGKILL');
        }
      }
    }, 3000).unref();
  }
  await Promise.race([exited, new Promise((resolve) => setTimeout(resolve, 5000).unref())]);
  broadcast({ type: 'status', running: Boolean(child) });
  return true;
}

function findAppBrowser() {
  if (process.platform !== 'win32') return '';
  const roots = [
    process.env['ProgramFiles(x86)'],
    process.env.ProgramFiles,
    process.env.LOCALAPPDATA,
  ].filter(Boolean);
  const candidates = [];
  for (const root of roots) {
    candidates.push(path.join(root, 'Microsoft', 'Edge', 'Application', 'msedge.exe'));
    candidates.push(path.join(root, 'Google', 'Chrome', 'Application', 'chrome.exe'));
  }
  return candidates.find((candidate) => existsSync(candidate)) || '';
}

function openBrowser(url) {
  if (process.env.AI_UI_OPEN === '0') return false;
  const appBrowser = findAppBrowser();
  if (appBrowser) {
    try {
      const opener = spawn(appBrowser, [`--app=${url}`, '--window-size=1180,860'], {
        stdio: 'ignore',
        windowsHide: true,
        detached: true,
      });
      opener.on('error', () => {});
      opener.unref();
      return true;
    } catch {
      // Fall back to the default browser below.
    }
  }
  const command = process.platform === 'win32' ? 'cmd' : process.platform === 'darwin' ? 'open' : 'xdg-open';
  const args = process.platform === 'win32' ? ['/c', 'start', '', url] : [url];
  try {
    const opener = spawn(command, args, { stdio: 'ignore', windowsHide: true });
    opener.on('error', () => {});
    return true;
  } catch {
    return false;
  }
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url || '/', `http://${HOST}:${actualPort}`);
    if (req.method === 'GET' && url.pathname === '/') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(HTML);
      return;
    }
    if (req.method === 'GET' && url.pathname === '/ai-ui.js') {
      res.writeHead(200, {
        'Content-Type': 'text/javascript; charset=utf-8',
        'Cache-Control': 'no-store',
      });
      res.end(UI_SCRIPT);
      return;
    }
    if (req.method === 'GET' && url.pathname === '/health') {
      json(res, 200, { ok: true, running: Boolean(child) });
      return;
    }
    if (url.pathname.startsWith('/api/') && !authorized(req, url)) {
      json(res, 401, { ok: false, error: '未授权：请从控制台启动，或带上本次启动的 token。' });
      return;
    }
    if (req.method === 'GET' && url.pathname === '/api/config') {
      const config = loadConfig() ?? { ...DEFAULTS };
      if (sessionApiKey) config.llmApiKey = sessionApiKey;
      json(res, 200, {
        ok: true,
        config: publicConfig(config),
        hasApiKey: Boolean(config.llmApiKey),
        configPath: CONFIG_PATH,
        detectedGame: detectGame(),
        running: Boolean(child),
        logs,
      });
      return;
    }
    if (req.method === 'GET' && url.pathname === '/api/events') {
      res.writeHead(200, {
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-store',
        Connection: 'keep-alive',
      });
      res.write(`data: ${JSON.stringify({ type: 'snapshot', running: Boolean(child), logs })}\n\n`);
      clients.add(res);
      const heartbeat = setInterval(() => res.write(': keep-alive\n\n'), 15000);
      req.on('close', () => {
        clearInterval(heartbeat);
        clients.delete(res);
      });
      return;
    }
    if (req.method === 'POST' && url.pathname === '/api/open-window') {
      const opened = openBrowser(uiUrl());
      json(res, 200, { ok: true, opened });
      return;
    }
    if (req.method === 'GET' && url.pathname === '/api/prompt') {
      json(res, 200, { ok: true, prompt: defaultPrompt() });
      return;
    }
    if (req.method === 'POST' && url.pathname === '/api/config') {
      const config = normalize(JSON.parse((await readBody(req)) || '{}'));
      saveConfig(config);
      json(res, 200, { ok: true, config: publicConfig(config), hasApiKey: Boolean(config.llmApiKey) });
      return;
    }
    if (req.method === 'POST' && url.pathname === '/api/start') {
      const config = startAi(JSON.parse((await readBody(req)) || '{}'));
      json(res, 200, {
        ok: true,
        config: publicConfig(config),
        hasApiKey: Boolean(config.llmApiKey),
        running: true,
      });
      return;
    }
    if (req.method === 'POST' && url.pathname === '/api/stop') {
      await stopAi();
      json(res, 200, { ok: true, running: Boolean(child) });
      return;
    }
    json(res, 404, { ok: false, error: '未知接口。' });
  } catch (error) {
    json(res, 500, { ok: false, error: error instanceof Error ? error.message : String(error) });
  }
});

function listen(port, attemptsLeft) {
  server.once('error', (error) => {
    if (error.code === 'EADDRINUSE' && attemptsLeft > 0) {
      console.error(`端口 ${port} 被占用，尝试 ${port + 1}…`);
      listen(port + 1, attemptsLeft - 1);
      return;
    }
    console.error(`AI 控制台启动失败：${error.message}`);
    process.exitCode = 1;
  });
  server.listen(port, HOST, () => {
    const address = server.address();
    const boundPort = address && typeof address === 'object' ? address.port : port;
    if (boundPort !== port) return;
    actualPort = port;
    const url = uiUrl();
    console.log(`Zork AI 控制台：${url}`);
    console.log(`配置文件：${CONFIG_PATH}`);
    if (process.env.AI_UI_OPEN !== '0') {
  console.log('如果浏览器没有自动打开，请手动访问上面的地址。按 Ctrl+C 停止。');
} else {
  console.log('按 Ctrl+C 停止。');
}
    openBrowser(url);
  });
}

listen(BASE_PORT, 10);
