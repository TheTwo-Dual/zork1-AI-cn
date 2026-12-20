import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import http from 'node:http';

function listen(server) {
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(server.address().port)));
}

function close(server) {
  return new Promise((resolve) => server.close(resolve));
}

function bodyOf(req) {
  return new Promise((resolve) => {
    let body = '';
    req.on('data', (chunk) => {
      body += chunk;
    });
    req.on('end', () => resolve(body));
  });
}

async function runCase({ state, llmHandler, env = {} }) {
  const gameRequests = [];
  const gameServer = http.createServer(async (req, res) => {
    gameRequests.push(req.url);
    res.setHeader('Content-Type', 'application/json');
    if (req.url === '/state') {
      res.end(JSON.stringify({ ok: true, state }));
      return;
    }
    if (req.url === '/command') {
      await bodyOf(req);
      res.end(JSON.stringify({ ok: true, command: 'look', state }));
      return;
    }
    res.statusCode = 404;
    res.end(JSON.stringify({ ok: false }));
  });

  const llmRequests = [];
  const llmServer = http.createServer(async (req, res) => {
    const payload = JSON.parse((await bodyOf(req)) || '{}');
    llmRequests.push(payload);
    res.setHeader('Content-Type', 'application/json');
    await llmHandler({ request: payload, index: llmRequests.length - 1, res });
  });

  const gamePort = await listen(gameServer);
  const llmPort = await listen(llmServer);
  const child = spawn(process.execPath, ['scripts/llm-play.mjs'], {
    cwd: new URL('..', import.meta.url),
    env: {
      ...process.env,
      GAME_API_URL: `http://127.0.0.1:${gamePort}`,
      LLM_BASE_URL: `http://127.0.0.1:${llmPort}/v1`,
      LLM_MODEL: 'gpt-4o-mini',
      SPECTATE: '0',
      STEP_DELAY_MS: '0',
      SHOW_REASONING: '0',
      ENABLE_TOOLS: '0',
      MAX_STEPS: '1',
      GOAL_SCORE: '999',
      LLM_RETRY_BASE_MS: '10',
      ...env,
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  let stdout = '';
  let stderr = '';
  child.stdout.on('data', (data) => {
    stdout += data;
  });
  child.stderr.on('data', (data) => {
    stderr += data;
  });
  const code = await new Promise((resolve) => child.on('exit', resolve));
  await close(gameServer);
  await close(llmServer);
  return { code, stdout, stderr, gameRequests, llmRequests };
}

const state = {
  room: '白房子西侧',
  score: 0,
  turns: 1,
  inventory: [],
  text: '白房子西侧\n你站在白房子西侧。',
};

const fatal = await runCase({
  state,
  env: { LLM_RETRIES: '0', MAX_MODEL_FAILURES: '5', MAX_STEPS: '200' },
  llmHandler: ({ res }) => {
    res.statusCode = 401;
    res.end(JSON.stringify({ error: { message: 'invalid api key' } }));
  },
});
assert.equal(fatal.code, 1);
assert.match(fatal.stderr, /HTTP 401/);
assert.match(fatal.stderr, /配置或请求错误/);
assert.equal(fatal.llmRequests.length, 1);
assert.ok(!fatal.gameRequests.includes('/command'), '认证失败后不应继续发游戏命令');

const retried = await runCase({
  state,
  env: { LLM_RETRIES: '1', MAX_MODEL_FAILURES: '5' },
  llmHandler: ({ index, res }) => {
    if (index === 0) {
      res.statusCode = 500;
      res.end(JSON.stringify({ error: { message: 'temporary' } }));
      return;
    }
    res.end(JSON.stringify({ choices: [{ message: { role: 'assistant', content: '看' } }] }));
  },
});
assert.equal(retried.code, 0, retried.stderr);
assert.equal(retried.llmRequests.length, 2);
assert.match(retried.stdout, /> 看/);

const empty = await runCase({
  state,
  env: { LLM_RETRIES: '0', MAX_MODEL_FAILURES: '2', MAX_STEPS: '200', LLM_RETRY_BASE_MS: '10' },
  llmHandler: ({ res }) => {
    res.end(JSON.stringify({ choices: [{ message: { role: 'assistant', content: '' } }] }));
  },
});
assert.equal(empty.code, 1);
assert.match(empty.stderr, /连续多次没有拿到命令/);
assert.equal(empty.llmRequests.length, 2);

const truncated = await runCase({
  state,
  env: { LLM_RETRIES: '1', MAX_MODEL_FAILURES: '5' },
  llmHandler: ({ index, res }) => {
    if (index === 0) {
      res.end(
        JSON.stringify({
          choices: [{ finish_reason: 'length', message: { role: 'assistant', content: '' } }],
        })
      );
      return;
    }
    res.end(JSON.stringify({ choices: [{ message: { role: 'assistant', content: '看' } }] }));
  },
});
assert.equal(truncated.code, 0, truncated.stderr);
assert.equal(truncated.llmRequests.length, 2);
assert.equal(truncated.llmRequests[0].max_tokens, 256);
assert.equal(truncated.llmRequests[1].max_tokens, 512);

const memory = await runCase({
  state,
  env: { MAX_STEPS: '2', LLM_RETRIES: '0' },
  llmHandler: ({ index, res }) => {
    const content = index === 0 ? '看' : '往北走';
    res.end(JSON.stringify({ choices: [{ message: { role: 'assistant', content } }] }));
  },
});
assert.equal(memory.code, 0, memory.stderr);
assert.equal(memory.llmRequests.length, 2);
const secondMessages = memory.llmRequests[1].messages;
assert.ok(
  secondMessages.some((message) => message.role === 'assistant' && message.content === '看'),
  '第二轮没有带上之前的命令'
);
assert.ok(
  secondMessages.some((message) => message.role === 'user' && /上一条命令/.test(message.content)),
  '第二轮没有带上上一轮结果'
);


const customPrompt = await runCase({
  state,
  env: { SYSTEM_PROMPT: '自定义系统提示词：只输出命令。', MAX_STEPS: '1' },
  llmHandler: ({ res }) => {
    res.end(JSON.stringify({ choices: [{ message: { role: 'assistant', content: '看' } }] }));
  },
});
assert.equal(customPrompt.code, 0, customPrompt.stderr);
assert.match(customPrompt.llmRequests[0].messages[0].content, /^自定义系统提示词/);

const longText = `${'A'.repeat(10000)}\n这是当前房间的结尾。`;
const trimmed = await runCase({
  state: { ...state, text: longText },
  env: { MAX_STATE_CHARS: '1200', LLM_RETRIES: '0' },
  llmHandler: ({ res }) => {
    res.end(JSON.stringify({ choices: [{ message: { role: 'assistant', content: '看' } }] }));
  },
});
assert.equal(trimmed.code, 0, trimmed.stderr);
const prompt = trimmed.llmRequests[0].messages[1].content;
assert.match(prompt, /这是当前房间的结尾/);
assert.ok(prompt.length < 3000, `上下文没有裁剪：${prompt.length}`);
assert.equal(trimmed.llmRequests[0].max_tokens, 256);

console.log('llm stability tests passed');
