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

const state = {
  room: '白房子西侧',
  score: 0,
  turns: 1,
  inventory: [],
  text: '白房子西侧\n你站在白房子西侧。',
};

const gameRequests = [];
const gameServer = http.createServer(async (req, res) => {
  gameRequests.push(req.url);
  res.setHeader('Content-Type', 'application/json');
  if (req.url === '/state') {
    res.end(JSON.stringify({ ok: true, state }));
    return;
  }
  if (req.url === '/map') {
    res.end(JSON.stringify({ ok: true, map: '已探索地图：1 个房间，当前在「白房子西侧」' }));
    return;
  }
  if (req.url === '/inventory') {
    res.end(JSON.stringify({ ok: true, items: [], text: '物品栏是空的。' }));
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
  if (llmRequests.length === 1) {
    res.end(
      JSON.stringify({
        choices: [
          {
            message: {
              role: 'assistant',
              content: null,
              reasoning_content: '先看地图。',
              tool_calls: [
                {
                  id: 'call-map',
                  type: 'function',
                  function: { name: 'view_map', arguments: '{}' },
                },
              ],
            },
          },
        ],
      })
    );
    return;
  }
  res.end(
    JSON.stringify({
      choices: [
        {
          message: {
            role: 'assistant',
            content: '看',
            reasoning_content: '地图确认完毕，先观察。',
          },
        },
      ],
    })
  );
});

const gamePort = await listen(gameServer);
const llmPort = await listen(llmServer);

const child = spawn(process.execPath, ['scripts/llm-play.mjs'], {
  cwd: new URL('..', import.meta.url),
  env: {
    ...process.env,
    GAME_API_URL: `http://127.0.0.1:${gamePort}`,
    LLM_BASE_URL: `http://127.0.0.1:${llmPort}/v1`,
    LLM_MODEL: 'qwen3-0.6b',
    MAX_STEPS: '1',
    GOAL_SCORE: '999',
    SPECTATE: '0',
    SHOW_REASONING: '1',
    REASONING_EFFORT: 'low',
    THINKING_BUDGET: '128',
    STEP_DELAY_MS: '0',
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

try {
  assert.equal(code, 0, stderr);
  assert.match(stdout, /\[思考\]/);
  assert.match(stdout, /先看地图/);
  assert.match(stdout, /\[工具\] view_map/);
  assert.match(stdout, /> 看/);
  assert.equal(llmRequests.length, 2);
  assert.equal(llmRequests[0].tools.length, 2);
  assert.equal(llmRequests[0].max_tokens, 1024);
  assert.equal(llmRequests[0].reasoning_effort, 'low');
  assert.equal(llmRequests[0].reasoning_budget, 128);
  assert.equal(llmRequests[0].chat_template_kwargs.enable_thinking, true);
  assert.match(llmRequests[0].messages[0].content, /思考强度：低/);
  assert.match(llmRequests[0].messages[0].content, /view_map/);
  assert.deepEqual(
    llmRequests[1].messages.map((message) => message.role),
    ['system', 'user', 'assistant', 'tool']
  );
  assert.ok(gameRequests.includes('/map'));
  console.log('llm tool/reasoning tests passed');
} catch (error) {
  console.error(stdout);
  console.error(stderr);
  throw error;
}
