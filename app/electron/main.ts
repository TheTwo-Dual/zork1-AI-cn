import fs from 'node:fs';
import path from 'node:path';
import { app, BrowserWindow, Menu, ipcMain, shell } from 'electron';
import { GameSession, type GameSnapshot } from './game-session';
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
let translationQueue: Promise<void> = Promise.resolve();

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
  const dialog = new ElectronDialog();
  dialog.open(
    special.filemode === 'write',
    special.filetype,
    special.gameid,
    (ref) => {
      handlingSpecial = false;
      if (!session) return;
      if (ref) {
        session.sendSpecialResponse({ filename: ref.filename, usage: ref.usage });
      } else {
        session.cancelSpecial();
      }
    }
  );
}

function startGame() {
  session?.destroy();
  lastSnapshot = null;
  recent = [];
  handlingSpecial = false;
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
    return session.restart();
  });

  ipcMain.handle('game:command', async (_event, utterance: string) => {
    if (!session) return { ok: false, clarify: '游戏还没有开始。' };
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
