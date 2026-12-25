# Zork I 中文版 · 桌面应用

这是《Zork I》的离线中文桌面版，使用 Electron + React 构建，内置 Z-machine 解释器（`ifvms` + `glkote-term`）。游戏本体和翻译数据都在本地，不依赖网络。

## 直接运行

Linux 发行包：

```bash
chmod +x Zork-I-CN-*.AppImage
./Zork-I-CN-*.AppImage
```

Windows x64 发行包：

- `Zork-I-CN-v3.0.1.0.exe`：NSIS 安装版，运行安装程序后从开始菜单启动。
- `Zork-I-CN-v3.0.1.0-Windows-x64-Portable.zip`：解压后进入 `win-unpacked` 运行 `Zork I 中文版.exe`。

Windows 包未做代码签名，SmartScreen 可能提示“未知发布者”。

> 在容器/CI 中以 root 运行时，Electron 可能要求加 `--no-sandbox`。普通桌面用户不需要。
> 如果系统没有 FUSE，运行 `./Zork-I-CN-*.AppImage --appimage-extract-and-run`。

## 功能

- 中文自然语言输入：例如「看看邮箱」「往北走」「拿灯笼」「用剑砍巨魔」「把灯点着」「挥动权杖」「爬上去」。
- 规则映射兜底：没有本地模型时也能玩；方向、上下楼、攀爬、把字句、点灯/熄灯、挥动、给予和否定句由规则层直接处理，界面会提示「模型未连接，已使用规则映射。」
- 本地模型增强：默认使用 Qwen3-0.6B，兼容 llama.cpp、Ollama、LM Studio 等 OpenAI 兼容接口。
- 云端 API：可切换到任意 OpenAI 兼容云端服务；独立控制台的 API Key 由系统密钥库加密保存，不写入 `ai-config.json`。
- 自由对话：可问规则、攻略、背景故事，不会执行游戏命令；输入「自由对话」切换，输入「游戏命令」切回。
- 翻译记忆：优先使用 `tm.json`；可切换「翻译记忆 + 本地模型」对未翻译文本做机翻。
- 英文原文对照：设置里可开启「同时显示英文原文」。
- 游戏内「新游戏」：自动确认 Zork 的重开提示，不需要手动输入 `yes`。
- 纯终端风界面：纯黑白、等宽字体、细线边框，不显示常驻侧栏；顶栏保留紧凑的「地图 / 物品 / 存档 / 读档 / 帮助 / 诊断 / 设置」文字按钮，游戏区只保留文本和输入行；右上角「设置」左侧用太阳/月亮图标切换黑底白字/白底黑字。
- 启动动画：Zo/rk 从两侧飞入拼成 Zork，黑白闪烁后落定为白底黑字，Zork 左移，黑色大剑落下，再浮现「中文重置版」和按键提示。
- 已探索地图：输入「地图」、点击顶栏「地图」或按默认 `Ctrl+M` 打开；画布会自动适配已探索区域，左上角可放大、缩小或复位，内容超出时可拖动查看，地点标签会自动避让，图例说明地点、当前地点、同名地点、通路、受阻、建筑、地形和楼层按钮，建筑用淡墨填充和内外两级线保留内部房间，树林、断崖、水流用简笔画，圆点记录到达地点，点击记录点查看场景描述。地图按上北下南左西右东布局，同一原始房间的不同译名会合并，同名不同地点分别记录；房间以 Z-machine 对象编号识别，迷宫绕路返回不会重复生成地点。地图标题栏的「上」「下」切换总地图楼层，多层建筑旁仍保留楼层按钮；峡谷远眺、岩架在地面层，峡谷底部、彩虹尽头在地下 1 层，因此不会重叠。只绘制横竖道路，不画道路方向箭头；建筑方位记录点位于建筑外沿约 50px 处。Zork 本身支持西南（SW）等斜向方向，斜向通路会记录在场景详情里，但不画斜线。尝试移动被拒绝时，用更小的圆点记录受阻方向和次数；上下方向不显示这种静止记录点。
- 物品栏抽屉：输入「物品栏」、点击顶栏「物品」或按默认 `Ctrl+I` 打开；可查看本地物品描述并刷新。
- 存档槽位：输入「存档」/「读档」、点击顶栏「存档」/「读档」或按默认 `Ctrl+S` / `Ctrl+O` 打开；支持命名、覆盖、读取和删除。
- 命令历史：输入框内用 ↑/↓ 回溯历史命令。
- 新手引导：首次进入时在对话区输出指令指引；输入「新手引导」可再次显示。
- 设置卡片：设置面板分为「基础」「模型」「快捷键」三张卡片。
- 解析诊断：输入「诊断」、点击顶栏「诊断」或按默认 `Ctrl+Shift+D` 打开；显示中文分词、规则解析、最终英文命令、置信度、待补全动作，以及当前上下文中的可见物品、场景事物、随身物品和最近命令。
- 快捷键：默认 `Ctrl/Cmd+M` 地图、`Ctrl/Cmd+I` 物品栏、`Ctrl/Cmd+S` 存档、`Ctrl/Cmd+O` 读档、`Ctrl/Cmd+,` 设置、`Ctrl/Cmd+/` 帮助、`Ctrl/Cmd+Shift+D` 解析诊断、`Esc` 关闭面板；可在「设置 → 快捷键」逐项修改，再次按同一快捷键会关闭对应面板。
- 内置中文字体：Noto Sans SC，Linux 上不装中文字体也不会出现方框。

## 用 API 自动试玩

Windows 下最省事：单独安装 `Zork-AI-Console-v3.0.1.0-Windows-x64-Setup.exe`，打开独立的「Zork AI 控制台」应用。它有独立窗口、独立任务栏图标，不需要浏览器，也不需要先打开游戏。填写游戏 exe 路径和模型配置后，它会自动启动游戏并开始 AI 试玩。

游戏顶栏已移除「AI」按钮；请直接启动独立控制台，或运行 `Zork I 中文版.exe --ai-console`。`Start-ZorkAI-UI.cmd` 同样优先寻找独立控制台；如果只下载了 `Zork-I-CN-v3.0.1.0-AI-tools.zip`，把它放到游戏目录旁边，或直接双击 `Start-ZorkAI.cmd` 走命令行。工具包自带 Node 和依赖，不需要另外安装 Node.js。

也可以从源码手动运行：

```bash
npm install
npm run ai:ui   # 图形控制台
npm run ai      # 命令行
```

开发/测试时可以让脚本或 OpenAI 兼容模型通过本地 HTTP 接口读取画面并发送中文命令：

```bash
# 先带调试端口启动游戏
APPIMAGE_EXTRACT_AND_RUN=1 xvfb-run -a \
  ./release/Zork-I-CN-v3.0.1.0.AppImage --remote-debugging-port=9222

# 再启动桥接服务
npm run api:serve
```

然后访问 `http://127.0.0.1:8787/state`，或用 `POST /command` 发送命令。

自动试玩模型现在带有两个只读工具：`view_map` 查看文字地图，`view_inventory` 查看物品栏。控制台会显示模型思考链；在 `ai-config.json` 里用 `showReasoning` 开关显示，用 `reasoningEffort`（`off` / `low` / `medium` / `high`）调整思考强度。

每回合会保留最近的命令和结果作为滚动历史，默认 `maxHistoryMessages: 12`、`maxHistoryChars: 6000`；当前画面默认 4000 字符，工具结果 3000 字符。独立控制台提供这些参数的图形界面。日志里的“动作”是真正发给游戏的命令数，“尝试”是模型调用次数；模型没返回命令时不会增加动作数。

启动前会先预检模型接口；429、5xx 和网络错误会自动重试，401/403/404/400/422 会直接停止并提示检查配置。命令发出后会等待游戏画面和步数稳定，再调用下一次模型，不会在固定时刻抢跑。

想自己看着 AI 玩，加 `SPECTATE=1` 让命令逐条输入到游戏窗口：

```bash
SPECTATE=1 STEP_DELAY_MS=1500 \
LLM_BASE_URL=https://api.openai.com/v1 \
LLM_MODEL=gpt-4o-mini \
LLM_API_KEY=你的密钥 \
npm run api:play
```

默认提示词在 `prompts/zork-player.txt`；图形控制台的「提示词」卡片可以直接编辑，留空使用内置文件。也可以指定自己的文件：

```bash
SYSTEM_PROMPT_FILE=prompts/my-zork-prompt.txt npm run api:play
```

完整说明见 [docs/api-play.md](../docs/api-play.md)。

## 自然语言理解（Qwen3-0.6B）

命令理解默认走本地 Qwen3-0.6B。推荐用 llama.cpp：

```bash
llama-server -m Qwen3-0.6B-Q4_K_M.gguf --port 8080 --host 127.0.0.1 -c 4096
```

设置里保持：

```text
后端：本地 Qwen3-0.6B
地址：http://127.0.0.1:8080/v1
模型名：qwen3-0.6b
```

也可以用 Ollama：

```bash
ollama serve
ollama pull qwen3:0.6b
```

地址改为 `http://127.0.0.1:11434/v1`，模型名改为 `qwen3:0.6b`。

模型只输出严格 JSON 意图，再转成标准英文命令交给原版 Zork 解析器；解析器本身不改。规则层会先处理高置信度的中文命令，模型不可用时自动退回规则映射，游戏不会卡住。

## 云端 API 与自由对话

设置里可以把「后端」切换为「云端 OpenAI 兼容 API」，填写地址、模型名和 API Key。云端请求会把当前输入和少量游戏上下文发送到所填服务，请自行确认隐私与费用。

「自由对话」是可选功能。启用后右上角出现「自由对话 / 游戏命令」切换按钮；自由对话只聊天、解释规则或给提示，不会执行游戏命令。

## 翻译模型（可选）

翻译兜底仍使用独立的 OpenAI 兼容配置，默认 `http://127.0.0.1:11434/v1`、`qwen2.5:7b-instruct`。它与命令理解模型分开设置，避免 0.6B 模型同时承担翻译。

## 翻译工作流

1. 打开 `translation/` 下的 10 个 CSV（`p0-01.csv` … `p1-07.csv`），只填写 `translation` 列。
2. 校验并生成翻译记忆：

   ```bash
   python3 tools/validate_translation.py --allow-partial
   ```

   正式合入时去掉 `--allow-partial`，确保 1668 条全部完成。

3. 重新构建应用，`translation/tm.json` 会打进安装包：

   ```bash
   cd app
   npm run dist:linux
   ```

翻译规范、术语表和分批说明见 `../translation/README.md` 与 `../docs/localization-plan.md`。

## 开发

```bash
cd app
npm install
npm run dev
```

构建：

```bash
npm run build          # 只编译，不打包
npm run dist:linux     # 生成 AppImage
npm run dist:win       # 生成 Windows NSIS 安装包（有证书环境变量时自动签名）
npm run sign:check     # 检查 Windows 签名证书是否已配置
npm run dist:win:signed # 强制要求证书，缺少时构建前失败
```

Windows 签名需要受信任的 PFX/P12 证书或 Microsoft Trusted Signing，详见 [../docs/code-signing.md](../docs/code-signing.md)。当前公开 Release 仍未签名。

测试脚本：

```bash
npm run check          # tsc + 全部测试 + build
npm run test:session
npm run test:translation
npm run test:restart
npm run test:nlu
npm run test:messages
npm run test:map
npm run test:map-labels
npm run test:commands
npm run test:parser
npm run test:coverage
npm run sbom           # 生成 release/sbom.cdx.json（CycloneDX）
```

CI 和签名工作流模板在 `../docs/ci-workflow.yml`、`../docs/windows-signed-workflow.yml`；复制到 `.github/workflows/` 后启用。

## 目录

```
app/
  electron/          主进程：游戏会话、NLU、翻译、配置、存档槽位
  electron/nlu/      自然语言理解库：规则、Qwen3-0.6B、云端 API、自由对话
  src/               渲染进程：React UI
  src/assets/        内置中文字体（WOFF2 子集）
  resources/         应用图标、字体许可
  scripts/           无头测试脚本
  release/           打包产物
```

## 说明

- 本应用是《Zork I》的玩家自制中文化前端。Zork I 的版权归 Activision/Infocom 所有；请仅在合法拥有的副本上使用。
- 翻译数据采用人工审校流程：机翻只作为「翻译记忆 + 本地模型」模式下的兜底，不会覆盖人工译文。
- 当前桌面版为 3.0.1.0；翻译记忆为空时界面会显示英文原文和「未翻译」标记，这是预期行为。
- 版本记录见 [../CHANGELOG.md](../CHANGELOG.md)。
- 交接与审查：[v3.0.1.0 交接](../docs/v3.0.1.0-handoff.md)、[代码审查](../docs/v3.0.1.0-review.md)、[独立 AI 控制台架构](../docs/ai-console-standalone.md)。
- macOS 构建可运行规则模式和翻译记忆，但未内置 llama.cpp 运行库；导入本地模型时会提示不可用。
- 游戏和独立控制台的 API Key 使用 Electron `safeStorage` 加密；独立控制台写入 `userData/ai-secrets.json`，Linux 上是否使用系统密钥环取决于桌面环境。
- 渲染进程启用 `sandbox`、`contextIsolation`，生产构建带 CSP；外部链接只允许 `http/https`。
- 存档索引带版本号，旧版数组格式会自动读取并在下次写入时迁移。
- 默认在退出时写入「自动存档」槽；可在设置中关闭，自动存档也能像普通存档一样读取。

## 性能取舍

- 内置 Noto Sans SC 约 6.1 MB，保留完整常用汉字，避免自由对话出现缺字；未做字体子集裁剪。
- transcript 最多保留 600 条消息（`src/message-limit.ts`），因此暂不引入虚拟滚动。
- 弹窗组件体积较小，暂未拆分懒加载；优先保持交互即时性。
- 自动更新尚未启用；设置页显示当前版本、发布页链接和退出按钮，签名流程稳定后再评估 `electron-updater`。
