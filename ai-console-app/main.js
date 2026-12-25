const { app, BrowserWindow, ipcMain, safeStorage } = require('electron');
const { spawn } = require('node:child_process');
const { randomBytes } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

let mainWindow = null;
let server = null;
let serverUrl = '';
let serverStarting = null;

function scriptsDir() {
  const packaged = path.join(process.resourcesPath, 'ai', 'scripts');
  if (fs.existsSync(path.join(packaged, 'ai-ui.mjs'))) return packaged;
  const dev = path.join(__dirname, '..', 'app', 'scripts');
  if (fs.existsSync(path.join(dev, 'ai-ui.mjs'))) return dev;
  return path.join(__dirname, 'scripts');
}

function nodeModulesDir() {
  if (app.isPackaged) return path.join(process.resourcesPath, 'app.asar', 'node_modules');
  return path.join(__dirname, 'node_modules');
}

function gameNames() {
  return process.platform === 'win32'
    ? ['Zork I 中文版.exe']
    : ['zork1-cn-desktop', 'Zork I 中文版'];
}

function findGame() {
  const candidates = [];
  const roots = [
    path.dirname(process.execPath),
    path.dirname(path.dirname(process.execPath)),
    process.cwd(),
    process.env.LOCALAPPDATA && path.join(process.env.LOCALAPPDATA, 'Programs', 'zork1-cn-desktop'),
    process.env.ProgramFiles && path.join(process.env.ProgramFiles, 'Zork I 中文版'),
  ].filter(Boolean);
  for (const root of roots) {
    for (const name of gameNames()) candidates.push(path.join(root, name));
    candidates.push(path.join(root, 'win-unpacked', 'Zork I 中文版.exe'));
    candidates.push(path.join(root, 'win-unpacked', 'zork1-cn-desktop'));
    try {
      for (const entry of fs.readdirSync(root)) {
        if (/^Zork-I-CN-.*Windows-x64-Portable$/i.test(entry)) {
          candidates.push(path.join(root, entry, 'Zork I 中文版.exe'));
        }
        if (/^Zork-I-CN-.*Windows-x64-Portable\.exe$/i.test(entry)) {
          candidates.push(path.join(root, entry));
        }
        if (/^Zork-I-CN-.*\.AppImage$/i.test(entry)) {
          candidates.push(path.join(root, entry));
        }
      }
    } catch {
      // Keep looking in the next root.
    }
  }
  return candidates.find((candidate) => fs.existsSync(candidate)) || '';
}

function stopServer() {
  const current = server;
  server = null;
  serverUrl = '';
  serverStarting = null;
  if (!current) return;
  if (process.platform === 'win32') {
    spawn('taskkill', ['/pid', String(current.pid), '/T', '/F'], { stdio: 'ignore', windowsHide: true });
    return;
  }
  try {
    process.kill(-current.pid, 'SIGTERM');
  } catch {
    current.kill('SIGTERM');
  }
}

const SECRET_PREFIX = 'enc:v1:';

function configPath() {
  return path.join(app.getPath('userData'), 'ai-config.json');
}

function secretsPath() {
  return path.join(app.getPath('userData'), 'ai-secrets.json');
}

function writePrivateJson(file, value) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const temporary = `${file}.tmp`;
  fs.writeFileSync(temporary, `${JSON.stringify(value, null, 2)}\n`, { mode: 0o600 });
  try {
    fs.chmodSync(temporary, 0o600);
  } catch {
    // Windows does not enforce POSIX modes.
  }
  fs.renameSync(temporary, file);
}

async function loadApiKey() {
  try {
    const raw = JSON.parse(fs.readFileSync(secretsPath(), 'utf8'));
    if (typeof raw.llmApiKey !== 'string' || !raw.llmApiKey.startsWith(SECRET_PREFIX)) return '';
    if (!(await safeStorage.isAsyncEncryptionAvailable())) return '';
    const decrypted = await safeStorage.decryptStringAsync(
      Buffer.from(raw.llmApiKey.slice(SECRET_PREFIX.length), 'base64')
    );
    return decrypted.result || '';
  } catch {
    return '';
  }
}

async function saveApiKey(value) {
  const apiKey = String(value || '').trim();
  if (!apiKey) {
    fs.rmSync(secretsPath(), { force: true });
    return;
  }
  if (!(await safeStorage.isAsyncEncryptionAvailable())) {
    throw new Error('系统密钥库不可用，无法安全保存 API Key。请改用环境变量 AI_LLM_API_KEY。');
  }
  const encrypted = await safeStorage.encryptStringAsync(apiKey);
  writePrivateJson(secretsPath(), {
    llmApiKey: `${SECRET_PREFIX}${encrypted.toString('base64')}`,
  });
}

async function migrateLegacyApiKey() {
  try {
    const file = configPath();
    if (!fs.existsSync(file)) return;
    const config = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (typeof config.llmApiKey !== 'string' || !config.llmApiKey) return;
    if (!config.llmApiKey.startsWith(SECRET_PREFIX)) {
      try {
        await saveApiKey(config.llmApiKey);
      } catch (error) {
        console.error(`旧 API Key 无法迁移到系统密钥库：${error.message}；已从 ai-config.json 移除，请重新填写或使用 AI_LLM_API_KEY。`);
      }
    }
    delete config.llmApiKey;
    writePrivateJson(file, config);
  } catch (error) {
    console.error(`读取旧配置失败：${error.message}`);
  }
}

function registerSecretIpc() {
  ipcMain.handle('secrets:has', async () => Boolean(await loadApiKey()));
  ipcMain.handle('secrets:set', async (_event, value) => {
    await saveApiKey(value);
    return { ok: true };
  });
  ipcMain.handle('secrets:clear', async () => {
    await saveApiKey('');
    return { ok: true };
  });
}

async function startServer() {
  if (serverUrl) return serverUrl;
  if (serverStarting) return serverStarting;
  const scripts = scriptsDir();
  const apiKey = await loadApiKey();
  const env = {
    ...process.env,
    ELECTRON_RUN_AS_NODE: '1',
    AI_CONFIG: configPath(),
    AI_UI_OPEN: '0',
    AI_UI_TOKEN: randomBytes(32).toString('hex'),
    NODE_PATH: [nodeModulesDir(), process.env.NODE_PATH].filter(Boolean).join(path.delimiter),
    ...(apiKey ? { AI_LLM_API_KEY: apiKey } : {}),
  };
  const game = findGame();
  if (game && !env.GAME_EXE) env.GAME_EXE = game;

  serverStarting = new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [path.join(scripts, 'ai-ui.mjs')], {
      cwd: scripts,
      env,
      detached: process.platform !== 'win32',
      stdio: ['ignore', 'pipe', 'pipe'],
      windowsHide: true,
    });
    server = child;
    let settled = false;
    const fail = (error) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      serverStarting = null;
      if (server === child) server = null;
      reject(error);
    };
    const timer = setTimeout(() => fail(new Error('AI 控制台服务启动超时。')), 15000);
    child.stdout?.on('data', (chunk) => {
      const text = chunk.toString('utf8');
      console.log(`[ai-ui] ${text}`.trimEnd());
      const match = text.match(/Zork AI 控制台：(http:\/\/\S+)/);
      if (!match) return;
      settled = true;
      clearTimeout(timer);
      serverUrl = match[1];
      resolve(serverUrl);
    });
    child.stderr?.on('data', (chunk) => console.error(`[ai-ui] ${chunk.toString('utf8')}`.trimEnd()));
    child.on('error', fail);
    child.on('exit', (code) => {
      if (server === child) server = null;
      serverUrl = '';
      serverStarting = null;
      if (!settled) fail(new Error(`AI 控制台服务退出（代码 ${code ?? 0}）。`));
    });
  });
  return serverStarting;
}

function createWindow() {
  const win = new BrowserWindow({
    width: 1180,
    height: 860,
    minWidth: 900,
    minHeight: 640,
    title: 'Zork AI 控制台',
    backgroundColor: '#0d1117',
    autoHideMenuBar: true,
    show: false,
    icon: app.isPackaged ? path.join(process.resourcesPath, 'icon.png') : path.join(__dirname, 'resources', 'icon.png'),
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      preload: path.join(__dirname, 'preload.js'),
    },
  });
  mainWindow = win;
  win.once('ready-to-show', () => win.show());
  win.on('closed', () => {
    if (mainWindow === win) mainWindow = null;
  });
  win.webContents.setWindowOpenHandler(({ url }) => {
    require('electron').shell.openExternal(url);
    return { action: 'deny' };
  });
  startServer()
    .then((url) => {
      if (!win.isDestroyed()) void win.loadURL(url);
    })
    .catch((error) => {
      if (win.isDestroyed()) return;
      const message = error instanceof Error ? error.message : String(error);
      const html = `<!doctype html><meta charset="utf-8"><title>AI 控制台启动失败</title><body style="background:#0d1117;color:#e6edf3;font:15px/1.6 system-ui;padding:2rem"><h1>AI 控制台启动失败</h1><p>${message.replace(/[&<>]/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[char] || char)}</p><p>请重新安装完整的 AI 控制台，或查看系统终端日志。</p></body>`;
      void win.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`);
    });
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (!mainWindow) return;
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.focus();
  });
  app.whenReady().then(async () => {
    await migrateLegacyApiKey();
    registerSecretIpc();
    createWindow();
  });
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
}

app.on('will-quit', stopServer);
app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
