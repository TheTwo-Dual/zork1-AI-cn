import http from 'node:http';
import process from 'node:process';
import puppeteer from 'puppeteer-core';
import { formatMapText } from './map-text.mjs';

const CDP_URL = process.env.CDP_URL || 'http://127.0.0.1:9222';
const HOST = process.env.API_HOST || '127.0.0.1';
const PORT = Number(process.env.API_PORT || 8787);
const TOKEN = process.env.API_TOKEN || '';
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function connectGame() {
  const deadline = Date.now() + 30000;
  let lastError;
  while (Date.now() < deadline) {
    try {
      const browser = await puppeteer.connect({
        browserURL: CDP_URL,
        defaultViewport: null,
      });
      const pages = await browser.pages();
      let page = pages.find((candidate) => /zork/i.test(candidate.url()));
      if (!page) {
        for (const candidate of pages) {
          if (/zork/i.test(await candidate.title())) {
            page = candidate;
            break;
          }
        }
      }
      page = page || pages[0];
      if (!page) throw new Error('没有找到游戏页面。');
      await page.waitForFunction(() => Boolean(window.api?.appVersion), { timeout: 10000 });
      return { browser, page };
    } catch (error) {
      lastError = error;
      await sleep(1000);
    }
  }
  throw new Error(`连接 ${CDP_URL} 失败：${lastError?.message ?? '超时'}`);
}

async function readState(page) {
  return page.evaluate(async () => {
    const text = document.body.innerText;
    const lines = text
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean);
    const numberFrom = (pattern) => {
      const line = lines.find((item) => pattern.test(item));
      return line ? Number(line.replace(/[^\d]/g, '')) : 0;
    };
    let inventory = [];
    try {
      const result = await window.api.inventory();
      if (result?.ok) inventory = result.items ?? [];
    } catch {
      // 游戏处理中时物品栏可能暂时不可用。
    }
    const input = document.querySelector('input[aria-label="游戏命令输入"]');
    const transcript = document.querySelector('.transcript');
    const gameText = transcript
      ? Array.from(transcript.querySelectorAll('.game-line'))
          .map((line) => line.innerText.trim())
          .filter(Boolean)
          .join('\n')
      : '';
    return {
      title: document.title,
      room: lines[1] || '',
      score: numberFrom(/^\d+\s*分$/),
      turns: numberFrom(/^\d+\s*步$/),
      inventory,
      busy: Boolean(input?.disabled),
      text,
      transcript: transcript?.innerText ?? '',
      gameText,
    };
  });
}


async function readMapText(page, state) {
  const raw = await page.evaluate(() => localStorage.getItem('zork1-cn-map-v2'));
  let map = null;
  try {
    map = raw ? JSON.parse(raw) : null;
  } catch {
    map = null;
  }
  return formatMapText(map, state?.room ?? '');
}

async function readInventory(page) {
  const result = await page.evaluate(() => window.api.inventory());
  const items = result?.ok && Array.isArray(result.items) ? result.items : [];
  const text = items.length
    ? items.map((item, index) => `${index + 1}. ${item.name}`).join('\n')
    : '物品栏是空的。';
  return { items, text };
}

async function waitForGame(page, before, timeoutMs = 15000) {
  const deadline = Date.now() + timeoutMs;
  let last = before;
  let stable = 0;
  let sawBusy = before.busy;
  while (Date.now() < deadline) {
    await sleep(120);
    const state = await readState(page);
    if (state.busy) {
      sawBusy = true;
      stable = 0;
      last = state;
      continue;
    }
    const textOf = (value) => value.gameText || value.text;
    const changed =
      textOf(state) !== textOf(before) || state.turns !== before.turns || (sawBusy && !state.busy);
    if (!changed) continue;
    if (textOf(state) === textOf(last) && state.turns === last.turns) stable += 1;
    else stable = 0;
    last = state;
    if (stable >= 2) return state;
  }
  return last;
}

async function sendCommand(page, command) {
  const before = await readState(page);
  let result;
  for (let attempt = 0; attempt < 20; attempt += 1) {
    result = await page.evaluate((input) => window.api.sendCommand(input), command);
    if (result?.ok || !String(result?.clarify || '').includes('还在处理')) break;
    await sleep(250);
  }
  if (!result?.ok) return { result, state: await readState(page) };
  return { result, state: await waitForGame(page, before) };
}

async function typeCommand(page, command) {
  const before = await readState(page);
  const selector = 'input[aria-label="游戏命令输入"]';
  await page.waitForFunction(
    (target) => {
      const element = document.querySelector(target);
      return Boolean(element && !element.disabled);
    },
    { timeout: 15000 },
    selector
  );
  await page.click(selector);
  await page.keyboard.down('Control');
  await page.keyboard.press('A');
  await page.keyboard.up('Control');
  await page.keyboard.press('Backspace');
  await page.type(selector, command, { delay: 20 });
  await page.keyboard.press('Enter');
  return { result: { ok: true }, state: await waitForGame(page, before) };
}

async function restartGame(page) {
  const before = await readState(page);
  const result = await page.evaluate(() => window.api.restartGame());
  if (!result?.ok) return { result, state: await readState(page) };
  return { result, state: await waitForGame(page, before) };
}

async function restoreGame(page, slotId) {
  const load = await sendCommand(page, '读档');
  if (!load.result?.ok) return { ok: false, error: load.result?.clarify || '读档命令失败。' };
  const before = await readState(page);
  for (let attempt = 0; attempt < 20; attempt += 1) {
    const result = await page.evaluate(
      (id) => window.api.respondSpecial({ action: 'restore', slotId: id }),
      slotId
    );
    if (result?.ok) {
      return { ok: true, state: await waitForGame(page, before, 15000) };
    }
    await sleep(250);
  }
  return { ok: false, error: '没有等到读档请求，或存档不存在。' };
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
  });
  res.end(JSON.stringify(payload));
}

async function main() {
  const { browser, page } = await connectGame();
  const version = await page.evaluate(() => window.api.appVersion());
  const server = http.createServer(async (req, res) => {
    try {
      if (TOKEN && req.headers.authorization !== `Bearer ${TOKEN}`) {
        json(res, 401, { ok: false, error: '缺少或错误的 API_TOKEN。' });
        return;
      }
      const url = new URL(req.url || '/', `http://${HOST}:${PORT}`);
      if (req.method === 'GET' && url.pathname === '/health') {
        const state = await readState(page);
        json(res, 200, {
          ok: true,
          version,
          title: state.title,
          room: state.room,
          score: state.score,
          turns: state.turns,
        });
        return;
      }
      if (req.method === 'GET' && url.pathname === '/state') {
        json(res, 200, { ok: true, state: await readState(page) });
        return;
      }
      if (req.method === 'GET' && url.pathname === '/map') {
        const state = await readState(page);
        json(res, 200, { ok: true, map: await readMapText(page, state), room: state.room });
        return;
      }
      if (req.method === 'GET' && url.pathname === '/inventory') {
        const inventory = await readInventory(page);
        json(res, 200, { ok: true, ...inventory });
        return;
      }
      if (req.method === 'GET' && url.pathname === '/saves') {
        const saves = await page.evaluate(() => window.api.listSaves());
        json(res, 200, { ok: true, saves });
        return;
      }
      if (req.method === 'POST' && url.pathname === '/say') {
        const payload = JSON.parse((await readBody(req)) || '{}');
        const command = String(payload.command || '').trim();
        if (!command) {
          json(res, 400, { ok: false, error: '缺少 command。' });
          return;
        }
        const { state } = await typeCommand(page, command);
        json(res, 200, { ok: true, command: null, clarify: null, source: 'ui', state });
        return;
      }
      if (req.method === 'POST' && url.pathname === '/command') {
        const payload = JSON.parse((await readBody(req)) || '{}');
        const command = String(payload.command || '').trim();
        if (!command) {
          json(res, 400, { ok: false, error: '缺少 command。' });
          return;
        }
        const { result, state } = await sendCommand(page, command);
        json(res, 200, {
          ok: Boolean(result?.ok),
          command: result?.command ?? null,
          clarify: result?.clarify ?? null,
          source: result?.source ?? null,
          state,
        });
        return;
      }
      if (req.method === 'POST' && url.pathname === '/restart') {
        const { result, state } = await restartGame(page);
        json(res, 200, { ok: Boolean(result?.ok), error: result?.error ?? null, state });
        return;
      }
      if (req.method === 'POST' && url.pathname === '/restore') {
        const payload = JSON.parse((await readBody(req)) || '{}');
        const slotId = String(payload.slotId || '').trim();
        if (!slotId) {
          json(res, 400, { ok: false, error: '缺少 slotId。' });
          return;
        }
        const restored = await restoreGame(page, slotId);
        json(res, restored.ok ? 200 : 409, restored);
        return;
      }
      json(res, 404, { ok: false, error: '未知接口。' });
    } catch (error) {
      json(res, 500, { ok: false, error: error instanceof Error ? error.message : String(error) });
    }
  });

  server.listen(PORT, HOST, () => {
    console.log(`Zork I API 已启动：http://${HOST}:${PORT}`);
    console.log(`游戏版本：${version}；CDP：${CDP_URL}`);
    console.log('接口：GET /health /state /map /inventory /saves；POST /say /command /restart /restore');
  });

  const shutdown = () => {
    server.close();
    browser.disconnect();
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
