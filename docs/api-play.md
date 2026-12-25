# 用 API 自动玩 Zork I

## 最省事：Windows 双击启动

从 Release 下载 `Zork-I-CN-v3.0.1.0-AI-tools.zip`，解压后双击里面的：

```text
Start-ZorkAI.cmd
```

工具包自带 `node.exe` 和 `puppeteer-core`，不需要单独安装 Node.js 或运行 `npm install`。

双击后第一次会让你填一次：

- 游戏 `exe` 路径
- API 地址
- 模型名
- API Key
- 思考强度（`off` / `low` / `medium` / `high`）
- 是否显示思考链

配置会保存到 `ai-config.json`，但 API Key 不写入该文件；命令行模式从 `AI_LLM_API_KEY` / `LLM_API_KEY` 环境变量或当前会话读取。以后每次双击 `Start-ZorkAI.cmd`，它会自动启动游戏、启动游戏 API、开始 AI 试玩。`ai-config.json` 已被 gitignore，不会上传。

### 图形界面（推荐调参数）

推荐安装独立的「Zork AI 控制台」应用：

```text
Zork-AI-Console-v3.0.1.0-Windows-x64-Setup.exe
```

它有自己的 Electron 窗口和任务栏图标，不需要浏览器，也不需要先打开游戏。填写游戏 exe 路径和模型配置后，它会自动启动游戏、连接调试端口并开始 AI 试玩。游戏顶栏已移除「AI」按钮；也可以运行 `Zork I 中文版.exe --ai-console`。

控制台可以调整模型、思考、上下文、提示词、运行参数，并直接开始/停止 AI，右侧实时显示日志。端口被占用时会自动尝试 8791、8792……；启动失败时日志里会显示具体原因。界面只监听本机；所有 `/api/*` 需要本次启动的 token，配置写入独立应用的 `ai-config.json`，API Key 由 `safeStorage` 加密保存到 `ai-secrets.json`。`Start-ZorkAI-UI.cmd` 会优先寻找独立控制台。

源码开发时也可以运行 `npm run ai:ui`，此时会启动本地 HTTP 控制台供浏览器调试。

如果只想用命令行，继续用 `Start-ZorkAI.cmd` 或 `npm run ai`。

也可以命令行运行：

```powershell
cd C:\ZorkAI\zork1-ai-tools-3.0.1.0
npm run ai
```

下面是手动分步方式，适合排查问题。

---

桌面版没有把游戏逻辑改成 HTTP 服务，但可以通过 Electron 的调试端口，把现有 `window.api` 包装成一个本地 HTTP 接口。这样任何脚本、Agent 或 OpenAI 兼容模型都可以读取画面并发送中文命令。

整体结构：

```text
LLM / 测试脚本
      │  HTTP
      ▼
scripts/api-play.mjs  ── CDP ──▶  Electron 游戏窗口
      │                         window.api.sendCommand(...)
      └── /state、/command、/restart、/restore
```

## 1. 带调试端口启动游戏

先启动桌面版，并加 `--remote-debugging-port=9222`。

Linux AppImage（有桌面环境时）：

```bash
cd app
./release/Zork-I-CN-v3.0.1.0.AppImage --remote-debugging-port=9222
```

没有 FUSE 或容器里运行时：

```bash
cd app
APPIMAGE_EXTRACT_AND_RUN=1 xvfb-run -a \
  ./release/Zork-I-CN-v3.0.1.0.AppImage --remote-debugging-port=9222
```

Windows：

```powershell
.\Zork-I-CN-v3.0.1.0.exe --remote-debugging-port=9222
```

确认端口可用：

```bash
curl http://127.0.0.1:9222/json
```

## 2. 启动本地游戏 API

```bash
cd app
npm run api:serve
# 等价于 node scripts/api-play.mjs
```

默认地址是 `http://127.0.0.1:8787`。可用环境变量修改：

```bash
CDP_URL=http://127.0.0.1:9222 \
API_PORT=8787 \
API_HOST=127.0.0.1 \
API_TOKEN=local-test-token \
npm run api:serve
```

如果设置了 `API_TOKEN`，请求需要带：

```text
Authorization: Bearer local-test-token
```

## 3. 接口

### `GET /health`

```bash
curl http://127.0.0.1:8787/health
```

返回版本、地点、分数和步数。

### `GET /state`

返回当前画面文本、地点、分数、步数和物品栏。`state.text` 是模型最需要的上下文。

```bash
curl http://127.0.0.1:8787/state
```

### `GET /map`

返回已探索地图的文字版：楼层、房间、已记录出口和受阻方向。模型自动试玩时通过 `view_map` 工具读取它。

```bash
curl http://127.0.0.1:8787/map
```

### `GET /inventory`

返回物品栏 JSON 和文字列表。模型自动试玩时通过 `view_inventory` 工具读取它。

```bash
curl http://127.0.0.1:8787/inventory
```

### `POST /command`

发送一条中文命令，等待游戏处理，并返回新状态。

```bash
curl -X POST http://127.0.0.1:8787/command \
  -H 'Content-Type: application/json' \
  -d '{"command":"打开邮箱"}'
```

返回示例：

```json
{
  "ok": true,
  "command": "open mailbox",
  "clarify": null,
  "source": "rules",
  "state": {
    "room": "白房子西侧",
    "score": 0,
    "turns": 3,
    "inventory": [],
    "text": "..."
  }
}
```

如果规则层没识别，`ok` 为 `false`，`clarify` 会给出提示；也可以直接用英文命令测试游戏本身。

### `GET /saves`

列出当前存档槽位，方便从检查点开始测试。

### `POST /restore`

读取一个存档槽位：

```bash
curl -X POST http://127.0.0.1:8787/restore \
  -H 'Content-Type: application/json' \
  -d '{"slotId":"mxsv900e-1b9d5f7c"}'
```

### `POST /restart`

重新开始一局。

```bash
curl -X POST http://127.0.0.1:8787/restart
```

## 4. 让 OpenAI 兼容模型自动玩

`scripts/llm-play.mjs` 是一个最小 Agent 循环：读取 `/state`，让模型输出下一条中文命令，调用 `/command`，重复直到达到目标分数或最大步数。

本地 llama.cpp / Ollama / LM Studio：

```bash
cd app
LLM_BASE_URL=http://127.0.0.1:8080/v1 \
LLM_MODEL=qwen3-0.6b \
MAX_STEPS=200 \
npm run api:play
```

云端 OpenAI 兼容 API：

```bash
cd app
LLM_BASE_URL=https://api.openai.com/v1 \
LLM_MODEL=gpt-4o-mini \
LLM_API_KEY=你的密钥 \
MAX_STEPS=200 \
npm run api:play
```

如果桥接服务设置了 `API_TOKEN`，自动试玩脚本再加：

```bash
GAME_API_TOKEN=local-test-token
```

从新游戏开始：

```bash
RESET=1 LLM_BASE_URL=http://127.0.0.1:8080/v1 LLM_MODEL=qwen3-0.6b npm run api:play
```

停止条件：

- `GOAL_SCORE`，默认 350；
- `MAX_STEPS`，默认 200；
- 画面出现 `Master Adventurer`、`游戏结束` 或 `你已通关`。

模型只输出命令或调用只读工具，不直接接触 Electron 或文件系统；所有输入仍然经过应用自己的中文解析层。

### 模型工具

自动试玩循环给模型提供两个只读工具：

- `view_map`：读取 `/map`，返回文字地图；
- `view_inventory`：读取 `/inventory`，返回背包物品列表。

模型需要路线或背包信息时会先调用工具，拿到结果后再输出下一条命令。如果模型或接口不支持 OpenAI 工具调用，脚本会自动回退为文本工具模式：模型输出 `TOOL view_map` 或 `TOOL view_inventory` 也能执行，不会中断游戏。

### 思考链和思考强度

`llm-play.mjs` 会读取模型返回的 `reasoning_content`、`reasoning`、`thinking` 字段，也兼容正文里的 `<thinking>…</thinking>`。控制项可以写在 `ai-config.json`，也可以用同名环境变量覆盖：

| 配置 | 环境变量 | 默认 | 说明 |
| --- | --- | --- | --- |
| `enableTools` | `ENABLE_TOOLS` | `true` | 启用 `view_map` / `view_inventory` 工具 |
| `showReasoning` | `SHOW_REASONING` | `true` | 在控制台打印模型思考链 |
| `reasoningEffort` | `REASONING_EFFORT` | `off` | `off` / `low` / `medium` / `high` |
| `thinkingBudget` | `THINKING_BUDGET` | `0` | 可选思考 token 预算，`0` 表示由服务端决定 |
| `maxTokens` | `MAX_TOKENS` | `0` | 输出上限；`0` 时关闭思考用 256，开启思考用 1024 |
| `llmTimeoutMs` | `LLM_TIMEOUT_MS` | `120000` | 单次模型请求超时 |
| `llmRetries` | `LLM_RETRIES` | `2` | 429/5xx/网络错误的请求内重试次数 |
| `maxModelFailures` | `MAX_MODEL_FAILURES` | `5` | 连续模型失败多少次后停止 |
| `maxStateChars` | `MAX_STATE_CHARS` | `4000` | 当前画面最多发给模型的字符数 |
| `maxToolChars` | `MAX_TOOL_CHARS` | `3000` | 地图/物品栏工具结果最多字符数 |
| `maxHistoryMessages` | `MAX_HISTORY_MESSAGES` | `12` | 跨回合保留的历史消息数，`0` 关闭 |
| `maxHistoryChars` | `MAX_HISTORY_CHARS` | `6000` | 历史消息总字符上限 |
| `maxHistoryCommands` | `MAX_HISTORY_COMMANDS` | `12` | 提示词里列出的最近命令条数 |
| `llmPreflight` | `LLM_PREFLIGHT` | `true` | 启动游戏前先检查模型接口 |

例子：

```bash
SHOW_REASONING=1 REASONING_EFFORT=medium THINKING_BUDGET=512 LLM_BASE_URL=http://127.0.0.1:8080/v1 LLM_MODEL=qwen3-0.6b npm run api:play
```

对 Qwen3 本地模型，脚本会通过 `chat_template_kwargs.enable_thinking` 开关思考；对支持 `reasoning_effort` 的接口会同时发送该字段。服务端不接受这些参数时，脚本会自动去掉它们重试。思考链只显示在本机控制台，不会写进游戏记录或上传。

### 稳定性处理

- 429、5xx、网络错误和超时会自动重试；如果服务端返回 `Retry-After`，会按它等待。
- 401/403/404/400/422 视为配置或请求错误，直接停止并提示检查 API 地址、Key、模型名和上下文长度。
- 连续 `maxModelFailures` 次模型失败或拿不到命令后停止，不再无限刷屏。
- `Start-ZorkAI.cmd` 启动前会先用一个很小的请求预检模型接口；不想预检可设置 `LLM_PREFLIGHT=0`。
- 当前画面和工具结果会按字符预算裁剪，避免把过长上下文硬塞给模型。
- 每个回合会把之前的命令和结果作为滚动历史一起发送，模型能记住刚走过的路线和失败命令；可用 `maxHistoryMessages` / `maxHistoryChars` 控制长度。
- `MAX_STEPS` 统计的是真正发给游戏的命令数；模型没返回命令时只增加“尝试”次数，不会增加动作数或游戏步数。
- 如果模型连续输出不产生新游戏文本的命令，脚本会在提示词里警告，连续 6 次后停止，避免空转。

### 为什么不会在固定时刻调用 AI

自动试玩是串行循环，不是定时器：脚本发出命令后，会轮询游戏窗口，等输入框重新可用、画面和步数稳定，才读取 `/state` 并调用下一次模型。`STEP_DELAY_MS` 只是命令完成后的额外停顿，不会在模型还没返回时抢先发下一条。

## 5. 自己看着 AI 玩

如果只想旁观，不想让 AI 在后台偷偷跑：

1. 在**有桌面的机器**上启动游戏窗口，保留窗口可见；
2. 启动 `npm run api:serve`；
3. 自动试玩时加 `SPECTATE=1`。

```bash
cd app
SPECTATE=1 \
STEP_DELAY_MS=1500 \
LLM_BASE_URL=https://api.openai.com/v1 \
LLM_MODEL=gpt-4o-mini \
LLM_API_KEY=你的密钥 \
npm run api:play
```

`SPECTATE=1` 会让脚本把每条命令输入到游戏输入框并回车，所以命令和游戏回复都会显示在游戏窗口的对话区。`STEP_DELAY_MS` 控制每条命令后的停顿，默认 1500 毫秒；想看得更慢可以改成 3000 或 5000。

云端 API 只负责“想下一条命令”，游戏窗口、画面和存档都在本机。命令行模式的 API Key 只放在本机环境变量里；独立控制台使用系统密钥库，不需要发给别人。

> 如果你在云容器或无桌面的 `xvfb` 里启动游戏，本机是看不到窗口的；这种情况需要 VNC/远程桌面，或者直接在本机运行游戏。

## 6. 怎么改提示词

提示词分两层，不要混在一起：

1. **系统提示词**：告诉模型“你是谁、怎么输出、总体策略”。放在 `prompts/zork-player.txt`，也可以在图形控制台的「提示词」卡片里直接编辑；留空时使用内置文件，保存后写入 `ai-config.json` 的 `systemPrompt`。
2. **用户提示词**：脚本每回合自动拼出来，包含当前画面、物品栏、分数和最近命令。不要手工写死。

默认使用 `app/prompts/zork-player.txt`。图形控制台里点「载入内置提示词」可以先看到默认内容，再修改；点「恢复默认」会清空自定义内容。也可以换成自己的文件：

```bash
cd app
SYSTEM_PROMPT_FILE=prompts/my-zork-prompt.txt \
LLM_BASE_URL=https://api.openai.com/v1 \
LLM_MODEL=gpt-4o-mini \
LLM_API_KEY=你的密钥 \
npm run api:play
```

或者直接写在环境变量里：

```bash
SYSTEM_PROMPT='你在玩中文 Zork I。只输出下一条中文命令，不要解释。' \
LLM_BASE_URL=https://api.openai.com/v1 \
LLM_MODEL=gpt-4o-mini \
LLM_API_KEY=你的密钥 \
npm run api:play
```

一个好的 Zork 提示词至少要有四块：

- **角色**：你是 Zork I 中文版玩家，目标是探索、拿宝物、得分。
- **输出格式**：只输出一行中文命令，不要解释、编号、Markdown、引号。
- **策略**：先看房间、拿光源和武器、宝物放回奖杯柜、失败两次就换命令、遇到追问回答具体物品名。
- **禁止项**：不要编造不存在的物品，不要重复最近失败的命令。

如果模型老是聊天不执行，就把“只输出一行命令”放到系统提示词最前面；如果模型重复撞墙，就在系统提示词里加“连续失败两次必须换方向”；如果模型乱拿东西，就加“优先拿宝物、灯、火柴、武器和钥匙”。

## 7. 用途建议

- **解析层回归**：用固定命令列表循环调用 `/command`，检查 `ok`、`command`、`clarify`。
- **LLM 可玩性测试**：让模型从 `/state` 自主决策，记录卡住的位置和重复命令。
- **检查点测试**：用 `/saves` + `/restore` 从地窖、迷宫、盗贼、最终石冢等位置继续。
- **端到端冒烟**：先 `/health`，再 `/command` 发「看」「打开邮箱」「拿传单」「北」，确认状态变化。

## 注意

- API 默认只监听 `127.0.0.1`，不要直接暴露到公网；需要远程访问时请加反向代理和鉴权。
- 这是测试桥接，不是游戏正式网络接口；Electron 调试端口本身也应只在本机开放。
- 模型自动玩不保证通关，尤其是小模型；它更适合发现「命令无法解析」「画面状态异常」「地图/分数不更新」这类问题。
