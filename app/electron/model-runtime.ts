import { spawn, type ChildProcess } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { app } from 'electron';

const START_TIMEOUT_MS = 120000;

export interface ModelRuntimeStatus {
  state: 'idle' | 'starting' | 'ready' | 'error';
  detail: string;
  modelPath: string;
  modelName: string;
  baseUrl: string;
}

function runtimeDir() {
  const root = app.isPackaged
    ? path.join(process.resourcesPath, 'runtime')
    : path.join(app.getAppPath(), 'runtime');
  const platform =
    process.platform === 'win32' ? 'win' : process.platform === 'darwin' ? 'mac' : 'linux';
  return path.join(root, platform);
}

function serverBinary() {
  return path.join(
    runtimeDir(),
    process.platform === 'win32' ? 'llama-server.exe' : 'llama-server'
  );
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const address = server.address();
      if (!address || typeof address === 'string') {
        server.close(() => reject(new Error('无法分配本地模型端口')));
        return;
      }
      const port = address.port;
      server.close(() => resolve(port));
    });
  });
}

export class LocalModelRuntime {
  private child: ChildProcess | null = null;
  private state: ModelRuntimeStatus['state'] = 'idle';
  private detail = '未导入本地模型';
  private modelPath = '';
  private modelName = '';
  private lastOutput = '';
  private port = 0;
  private baseUrl = '';
  private stopping = false;

  get status(): ModelRuntimeStatus {
    return {
      state: this.state,
      detail: this.detail,
      modelPath: this.modelPath,
      modelName: this.modelName,
      baseUrl: this.baseUrl,
    };
  }

  async start(modelPath: string): Promise<ModelRuntimeStatus> {
    const resolved = path.resolve(modelPath);
    if (!resolved || !fs.existsSync(resolved)) {
      return this.fail('模型文件不存在，请重新导入。');
    }
    if (this.child && this.modelPath === resolved && this.state === 'ready') {
      return this.status;
    }

    await this.stop();
    const binary = serverBinary();
    if (!fs.existsSync(binary)) {
      return this.fail(
        process.platform === 'darwin'
          ? 'macOS 版暂未内置本地模型运行库，请使用规则模式或自行放置 runtime/mac。'
          : '未找到本地模型运行库，请重新安装应用或运行 npm run fetch:runtime。'
      );
    }

    this.modelPath = resolved;
    this.modelName = path.basename(resolved, path.extname(resolved));
    this.port = await freePort();
    this.baseUrl = `http://127.0.0.1:${this.port}/v1`;
    this.state = 'starting';
    this.detail = `正在加载模型 ${this.modelName}…`;
    this.lastOutput = '';

    const args = [
      '-m',
      resolved,
      '--host',
      '127.0.0.1',
      '--port',
      String(this.port),
      '-c',
      '4096',
      '--jinja',
      '--no-webui',
    ];
    const env = { ...process.env };
    if (process.platform === 'linux') {
      env.LD_LIBRARY_PATH = `${runtimeDir()}${env.LD_LIBRARY_PATH ? `:${env.LD_LIBRARY_PATH}` : ''}`;
    }

    try {
      this.child = spawn(binary, args, {
        cwd: runtimeDir(),
        env,
        stdio: ['ignore', 'pipe', 'pipe'],
        windowsHide: true,
      });
    } catch (error) {
      return this.fail(`无法启动本地模型：${(error as Error).message}`);
    }

    this.child.stdout?.on('data', (chunk: Buffer) => this.capture(chunk));
    this.child.stderr?.on('data', (chunk: Buffer) => this.capture(chunk));
    this.child.on('error', (error) => {
      if (this.stopping) return;
      this.state = 'error';
      this.detail = `本地模型启动失败：${error.message}`;
    });
    this.child.on('exit', (code) => {
      if (this.stopping) return;
      if (this.state === 'starting' || this.state === 'ready') {
        this.state = 'error';
        this.detail = `本地模型已退出（代码 ${code ?? '未知'}）${this.lastOutput ? `：${this.lastOutput}` : ''}`;
      }
    });

    const ready = await this.waitForServer();
    if (!ready) {
      return this.fail(
        `本地模型没有在限定时间内就绪${this.lastOutput ? `：${this.lastOutput}` : '。'}`
      );
    }
    this.state = 'ready';
    this.detail = `本地模型已就绪：${this.modelName}`;
    return this.status;
  }

  async stop() {
    const child = this.child;
    this.child = null;
    this.stopping = true;
    try {
      if (child && child.exitCode === null) {
        child.kill();
        await sleep(120);
        if (child.exitCode === null) child.kill('SIGKILL');
      }
    } finally {
      this.stopping = false;
    }
    this.state = 'idle';
    this.detail = this.modelPath ? '本地模型未运行' : '未导入本地模型';
  }

  private capture(chunk: Buffer) {
    const text = chunk.toString('utf8').trim();
    if (!text) return;
    const lines = text.split(/\r?\n/).filter(Boolean);
    this.lastOutput = lines[lines.length - 1].slice(0, 500);
  }

  private fail(detail: string): ModelRuntimeStatus {
    this.state = 'error';
    this.detail = detail;
    return this.status;
  }

  private async waitForServer(): Promise<boolean> {
    const deadline = Date.now() + START_TIMEOUT_MS;
    while (Date.now() < deadline) {
      if (this.state === 'error') return false;
      if (this.child?.exitCode !== null && this.child?.exitCode !== undefined) return false;
      try {
        const response = await fetch(`http://127.0.0.1:${this.port}/health`, {
          signal: AbortSignal.timeout(1000),
        });
        if (response.ok && this.child?.exitCode === null) return true;
      } catch {
        // Server is still loading.
      }
      await sleep(500);
    }
    return false;
  }
}
