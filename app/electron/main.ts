import fs from 'node:fs';
import path from 'node:path';
import { app, BrowserWindow, Menu, ipcMain, shell } from 'electron';
import { GameSession, type GameLine, type GameSnapshot } from './game-session';
import { ElectronDialog } from './dialog';
import { loadConfig, saveConfig, type AppConfig } from './config';
import {
  loadGlossary,
  loadVocabulary,
  testLlm,
  type CommandContext,
  type GlossaryEntry,
} from './llm';
import { NluService } from './nlu';
import type { NluStatus } from './nlu/types';
import { Translator, type TranslatedLine } from './translation';
import {
  createSaveSlot,
  deleteSaveSlot,
  listSaveSlots,
  saveSlotPath,
  updateSaveSlot,
  type SaveMeta,
} from './saves';
import { itemDescription } from './items';

let mainWindow: BrowserWindow | null = null;
let session: GameSession | null = null;
let translator: Translator | null = null;
let nlu: NluService | null = null;
let nluConfigKey = '';
let glossary: GlossaryEntry[] = [];
let vocabulary = new Set<string>();
let config: AppConfig = loadConfig();
let lastSnapshot: GameSnapshot | null = null;
let recent: Array<{ zh: string; en: string; result?: string }> = [];
let handlingSpecial = false;
let pendingSpecial: GameSnapshot['special'] = null;
let translationQueue: Promise<void> = Promise.resolve();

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

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1180,
    height: 820,
    minWidth: 900,
    minHeight: 640,
    title: 'Zork I 中文版',
    backgroundColor: '#101418',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, '../preload/preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url);
    return { action: 'deny' };
  });

  if (process.env.ELECTRON_RENDERER_URL) {
    mainWindow.loadURL(process.env.ELECTRON_RENDERER_URL);
  } else {
    mainWindow.loadFile(path.join(__dirname, '../renderer/index.html'));
  }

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
  if (!translator || !mainWindow) return;
  const visibleLines = snapshot.lines.filter(
    (line) => !HIDDEN_PREFIXES.some((prefix) => line.text.startsWith(prefix))
  );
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

function emptyPeek(error: string): PeekResult {
  return { ok: false, rawLines: [], lines: [], room: '', score: 0, turns: 0, error };
}

function runPeek(command: string): Promise<PeekResult> {
  if (!session) return Promise.resolve(emptyPeek('游戏还没有开始。'));
  if (peekCapture) return Promise.resolve(emptyPeek('正在读取游戏信息，请稍候。'));
  return new Promise((resolve) => {
    peekCapture = { rawLines: [], lines: [], resolve };
    const sent = session!.sendCommand(command);
    if (!sent.ok) {
      peekCapture = null;
      resolve(emptyPeek(sent.error || '无法读取游戏信息。'));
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
    const original = (noteMatch?.[1] ?? raw).trim();
    const id = original.toLowerCase();
    if (!id || seen.has(id)) continue;
    seen.add(id);
    items.push({
      id,
      name: translator?.translateTerm(original) ?? original,
      original,
      description: itemDescription(original),
      note: noteMatch?.[2],
    });
  }
  return items;
}

function startGame() {
  session?.destroy();
  lastSnapshot = null;
  recent = [];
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

function currentNluStatus(): NluStatus {
  if (nlu) return nlu.status;
  return {
    backend: 'rules',
    label: '规则模式',
    model: '',
    freeChat: config.nlu.freeChat,
    state: 'rules',
    detail: '未配置模型，仅使用规则映射',
  };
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
  ipcMain.handle('config:set', (_event, next: AppConfig) => {
    const previousNlu = JSON.stringify(config.nlu);
    config = saveConfig(next);
    if (!nlu || previousNlu !== JSON.stringify(config.nlu)) {
      nlu = new NluService(config.nlu, glossary, vocabulary);
      nluConfigKey = JSON.stringify(config.nlu);
      warmupNlu();
    } else {
      broadcastNluStatus();
    }
    return config;
  });
  ipcMain.handle('llm:test', () => testLlm(config));
  ipcMain.handle('nlu:test', async () => {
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
  ipcMain.handle('special:respond', (_event, response: any) => {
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

    if (!response || response.action === 'cancel') {
      finish(null);
      return { ok: true };
    }

    if (response.action === 'save') {
      if (special.filemode !== 'write') {
        return { ok: false, error: '当前不是存档请求。' };
      }
      const meta = currentSaveMeta();
      let slot = null as ReturnType<typeof createSaveSlot> | null;
      if (response.slotId) {
        slot = listSaveSlots().find((entry) => entry.id === response.slotId) ?? null;
        if (!slot) return { ok: false, error: '找不到要覆盖的存档槽位。' };
      } else {
        slot = createSaveSlot(
          typeof response.name === 'string' ? response.name : '',
          meta
        );
      }
      const file = saveSlotPath(slot.id);
      if (!file) return { ok: false, error: '无法创建存档文件。' };
      const isNew = !response.slotId;
      finish(file);
      setTimeout(() => finalizeSaveSlot(file, slot!.id, isNew, meta), 120);
      return { ok: true };
    }

    if (response.action === 'restore') {
      if (special.filemode === 'write') {
        return { ok: false, error: '当前不是读档请求。' };
      }
      const file = saveSlotPath(String(response.slotId || ''));
      if (!file || !fs.existsSync(file)) {
        return { ok: false, error: '存档文件不存在，可能已被删除。' };
      }
      finish(file);
      return { ok: true };
    }

    return { ok: false, error: '未知的存档操作。' };
  });
  ipcMain.handle('app:relaunch', () => {
    app.relaunch();
    app.exit(0);
  });

  ipcMain.handle('game:start', () => {
    reloadTranslator();
    return startGame();
  });

  ipcMain.handle('game:restart', () => {
    if (!session) return { ok: false, error: '游戏还没有开始。' };
    if (peekCapture) return { ok: false, error: '正在读取物品栏，请稍候。' };
    if (pendingSpecial) return { ok: false, error: '请先完成存档或读档操作。' };
    return session.restart();
  });

  ipcMain.handle('game:command', async (_event, utterance: string) => {
    if (!session) return { ok: false, clarify: '游戏还没有开始。' };
    if (peekCapture) return { ok: false, clarify: '正在读取物品栏，请稍候。' };
    const snapshot = lastSnapshot;
    const context: CommandContext = {
      room: localizedRoom(),
      score: snapshot?.score ?? 0,
      turns: snapshot?.turns ?? 0,
      recent,
    };
    if (!nlu) reloadTranslator();
    const result = await nlu!.interpret(utterance, context);
    broadcastNluStatus();
    if (!result.command) {
      return {
        ok: false,
        clarify: result.clarify,
        source: result.source,
        warning: result.warning,
      };
    }
    const sent = session.sendCommand(result.command);
    if (!sent.ok) {
      return {
        ok: false,
        clarify: sent.error,
        source: result.source,
        warning: result.warning,
      };
    }
    recent.push({ zh: utterance, en: result.command });
    if (recent.length > 8) recent = recent.slice(-8);
    return {
      ok: true,
      command: result.command,
      confidence: result.confidence,
      source: result.source,
      warning: result.warning,
    };
  });

  ipcMain.handle(
    'nlu:chat',
    async (
      _event,
      utterance: string,
      history: Array<{ role: 'user' | 'assistant'; content: string }> = []
    ) => {
      const snapshot = lastSnapshot;
      const context: CommandContext = {
        room: localizedRoom(),
        score: snapshot?.score ?? 0,
        turns: snapshot?.turns ?? 0,
        recent,
      };
      if (!nlu) reloadTranslator();
      const safeHistory = Array.isArray(history)
        ? history
            .filter(
              (item) =>
                item &&
                (item.role === 'user' || item.role === 'assistant') &&
                typeof item.content === 'string'
            )
            .slice(-8)
        : [];
      const result = await nlu!.chat(utterance, context, safeHistory);
      broadcastNluStatus();
      return result;
    }
  );

  ipcMain.handle('translation:reload', () => {
    reloadTranslator();
    return { tmSize: translator?.size ?? 0 };
  });

  ipcMain.handle('translation:term', (_event, term: string) => {
    return translator?.translateTerm(term) ?? term;
  });
}

app.whenReady().then(() => {
  if (process.platform !== 'darwin') Menu.setApplicationMenu(null);
  registerIpc();
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

app.on('before-quit', () => {
  session?.destroy();
});
