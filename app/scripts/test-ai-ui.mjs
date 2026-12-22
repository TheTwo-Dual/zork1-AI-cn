import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { readFileSync, rmSync } from 'node:fs';
import net from 'node:net';

function freePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const address = server.address();
      server.close(() => resolve(address.port));
    });
  });
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

const port = await freePort();
const configPath = `/tmp/zork-ai-ui-test-${process.pid}.json`;
rmSync(configPath, { force: true });
const child = spawn(process.execPath, ['scripts/ai-ui.mjs'], {
  cwd: new URL('..', import.meta.url),
  env: {
    ...process.env,
    AI_CONFIG: configPath,
    AI_UI_PORT: String(port),
    AI_UI_OPEN: '0',
  },
  stdio: ['ignore', 'pipe', 'pipe'],
});

let stderr = '';
child.stderr.on('data', (data) => {
  stderr += data;
});

try {
  let ready = false;
  for (let attempt = 0; attempt < 40; attempt += 1) {
    try {
      const response = await fetch(`http://127.0.0.1:${port}/health`);
      if (response.ok) {
        ready = true;
        break;
      }
    } catch {
      // Server is still starting.
    }
    await sleep(100);
  }
  assert.ok(ready, `AI UI 没有启动：${stderr}`);

  const page = await fetch(`http://127.0.0.1:${port}/`);
  assert.equal(page.status, 200);
  const pageHtml = await page.text();
  assert.match(pageHtml, /Zork AI 控制台/);
  assert.match(pageHtml, /src="\/ai-ui.js"/);
  assert.doesNotMatch(pageHtml, /<script>\s*const \$/);

  const script = await fetch(`http://127.0.0.1:${port}/ai-ui.js`);
  assert.equal(script.status, 200);
  assert.match(await script.text(), /async function load/);

  const initial = await fetch(`http://127.0.0.1:${port}/api/config`).then((res) => res.json());
  assert.equal(initial.ok, true);
  assert.equal(initial.config.llmModel, 'gpt-4o-mini');
  assert.equal(initial.config.systemPrompt, '');

  const prompt = await fetch(`http://127.0.0.1:${port}/api/prompt`).then((res) => res.json());
  assert.equal(prompt.ok, true);
  assert.match(prompt.prompt, /Zork I 中文版/);

  const opened = await fetch(`http://127.0.0.1:${port}/api/open-window`, { method: 'POST' }).then((res) => res.json());
  assert.equal(opened.ok, true);
  assert.equal(opened.opened, false);

  const saved = await fetch(`http://127.0.0.1:${port}/api/config`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      llmModel: 'test-model',
      maxStateChars: 4321,
      enableTools: false,
      maxHistoryMessages: 20,
      systemPrompt: '自定义提示词：先拿灯。',
    }),
  }).then((res) => res.json());
  assert.equal(saved.ok, true);
  assert.equal(saved.config.llmModel, 'test-model');
  assert.equal(saved.config.maxStateChars, 4321);
  assert.equal(saved.config.enableTools, false);
  assert.equal(saved.config.maxHistoryMessages, 20);
  assert.equal(saved.config.systemPrompt, '自定义提示词：先拿灯。');

  const onDisk = JSON.parse(readFileSync(configPath, 'utf8'));
  assert.equal(onDisk.llmModel, 'test-model');
  assert.equal(onDisk.enableTools, false);
  assert.equal(onDisk.systemPrompt, '自定义提示词：先拿灯。');
  console.log('ai ui tests passed');
} finally {
  child.kill('SIGTERM');
  await new Promise((resolve) => child.on('exit', resolve));
  rmSync(configPath, { force: true });
}
