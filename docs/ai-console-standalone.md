# 独立 AI 控制台架构与维护

本文说明 `Zork AI 控制台` 独立应用的结构、启动链、配置和排查方式。它是 `v3.0.1.0` 之后的维护入口。

## 目标

- 独立 Electron 桌面应用，有自己的窗口、任务栏图标和安装包。
- 不通过浏览器打开，不需要地址栏。
- 不要求先启动游戏；控制台可以自己启动游戏。
- 游戏顶栏不提供「AI」按钮；用户从开始菜单、桌面快捷方式或 `Start-ZorkAI-UI.cmd` 启动控制台。

## 进程结构

```text
Zork AI 控制台 (Electron main, ai-console-app/main.js)
  └─ ai-ui.mjs (Electron Run-As-Node, HTTP 127.0.0.1:8790)
       ├─ 控制台页面 (BrowserWindow 加载本地 HTTP 页面)
       └─ start-ai.mjs
            ├─ 游戏 exe --remote-debugging-port=9222
            ├─ api-play.mjs (HTTP 127.0.0.1:8787)
            └─ llm-play.mjs (OpenAI 兼容 API 客户端)
```

关键点：

- `ai-console-app/main.js` 只负责 Electron 窗口、单实例、启动/停止 `ai-ui.mjs`。
- `ai-ui.mjs` 提供控制台页面、配置、SSE 日志和开始/停止接口。
- `start-ai.mjs` 负责模型预检、启动游戏、等待 CDP、启动 API 桥和 AI 播放器。
- `api-play.mjs` 通过 CDP 操作游戏页面，暴露 `/state`、`/command` 等接口。
- `llm-play.mjs` 读取画面、拼上下文、调用模型、把中文命令送回游戏。

## 关键文件

| 文件 | 作用 |
| --- | --- |
| `ai-console-app/main.js` | 独立应用主进程；窗口、单实例、服务生命周期、图标 |
| `ai-console-app/package.json` | Electron/electron-builder 配置、产物名、extraResources |
| `app/scripts/ai-ui.mjs` | 控制台 HTTP 服务、配置读写、SSE、启动/停止 |
| `app/scripts/ai-ui.html`、`ai-ui.js` | 控制台页面和前端交互 |
| `app/scripts/ai-config.mjs` | 配置默认值、读写、游戏路径探测 |
| `app/scripts/start-ai.mjs` | 启动编排和模型预检 |
| `app/scripts/api-play.mjs` | 游戏 CDP → HTTP API 桥 |
| `app/scripts/llm-play.mjs` | AI 试玩循环、工具调用、上下文和重试 |
| `app/prompts/zork-player.txt` | 默认系统提示词 |

## 启动流程

1. `main.js` 获取单实例锁；重复启动只聚焦已有窗口。
2. `startServer()` 以 `ELECTRON_RUN_AS_NODE=1` 启动 `ai-ui.mjs`。
3. `ai-ui.mjs` 绑定 `127.0.0.1:8790`；端口占用时尝试 8791、8792……；每次启动生成随机 token，主进程加载带 `#token=` 的页面。
4. 主进程从 stdout 解析 `Zork AI 控制台：http://...`，用 `BrowserWindow.loadURL()` 加载页面。
5. 页面读取 `/api/config`，显示参数、探测到的游戏路径和日志。
6. 用户点开始后，`/api/start` 保存配置并启动 `start-ai.mjs`。
7. `start-ai.mjs` 预检模型；必要时启动游戏和 API 桥；最后启动 `llm-play.mjs`。
8. 停止 AI 时，`ai-ui.mjs` 终止 `start-ai` 进程组；游戏窗口按设计保持打开。

## 配置字段

独立控制台配置写入独立应用的 `userData/ai-config.json`；API Key 单独加密写入 `userData/ai-secrets.json`。主要字段：

| 字段 | 默认值 | 说明 |
| --- | --- | --- |
| `gameExe` | 空 | 游戏可执行文件路径；空时自动探测 |
| `llmBaseUrl` | `https://api.openai.com/v1` | OpenAI 兼容 API 地址 |
| `llmModel` | `gpt-4o-mini` | 模型名 |
| `llmApiKey` | 空 | API Key；不写入 `ai-config.json`，由独立控制台保存到系统密钥库；界面留空表示保持已保存值 |
| `systemPrompt` | 空 | 空时使用内置 `prompts/zork-player.txt` |
| `spectate` | `true` | 命令是否逐条显示在游戏窗口 |
| `stepDelayMs` | `2000` | 每条命令后的等待 |
| `maxSteps` | `200` | 最大动作数 |
| `goalScore` | `350` | 达到分数后停止 |
| `enableTools` | `true` | 允许 `view_map` / `view_inventory` |
| `showReasoning` | `true` | 显示思考链 |
| `reasoningEffort` | `off` | `off` / `low` / `medium` / `high` |
| `thinkingBudget` | `0` | 可选思考预算 |
| `maxTokens` | `0` | 0 表示使用播放器默认值 |
| `llmTimeoutMs` | `120000` | 单次模型请求超时 |
| `llmRetries` | `2` | 429/5xx/网络错误重试次数 |
| `maxModelFailures` | `5` | 连续失败上限 |
| `maxStateChars` | `4000` | 当前画面字符预算 |
| `maxToolChars` | `3000` | 工具结果字符预算 |
| `maxHistoryMessages` | `12` | 滚动历史消息数 |
| `maxHistoryChars` | `6000` | 滚动历史字符预算 |
| `maxHistoryCommands` | `12` | 最近命令条数 |
| `llmPreflight` | `true` | 启动前预检模型接口 |
| `cdpPort` | `9222` | 游戏调试端口 |
| `apiPort` | `8787` | 游戏 API 端口 |

## HTTP 接口

所有 `/api/*` 接口都要求本次启动生成的 token：请求头 `Authorization: Bearer <token>`，或查询参数 `?token=<token>`（SSE 用查询参数）。token 在启动 URL 的 `#token=` 片段中，每次启动随机生成；`/`、`/ai-ui.js` 和 `/health` 不返回敏感信息，保持公开。

`ai-ui.mjs`：

| 方法 | 路径 | 作用 |
| --- | --- | --- |
| GET | `/` | 控制台页面 |
| GET | `/health` | 服务健康状态 |
| GET | `/api/config` | 配置（`llmApiKey` 已脱敏）、`hasApiKey`、配置路径、自动探测游戏、日志 |
| POST | `/api/config` | 保存配置 |
| GET | `/api/prompt` | 读取内置提示词 |
| POST | `/api/start` | 保存配置并启动 AI |
| POST | `/api/stop` | 停止 AI |
| GET | `/api/events` | SSE 日志和状态 |
| POST | `/api/open-window` | 开发模式打开浏览器窗口；打包版返回 `opened: false` |

`api-play.mjs`：

| 方法 | 路径 | 作用 |
| --- | --- | --- |
| GET | `/health` | 游戏状态摘要 |
| GET | `/state` | 完整游戏状态 |
| GET | `/map` | 文字地图 |
| GET | `/inventory` | 物品栏 |
| GET | `/saves` | 存档列表 |
| POST | `/say` | 通过游戏输入框输入命令 |
| POST | `/command` | 通过游戏 API 执行命令 |
| POST | `/restart` | 重新开始 |
| POST | `/restore` | 读档 |

## 游戏路径探测

按以下顺序尝试：

1. 用户显式填写的 `gameExe`。
2. 启动器注入的 `GAME_EXE`（仅在没有显式路径时作为兜底）。
3. 当前目录、上级目录、`win-unpacked/`、`linux-unpacked/`。
4. 独立控制台可执行文件所在目录，以及 AppImage 的 `APPIMAGE` 所在目录。
5. `Zork-I-CN-*-Windows-x64-Portable` 目录。
6. `Zork-I-CN-*-Windows-x64-Portable.exe` 单文件。
7. `Zork-I-CN-*.AppImage`。
8. Linux 的 `zork1-cn-desktop`。
9. `%LOCALAPPDATA%\Programs\zork1-cn-desktop` 安装目录。

用户显式路径优先：`ai-ui.mjs` 在启动 `start-ai` 前，如果配置已有 `gameExe`，会从子进程环境删除 `GAME_EXE`。

## 失败排查

| 现象 | 优先检查 |
| --- | --- |
| 控制台窗口空白/启动失败 | 是否缺少 `resources/ai/scripts/ai-ui.mjs`、`ai-ui.html`、`ai-ui.js`；主进程日志 |
| 找不到游戏 | 控制台里的游戏路径；`win-unpacked/` 布局；便携版是否解压完整 |
| 游戏启动后 CDP 超时 | 游戏是否因 root 沙箱退出；`--no-sandbox`；端口 9222 是否被占用 |
| 模型预检失败 | API 地址、Key、模型名；本地服务是否启动；`llmPreflight` 可临时关闭 |
| AI 不动/空步 | 查看日志的「动作/尝试」；模型是否返回命令；连续无文本是否触发停止 |
| 端口被占用 | AI UI 会自动试 8791、8792；游戏 API/CDP 端口可在配置里改 |
| 重复启动 | 独立应用有单实例锁，会聚焦已有窗口 |
| `/api/*` 返回 401 | 从控制台启动并使用带 `#token=` 的地址；不要直接访问裸端口 |
| API Key 没有保存 | 检查系统密钥库；Linux 可设置 `AI_LLM_API_KEY`，或每次在界面重新填写 |

## 安全边界

- AI UI 只绑定 `127.0.0.1`，不是公网服务。
- 每次启动生成随机 token；所有 `/api/*` 都校验 token，未授权请求返回 401。`/api/events` 通过查询参数带 token，静态页面和 `/health` 不返回敏感信息。
- token 放在启动 URL 的 `#token=` 片段中，不会发送给服务器；不要把这个完整 URL 分享给其他人。
- `/api/config` 不再返回 API Key，只返回 `hasApiKey`；前端输入框留空表示保持已保存的 Key。
- 独立控制台的 API Key 由 Electron 主进程用 `safeStorage` 加密后写入 `userData/ai-secrets.json`；`ai-config.json` 不包含 Key。
- 旧版本留在 `ai-config.json` 的明文 Key 会在启动时迁移到密钥库并从配置文件删除；如果系统密钥库不可用，会删除明文并提示重新填写。
- 命令行工具包没有 Electron 主进程时，Key 只从 `AI_LLM_API_KEY` / `LLM_API_KEY` 环境变量或当前会话读取，不落盘。
- Linux 上 `safeStorage` 的后端取决于桌面密钥环；没有可用密钥环时，Key 可能只能保存在当前会话，或需要设置环境变量。
- 不要把 AI UI 端口转发到公网；不要在共享机器上保存高权限云端 Key。
- 打包版设置 `AI_UI_OPEN=0`，不会自动打开浏览器。

## 构建与发布

```bash
cd ai-console-app
npm ci
npm run dist:linux
npx electron-builder --win nsis --publish never \
  --config.artifactName='Zork-AI-Console-v3.0.1.0-Windows-x64-Setup.${ext}'
npx electron-builder --win portable --publish never \
  --config.artifactName='Zork-AI-Console-v3.0.1.0-Windows-x64-Portable.${ext}'
```

Linux 产物默认名由 `ai-console-app/package.json` 的 `linux.artifactName` 决定，为 `Zork-AI-Console-v3.0.1.0-Linux-x64.AppImage`；`desktopName` 和 `linux.syncDesktopName` 用于任务栏图标关联。

`ai-console-app/package.json` 的 `extraResources` 从 `../app/scripts` 和 `../app/prompts` 复制 AI 脚本与提示词；构建前必须保证 `app` 目录完整。

## 冒烟验证

```bash
# Linux 无头启动打包版
xvfb-run -a release/linux-unpacked/zork-ai-console --no-sandbox \
  --user-data-dir=/tmp/zork-ai-console-test \
  --remote-debugging-port=9230 > /tmp/zork-ai-console.log 2>&1 &

curl http://127.0.0.1:8790/health
TOKEN=$(grep -o 'token=[0-9a-f]*' /tmp/zork-ai-console.log | tail -1 | cut -d= -f2)
curl -H "Authorization: Bearer $TOKEN" http://127.0.0.1:8790/api/config
```

期望：`/health` 返回 `{"ok":true,"running":false}`；带 token 的 `/api/config` 返回 `detectedGame` 或空字符串、`hasApiKey` 和脱敏后的配置；不带 token 返回 401；窗口标题为 `Zork AI 控制台`。
