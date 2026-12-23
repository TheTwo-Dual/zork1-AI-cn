import fs from 'node:fs';
import path from 'node:path';
import { spawn, type ChildProcess } from 'node:child_process';
import { app, BrowserWindow, Menu, ipcMain, dialog as electronDialog, session as electronSession, shell } from 'electron';
import { GameSession, type GameLine, type GameSnapshot } from './game-session';
import { ElectronDialog } from './dialog';
import { DEFAULT_CONFIG, RELEASE_VERSION, loadConfig, saveConfig, type AppConfig } from './config';
import {
  loadGlossary,
  loadVocabulary,
  testLlm,
  type CommandContext,
  type GlossaryEntry,
  type PendingCommand,
} from './llm';
import { NluService } from './nlu';
import { diagnoseChinese, observedObjects, observedScenery } from './nlu/zh-parser';
import type { NluStatus } from './nlu/types';
import { Translator, type TranslatedLine } from './translation';
import {
  createSaveSlot,
  deleteSaveSlot,
  ensureAutosaveSlot,
  listSaveSlots,
  saveSlotPath,
  updateSaveSlot,
  type SaveMeta,
} from './saves';
import { itemDescription } from './items';
import { LocalModelRuntime, type ModelRuntimeStatus } from './model-runtime';

const RELEASES_URL = 'https://github.com/TheTwo-Dual/zork1-AI-cn/releases/latest';

let mainWindow: BrowserWindow | null = null;
let aiConsoleWindow: BrowserWindow | null = null;
let aiConsoleServer: ChildProcess | null = null;
let aiConsoleUrl = '';
let aiConsoleStarting: Promise<string> | null = null;
let session: GameSession | null = null;
let translator: Translator | null = null;
let nlu: NluService | null = null;
let nluConfigKey = '';
let glossary: GlossaryEntry[] = [];
let vocabulary = new Set<string>();
let config: AppConfig = structuredClone(DEFAULT_CONFIG);
let lastSnapshot: GameSnapshot | null = null;
let recent: Array<{ zh: string; en: string; result?: string }> = [];
let lastInventory: string[] = [];
let observationLines: string[] = [];
let observationRoom = '';
let pendingCommand: PendingCommand | null = null;
let handlingSpecial = false;
let pendingSpecial: GameSnapshot['special'] = null;
let translationQueue: Promise<void> = Promise.resolve();
let autoSaveInProgress = false;
let autoSaveTarget: string | null = null;
let autoSaveTimer: ReturnType<typeof setTimeout> | null = null;
let allowWindowClose = false;
let quitAllowed = false;
let quitAutoSaveStarted = false;
const modelRuntime = new LocalModelRuntime();

interface PeekCapture {
  rawLines: GameLine[];
  lines: TranslatedLine[];
  resolve: (result: PeekResult) => void;
}

interface PeekResult {
  ok: boolean;
  rawLines: GameLine[];
  lines: TranslatedLine[];
  room: string;
  score: number;
  turns: number;
  error?: string;
}

let peekCapture: PeekCapture | null = null;
const PEEK_TIMEOUT_MS = 8000;

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function safeText(value: unknown, maxLength: number) {
  return typeof value === 'string' ? value.trim().slice(0, maxLength) : '';
}

function dataRoot() {
  return app.isPackaged ? process.resourcesPath : path.join(app.getAppPath(), '..');
}

function storyPath() {
  return app.isPackaged
    ? path.join(dataRoot(), 'zork1-v0.1.0.z3')
    : path.join(dataRoot(), 'dist', 'zork1-v0.1.0.z3');
}

function docsPath(name: string) {
  return app.isPackaged ? path.join(dataRoot(), name) : path.join(dataRoot(), 'docs', name);
}

function tmPath() {
  return app.isPackaged
    ? path.join(dataRoot(), 'tm.json')
    : path.join(dataRoot(), 'translation', 'tm.json');
}

function isHttpUrl(value: string) {
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function openExternalUrl(value: string) {
  if (isHttpUrl(value)) void shell.openExternal(value);
}

function installCsp() {
  electronSession.defaultSession.webRequest.onHeadersReceived((details, callback) => {
    callback({
      responseHeaders: {
        ...details.responseHeaders,
        'Content-Security-Policy': [
          "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'",
        ],
      },
    });
  });
}

function aiScriptsDir() {
  const packaged = path.join(process.resourcesPath, 'ai', 'scripts');
  if (fs.existsSync(path.join(packaged, 'ai-ui.mjs'))) return packaged;
  return path.join(app.getAppPath(), 'scripts');
}

function aiNodeModulesDir() {
  const packaged = path.join(process.resourcesPath, 'app.asar', 'node_modules');
  if (fs.existsSync(packaged)) return packaged;
  return path.join(app.getAppPath(), 'node_modules');
}

function startAiConsoleServer(): Promise<string> {
  if (aiConsoleUrl) return Promise.resolve(aiConsoleUrl);
  if (aiConsoleStarting) return aiConsoleStarting;
  const scriptsDir = aiScriptsDir();
  aiConsoleStarting = new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [path.join(scriptsDir, 'ai-ui.mjs')], {
      cwd: scriptsDir,
      env: {
        ...process.env,
        ELECTRON_RUN_AS_NODE: '1',
        AI_CONFIG: path.join(app.getPath('userData'), 'ai-config.json'),
        AI_UI_OPEN: '0',
        ...(app.isPackaged ? { GAME_EXE: process.execPath } : {}),
        NODE_PATH: [aiNodeModulesDir(), process.env.NODE_PATH].filter(Boolean).join(path.delimiter),
      },
      stdio: ['ignore', 'pipe', 'pipe'],
      windowsHide: true,
    });
    aiConsoleServer = child;
    let settled = false;
    const timer = setTimeout(() => fail(new Error('AI 控制台服务启动超时。')), 15000);
    const fail = (error: Error) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      aiConsoleStarting = null;
      if (aiConsoleServer === child) aiConsoleServer = null;
      reject(error);
    };
    child.stdout?.on('data', (chunk) => {
      const text = chunk.toString('utf8');
      console.log(`[ai-ui] ${text}`.trimEnd());
      const match = text.match(/Zork AI 控制台：(http:\/\/\S+)/);
      if (!match) return;
      settled = true;
      clearTimeout(timer);
      aiConsoleUrl = match[1];
      resolve(aiConsoleUrl);
    });
    child.stderr?.on('data', (chunk) => {
      console.error(`[ai-ui] ${chunk.toString('utf8')}`.trimEnd());
    });
    child.on('error', fail);
    child.on('exit', (code) => {
      if (aiConsoleServer === child) aiConsoleServer = null;
      aiConsoleUrl = '';
      aiConsoleStarting = null;
      if (!settled) fail(new Error(`AI 控制台服务退出（代码 ${code ?? 0}）。`));
    });
  });
  return aiConsoleStarting;
}

function stopAiConsoleServer() {
  const current = aiConsoleServer;
  if (!current) return;
  if (process.platform === 'win32') {
    spawn('taskkill', ['/pid', String(current.pid), '/T', '/F'], {
      stdio: 'ignore',
      windowsHide: true,
    });
  } else {
    current.kill('SIGTERM');
  }
  aiConsoleServer = null;
  aiConsoleUrl = '';
  aiConsoleStarting = null;
}

function standaloneAiConsoleCandidates() {
  const names = process.platform === 'win32'
    ? ['Zork AI 控制台.exe', 'Zork-AI-Console-v3.0.1.0-Windows-x64-Portable.exe']
    : ['zork-ai-console'];
  const roots = [
    path.dirname(process.execPath),
    path.dirname(path.dirname(process.execPath)),
    process.cwd(),
    process.env.APPIMAGE && path.dirname(process.env.APPIMAGE),
    process.env.LOCALAPPDATA && path.join(process.env.LOCALAPPDATA, 'Programs', 'zork-ai-console'),
  ].filter(Boolean) as string[];
  const candidates = roots.flatMap((root) => [
    ...names.map((name) => path.join(root, name)),
    ...['win-unpacked', 'linux-unpacked'].flatMap((dir) =>
      names.map((name) => path.join(root, dir, name))
    ),
  ]);
  for (const root of roots) {
    try {
      for (const name of fs.readdirSync(root)) {
        if (/^Zork-AI-Console-.*-Portable\.exe$/i.test(name)) candidates.push(path.join(root, name));
        if (process.platform !== 'win32' && /^Zork-AI-Console-.*\.AppImage$/i.test(name)) {
          candidates.push(path.join(root, name));
        }
      }
    } catch {
      // Ignore unreadable folders and keep looking.
    }
  }
  return candidates;
}

function openStandaloneAiConsole() {
  const exe = standaloneAiConsoleCandidates().find((candidate) => fs.existsSync(candidate));
  if (!exe) return false;
  try {
    const args = process.platform !== 'win32' && process.getuid?.() === 0 ? ['--no-sandbox'] : [];
    const env = exe.endsWith('.AppImage') ? { ...process.env, APPIMAGE_EXTRACT_AND_RUN: '1' } : process.env;
    const child = spawn(exe, args, { detached: true, stdio: 'ignore', windowsHide: false, env });
    child.on('error', () => {});
    child.unref();
    return true;
  } catch {
    return false;
  }
}

function openAiConsole() {
  if (openStandaloneAiConsole()) return;
  if (aiConsoleWindow) {
    if (aiConsoleWindow.isMinimized()) aiConsoleWindow.restore();
    aiConsoleWindow.focus();
    return;
  }
  const win = new BrowserWindow({
    width: 1180,
    height: 860,
    minWidth: 900,
    minHeight: 640,
    title: 'Zork AI 控制台',
    backgroundColor: '#0d1117',
    autoHideMenuBar: true,
    show: false,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });
  aiConsoleWindow = win;
  win.once('ready-to-show', () => win.show());
  win.on('closed', () => {
    if (aiConsoleWindow === win) aiConsoleWindow = null;
  });
  win.webContents.setWindowOpenHandler(({ url }) => {
    openExternalUrl(url);
    return { action: 'deny' };
  });
  startAiConsoleServer()
    .then((url) => {
      if (!win.isDestroyed()) void win.loadURL(url);
    })
    .catch((error) => {
      if (win.isDestroyed()) return;
      const message = error instanceof Error ? error.message : String(error);
      const html = `<!doctype html><meta charset="utf-8"><title>AI 控制台启动失败</title><body style="background:#0d1117;color:#e6edf3;font:15px/1.6 system-ui;padding:2rem"><h1>AI 控制台启动失败</h1><p>${message.replace(/[&<>]/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[char] || char)}</p><p>请查看主窗口控制台日志，或重新安装完整版本。</p></body>`;
      void win.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`);
    });
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1180,
    height: 820,
    minWidth: 900,
    minHeight: 640,
    title: 'ZORK I · 地下帝国 · 中文版',
    backgroundColor: '#101418',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, '../preload/preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    openExternalUrl(url);
    return { action: 'deny' };
  });

  mainWindow.webContents.on('will-navigate', (event, url) => {
    event.preventDefault();
    openExternalUrl(url);
  });

  if (process.env.ELECTRON_RENDERER_URL) {
    mainWindow.loadURL(process.env.ELECTRON_RENDERER_URL);
  } else {
    mainWindow.loadFile(path.join(__dirname, '../renderer/index.html'));
  }

  mainWindow.on('close', (event) => {
    if (allowWindowClose) return;
    if (autoSaveInProgress) {
      event.preventDefault();
      return;
    }
    if (!canAutoSaveOnQuit()) return;
    event.preventDefault();
    beginAutoSaveAndClose();
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

const HIDDEN_PREFIXES = [
  'ZORK I: The Great Underground Empire',
  'Infocom interactive fiction',
  'Copyright (c) 1981',
  'ZORK is a registered trademark',
  'Release 1 / Serial number',
];

async function sendSnapshot(snapshot: GameSnapshot) {
  lastSnapshot = snapshot;
  if (autoSaveInProgress && snapshot.special) {
    handleAutoSaveSpecial(snapshot.special);
    return;
  }
  if (!translator || !mainWindow) return;
  const visibleLines = snapshot.lines.filter(
    (line) => !HIDDEN_PREFIXES.some((prefix) => line.text.startsWith(prefix))
  );
  if (snapshot.reset || (snapshot.room && snapshot.room !== observationRoom)) {
    observationRoom = snapshot.room;
    observationLines = [];
    if (snapshot.reset) lastInventory = [];
  }
  observationLines.push(...visibleLines.map((line) => line.text));
  if (observationLines.length > 60) observationLines = observationLines.slice(-60);
  const lines: TranslatedLine[] = await translator.translateLines(
    visibleLines,
    config,
    glossary
  );
  const room =
    config.translation.mode === 'off'
      ? snapshot.room
      : translator.translateTerm(snapshot.room);

  const capture = peekCapture;
  if (capture) {
    capture.rawLines.push(...visibleLines);
    capture.lines.push(...lines);
    if (snapshot.special || snapshot.exited) {
      peekCapture = null;
      capture.resolve({
        ok: false,
        rawLines: capture.rawLines,
        lines: capture.lines,
        room,
        score: snapshot.score,
        turns: snapshot.turns,
        error: snapshot.special ? '游戏正在请求文件输入。' : '游戏已经结束。',
      });
    } else if (snapshot.input) {
      peekCapture = null;
      if (!mainWindow.isDestroyed()) {
        mainWindow.webContents.send('game:snapshot', {
          ...snapshot,
          reset: false,
          lines: [],
          special: null,
          room,
          roomOriginal: snapshot.room,
        });
      }
      capture.resolve({
        ok: true,
        rawLines: capture.rawLines,
        lines: capture.lines,
        room,
        score: snapshot.score,
        turns: snapshot.turns,
      });
      return;
    } else {
      return;
    }
  }

  if (!mainWindow.isDestroyed()) {
    mainWindow.webContents.send('game:snapshot', {
      ...snapshot,
      room,
      roomOriginal: snapshot.room,
      lines,
    });
  }
  if (snapshot.special) {
    handleSpecial(snapshot.special);
  }
}

function handleSpecial(special: GameSnapshot['special']) {
  if (!special || !session || handlingSpecial) return;
  handlingSpecial = true;
  pendingSpecial = special;
}

function canAutoSaveOnQuit() {
  return Boolean(
    config?.ui.autoSaveOnQuit &&
      session &&
      lastSnapshot?.input &&
      !handlingSpecial &&
      !pendingSpecial
  );
}

function finishAutoSaveQuit() {
  if (autoSaveTimer) {
    clearTimeout(autoSaveTimer);
    autoSaveTimer = null;
  }
  const file = autoSaveTarget;
  autoSaveTarget = null;
  autoSaveInProgress = false;
  if (file && fs.existsSync(file)) {
    updateSaveSlot('autosave', currentSaveMeta());
  } else if (file) {
    deleteSaveSlot('autosave');
  }
  allowWindowClose = true;
  quitAllowed = true;
  if (mainWindow && !mainWindow.isDestroyed()) mainWindow.close();
  app.quit();
}

function waitForAutoSaveFile(file: string, attempt = 0) {
  if (fs.existsSync(file)) {
    finishAutoSaveQuit();
    return;
  }
  if (attempt >= 30) {
    finishAutoSaveQuit();
    return;
  }
  setTimeout(() => waitForAutoSaveFile(file, attempt + 1), 100);
}

function handleAutoSaveSpecial(special: GameSnapshot['special']) {
  if (!session || special?.filemode !== 'write') {
    finishAutoSaveQuit();
    return;
  }
  const file = autoSaveTarget;
  if (!file) {
    finishAutoSaveQuit();
    return;
  }
  handlingSpecial = true;
  pendingSpecial = null;
  session.sendSpecialResponse({ filename: file, usage: special.filetype || 'save' });
  waitForAutoSaveFile(file);
}

function beginAutoSaveAndClose() {
  if (!session || !lastSnapshot?.input || handlingSpecial || pendingSpecial) {
    finishAutoSaveQuit();
    return;
  }
  const slot = ensureAutosaveSlot(currentSaveMeta());
  const file = saveSlotPath(slot.id);
  if (!file) {
    finishAutoSaveQuit();
    return;
  }
  autoSaveTarget = file;
  autoSaveInProgress = true;
  const sent = session.sendCommand('save');
  if (!sent.ok) {
    finishAutoSaveQuit();
    return;
  }
  autoSaveTimer = setTimeout(finishAutoSaveQuit, 6000);
}

function emptyPeek(error: string): PeekResult {
  return { ok: false, rawLines: [], lines: [], room: '', score: 0, turns: 0, error };
}

function runPeek(command: string): Promise<PeekResult> {
  if (!session) return Promise.resolve(emptyPeek('游戏还没有开始。'));
  if (peekCapture) return Promise.resolve(emptyPeek('正在读取游戏信息，请稍候。'));
  return new Promise((resolve) => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    const capture: PeekCapture = {
      rawLines: [],
      lines: [],
      resolve: (result) => {
        if (timer) {
          clearTimeout(timer);
          timer = null;
        }
        resolve(result);
      },
    };
    peekCapture = capture;
    timer = setTimeout(() => {
      if (peekCapture !== capture) return;
      peekCapture = null;
      capture.resolve(emptyPeek('读取游戏信息超时。'));
    }, PEEK_TIMEOUT_MS);
    const sent = session!.sendCommand(command);
    if (!sent.ok) {
      if (peekCapture === capture) peekCapture = null;
      capture.resolve(emptyPeek(sent.error || '无法读取游戏信息。'));
    }
  });
}

function currentSaveMeta(): SaveMeta {
  return {
    room: localizedRoom() || lastSnapshot?.room || '未知地点',
    score: lastSnapshot?.score ?? 0,
    turns: lastSnapshot?.turns ?? 0,
  };
}

function finalizeSaveSlot(
  file: string,
  slotId: string,
  isNew: boolean,
  meta: SaveMeta,
  attempt = 0
) {
  if (fs.existsSync(file)) {
    updateSaveSlot(slotId, meta);
    return;
  }
  if (attempt >= 30) {
    if (isNew) deleteSaveSlot(slotId);
    return;
  }
  setTimeout(() => finalizeSaveSlot(file, slotId, isNew, meta, attempt + 1), 100);
}

function parseInventory(rawLines: GameLine[]) {
  const items: Array<{
    id: string;
    name: string;
    original: string;
    description: string;
    note?: string;
  }> = [];
  const seen = new Set<string>();
  for (const line of rawLines) {
    const match = line.text.match(/^\s+(?:A|An|The)\s+(.+?)\s*$/i);
    if (!match) continue;
    const raw = match[1].trim();
    const noteMatch = raw.match(/^(.*?)\s*\(([^)]*)\)\s*$/);
    const original = (noteMatch?.[1] ?? raw)
      .replace(/\s+contains:\s*$/i, '')
      .replace(/[.!?。！？]+$/g, '')
      .trim();
    const id = original.toLowerCase();
    if (!id || seen.has(id)) continue;
    seen.add(id);
    const name = translator?.translateTerm(original) ?? original;
    const rawNote = noteMatch?.[2]?.trim();
    const note = rawNote ? translator?.translateTerm(rawNote) : undefined;
    items.push({
      id,
      name,
      original,
      description: itemDescription(original, name),
      ...(note && note !== rawNote ? { note } : {}),
    });
  }
  return items;
}

function startGame() {
  session?.destroy();
  lastSnapshot = null;
  recent = [];
  observationLines = [];
  lastInventory = [];
  observationRoom = '';
  pendingCommand = null;
  handlingSpecial = false;
  pendingSpecial = null;
  if (peekCapture) {
    peekCapture.resolve(emptyPeek('游戏已经重新开始。'));
    peekCapture = null;
  }
  translationQueue = Promise.resolve();

  const file = storyPath();
  if (!fs.existsSync(file)) {
    throw new Error(`找不到游戏文件：${file}`);
  }
  const story = fs.readFileSync(file);
  session = new GameSession(story, new ElectronDialog());
  session.on('snapshot', (snapshot: GameSnapshot) => {
    translationQueue = translationQueue
      .then(() => sendSnapshot(snapshot))
      .catch((error) => {
        mainWindow?.webContents.send('game:error', (error as Error).message);
      });
  });
  session.on('error', (message: string) => {
    mainWindow?.webContents.send('game:error', message);
  });
  session.start();

  return {
    ok: true,
    story: path.basename(file),
    tmSize: translator?.size ?? 0,
    glossarySize: glossary.length,
    vocabSize: vocabulary.size,
  };
}

function reloadTranslator() {
  glossary = loadGlossary(docsPath('glossary-starter.csv'));
  vocabulary = loadVocabulary(docsPath('vocabulary.csv'));
  translator = new Translator(tmPath(), glossary);
  const nextNluKey = JSON.stringify(config.nlu);
  if (!nlu || nextNluKey !== nluConfigKey) {
    nlu = new NluService(config.nlu, glossary, vocabulary);
    nluConfigKey = nextNluKey;
    warmupNlu();
  } else {
    broadcastNluStatus();
  }
}

function localizedRoom(): string {
  const room = lastSnapshot?.room ?? '';
  if (!room || !translator || config.translation.mode === 'off') return room;
  return translator.translateTerm(room);
}

function contextLabels(objects: string[] | undefined): string[] | undefined {
  if (!objects) return undefined;
  return objects.map((en) => {
    const entry = glossary.find((item) => item.en.toLowerCase() === en.toLowerCase());
    return entry?.zh ?? en;
  });
}

function currentCommandContext(): CommandContext {
  const snapshot = lastSnapshot;
  const observation = observationLines.join('\n');
  const visible = observedObjects(observation, glossary);
  const scenery = observedScenery(observation, glossary);
  return {
    room: localizedRoom(),
    score: snapshot?.score ?? 0,
    turns: snapshot?.turns ?? 0,
    recent,
    observation: observation.slice(-5000),
    visible,
    visibleLabels: contextLabels(visible),
    scenery,
    sceneryLabels: contextLabels(scenery),
    inventory: lastInventory,
    inventoryLabels: contextLabels(lastInventory),
    pending: pendingCommand,
  };
}

function diagnosticsFor(input: string, context: CommandContext) {
  const parsed = diagnoseChinese(input, glossary, context);
  return {
    utterance: input,
    tokens: parsed.tokens,
    rule: parsed.result,
    context: {
      room: context.room,
      score: context.score,
      turns: context.turns,
      recent: context.recent.slice(-8),
      visible: context.visible?.slice(0, 8),
      visibleLabels: context.visibleLabels?.slice(0, 8),
      scenery: context.scenery?.slice(0, 8),
      sceneryLabels: context.sceneryLabels?.slice(0, 8),
      inventory: context.inventory?.slice(0, 8),
      inventoryLabels: context.inventoryLabels?.slice(0, 8),
      observation: context.observation?.slice(-600),
      pending: context.pending ?? null,
    },
  };
}

async function prepareModelRuntime(target: AppConfig): Promise<ModelRuntimeStatus> {
  const modelPath = target.nlu.local.modelPath.trim();
  if (!modelPath) {
    await modelRuntime.stop();
    target.nlu.local.enabled = false;
    target.llm.enabled = false;
    return modelRuntime.status;
  }
  const status = await modelRuntime.start(modelPath);
  if (status.state === 'ready') {
    target.nlu.local.enabled = true;
    target.nlu.local.baseUrl = status.baseUrl;
    target.nlu.local.model = status.modelName;
    target.llm.baseUrl = status.baseUrl;
    target.llm.model = status.modelName;
    target.llm.enabled = target.translation.mode === 'tm+llm';
  } else {
    target.nlu.local.enabled = false;
    target.llm.enabled = false;
  }
  return status;
}

function currentNluStatus(): NluStatus {
  const base: NluStatus = nlu
    ? nlu.status
    : {
        backend: 'rules',
        label: '规则模式',
        model: '',
        freeChat: config.nlu.freeChat,
        state: 'rules',
        detail: '未导入模型，仅使用规则映射',
      };
  if (!config.nlu.local.modelPath) return base;
  const runtime = modelRuntime.status;
  if (runtime.state === 'starting') {
    return { ...base, state: 'warming', detail: runtime.detail };
  }
  if (runtime.state === 'error') {
    return { ...base, backend: 'rules', label: '规则模式', state: 'unavailable', detail: runtime.detail };
  }
  return base;
}

function broadcastNluStatus() {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('nlu:status', currentNluStatus());
  }
}

function warmupNlu() {
  const current = nlu;
  if (!current) {
    broadcastNluStatus();
    return;
  }
  void current.warmup().then(() => {
    if (nlu === current) broadcastNluStatus();
  });
}

function registerIpc() {
  ipcMain.handle('config:get', () => config);
  ipcMain.handle('config:set', async (_event, next: unknown) => {
    const previousNlu = JSON.stringify(config.nlu);
    const saved = await saveConfig(next);
    await prepareModelRuntime(saved);
    config = await saveConfig(saved);
    if (!nlu || previousNlu !== JSON.stringify(config.nlu)) {
      nlu = new NluService(config.nlu, glossary, vocabulary);
      nluConfigKey = JSON.stringify(config.nlu);
      warmupNlu();
    } else {
      broadcastNluStatus();
    }
    return config;
  });
  ipcMain.handle('model:import', async () => {
    if (!mainWindow) return { ok: false, error: '窗口尚未就绪。' };
    const result = await electronDialog.showOpenDialog(mainWindow, {
      title: '导入本地模型',
      properties: ['openFile'],
      filters: [{ name: 'GGUF 模型', extensions: ['gguf'] }],
    });
    if (result.canceled || !result.filePaths[0]) {
      return { ok: false, canceled: true };
    }
    const file = result.filePaths[0];
    try {
      const stat = fs.statSync(file);
      return {
        ok: true,
        path: file,
        name: path.basename(file),
        size: stat.size,
      };
    } catch (error) {
      return { ok: false, error: `无法读取模型文件：${(error as Error).message}` };
    }
  });
  ipcMain.handle('model:status', () => modelRuntime.status);
  ipcMain.handle('llm:test', () => testLlm(config));
  ipcMain.handle('nlu:test', async () => {
    await prepareModelRuntime(config);
    if (!nlu) reloadTranslator();
    const result = await nlu?.test();
    broadcastNluStatus();
    return result ?? { ok: false, message: 'NLU 尚未初始化。' };
  });
  ipcMain.handle('nlu:status', () => currentNluStatus());
  ipcMain.handle('game:inventory', async () => {
    if (pendingSpecial) {
      return { ok: false, items: [], error: '请先完成存档或读档操作。' };
    }
    const result = await runPeek('inventory');
    if (!result.ok) {
      return { ok: false, items: [], error: result.error || '无法读取物品栏。' };
    }
    const items = parseInventory(result.rawLines);
    lastInventory = items.map((item) => item.original);
    const rawText = result.rawLines.map((line) => line.text).join('\n');
    if (!items.length && /empty-handed/i.test(rawText)) {
      return { ok: true, items: [], message: '你身上没有携带任何东西。' };
    }
    if (!items.length) {
      return {
        ok: true,
        items: [],
        message: '物品栏是空的，或者游戏没有返回可识别的物品。',
      };
    }
    return { ok: true, items };
  });
  ipcMain.handle('saves:list', () => listSaveSlots());
  ipcMain.handle('saves:delete', (_event, id: string) => {
    const removed = deleteSaveSlot(String(id || ''));
    return removed
      ? { ok: true }
      : { ok: false, error: '找不到这个存档槽位。' };
  });
  ipcMain.handle('special:respond', (_event, response: unknown) => {
    const payload = asRecord(response);
    if (!session || !pendingSpecial) {
      return { ok: false, error: '没有待处理的存档请求。' };
    }
    const special = pendingSpecial;
    const finish = (filename: string | null) => {
      handlingSpecial = false;
      pendingSpecial = null;
      if (filename) {
        session!.sendSpecialResponse({
          filename,
          usage: special.filetype || 'save',
        });
      } else {
        session!.cancelSpecial();
      }
    };

    if (!payload || payload.action === 'cancel') {
      finish(null);
      return { ok: true };
    }

    if (payload.action === 'save') {
      if (special.filemode !== 'write') {
        return { ok: false, error: '当前不是存档请求。' };
      }
      const meta = currentSaveMeta();
      let slot = null as ReturnType<typeof createSaveSlot> | null;
      const slotId = typeof payload.slotId === 'string' ? payload.slotId : '';
      if (slotId) {
        slot = listSaveSlots().find((entry) => entry.id === slotId) ?? null;
        if (!slot) return { ok: false, error: '找不到要覆盖的存档槽位。' };
      } else {
        slot = createSaveSlot(
          typeof payload.name === 'string' ? payload.name : '',
          meta
        );
      }
      const file = saveSlotPath(slot.id);
      if (!file) return { ok: false, error: '无法创建存档文件。' };
      const isNew = !slotId;
      finish(file);
      setTimeout(() => finalizeSaveSlot(file, slot!.id, isNew, meta), 120);
      return { ok: true };
    }

    if (payload.action === 'restore') {
      if (special.filemode === 'write') {
        return { ok: false, error: '当前不是读档请求。' };
      }
      const file = saveSlotPath(String(payload.slotId || ''));
      if (!file || !fs.existsSync(file)) {
        return { ok: false, error: '存档文件不存在，可能已被删除。' };
      }
      finish(file);
      return { ok: true };
    }

    return { ok: false, error: '未知的存档操作。' };
  });
  ipcMain.handle('app:version', () => RELEASE_VERSION);

  ipcMain.handle('app:releases', () => {
    openExternalUrl(RELEASES_URL);
  });

  ipcMain.handle('app:quit', () => {
    app.quit();
  });

  ipcMain.handle('app:relaunch', async () => {
    session?.destroy();
    await modelRuntime.stop();
    app.relaunch();
    app.exit(0);
  });

  ipcMain.handle('game:start', async () => {
    await prepareModelRuntime(config);
    reloadTranslator();
    return startGame();
  });

  ipcMain.handle('game:restart', () => {
    if (!session) return { ok: false, error: '游戏还没有开始。' };
    if (peekCapture) return { ok: false, error: '正在读取物品栏，请稍候。' };
    if (pendingSpecial || handlingSpecial) {
      return { ok: false, error: '请先完成存档或读档操作。' };
    }
    return session.restart();
  });

  ipcMain.handle('game:diagnose', (_event, utterance: unknown) => {
    const input = safeText(utterance, 500);
    if (!input) return { ok: false, error: '请输入要诊断的中文命令。' };
    if (!nlu) reloadTranslator();
    return { ok: true, diagnostics: diagnosticsFor(input, currentCommandContext()) };
  });

  ipcMain.handle('game:command', async (_event, utterance: unknown) => {
    const input = safeText(utterance, 500);
    if (!input) return { ok: false, clarify: '请输入命令。' };
    if (!session) return { ok: false, clarify: '游戏还没有开始。' };
    if (pendingSpecial || handlingSpecial) {
      return { ok: false, clarify: '请先完成存档或读档操作。' };
    }
    if (peekCapture) return { ok: false, clarify: '正在读取物品栏，请稍候。' };
    const context = currentCommandContext();
    const diagnostics = diagnosticsFor(input, context);
    if (!nlu) reloadTranslator();
    const result = await nlu!.interpret(input, context);
    broadcastNluStatus();
    if (!result.command) {
      pendingCommand = result.pending ?? null;
      return {
        ok: false,
        clarify: result.clarify,
        source: result.source,
        warning: result.warning,
        diagnostics,
      };
    }
    pendingCommand = null;
    const sent = session.sendCommand(result.command);
    if (!sent.ok) {
      return {
        ok: false,
        clarify: sent.error,
        source: result.source,
        warning: result.warning,
        diagnostics,
      };
    }
    recent.push({ zh: input, en: result.command });
    if (recent.length > 8) recent = recent.slice(-8);
    return {
      ok: true,
      command: result.command,
      confidence: result.confidence,
      source: result.source,
      warning: result.warning,
      diagnostics,
    };
  });

  ipcMain.handle(
    'nlu:chat',
    async (
      _event,
      utterance: unknown,
      history: Array<{ role: 'user' | 'assistant'; content: string }> = []
    ) => {
      const input = safeText(utterance, 4000);
      if (!input) return { reply: '请输入内容。', source: 'rules' as const };
      const context = currentCommandContext();
      if (!nlu) reloadTranslator();
      const safeHistory = Array.isArray(history)
        ? history
            .filter(
              (item) =>
                item &&
                (item.role === 'user' || item.role === 'assistant') &&
                typeof item.content === 'string'
            )
            .map((item) => ({ ...item, content: item.content.slice(0, 4000) }))
            .slice(-8)
        : [];
      const result = await nlu!.chat(input, context, safeHistory);
      broadcastNluStatus();
      return result;
    }
  );

  ipcMain.handle('translation:reload', () => {
    reloadTranslator();
    return { tmSize: translator?.size ?? 0 };
  });

  ipcMain.handle('translation:term', (_event, term: unknown) => {
    const query = safeText(term, 200);
    return translator?.translateTerm(query) ?? query;
  });
}

if (!app.commandLine.hasSwitch('remote-debugging-port')) {
  app.commandLine.appendSwitch('remote-debugging-port', process.env.ZORK_AI_CDP_PORT || '9222');
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', (_event, argv) => {
    if (argv.includes('--ai-console')) openAiConsole();
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });
}

app.whenReady().then(async () => {
  config = await loadConfig();
  if (process.platform !== 'darwin') Menu.setApplicationMenu(null);
  if (!process.env.ELECTRON_RENDERER_URL) installCsp();
  registerIpc();
  createWindow();
  if (process.argv.includes('--ai-console')) openAiConsole();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('will-quit', () => {
  stopAiConsoleServer();
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

app.on('before-quit', (event) => {
  if (!quitAllowed) {
    if (autoSaveInProgress || quitAutoSaveStarted) {
      event.preventDefault();
      return;
    }
    if (canAutoSaveOnQuit()) {
      event.preventDefault();
      quitAutoSaveStarted = true;
      setImmediate(() => {
        quitAutoSaveStarted = false;
        beginAutoSaveAndClose();
      });
      return;
    }
  }
  session?.destroy();
  void modelRuntime.stop();
});
