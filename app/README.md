# Zork I 中文版 · 桌面应用

这是《Zork I》的离线中文桌面版，使用 Electron + React 构建，内置 Z-machine 解释器（`ifvms` + `glkote-term`）。游戏本体和翻译数据都在本地，不依赖网络。

## 直接运行

Linux 发行包：

```bash
chmod +x Zork-I-CN-0.1.0.AppImage
./Zork-I-CN-0.1.0.AppImage
```

> 在容器/CI 中以 root 运行时，Electron 可能要求加 `--no-sandbox`。普通桌面用户不需要。
> 如果系统没有 FUSE，运行 `./Zork-I-CN-0.1.0.AppImage --appimage-extract-and-run`。

## 功能

- 中文自然语言输入：例如「看看邮箱」「往北走」「拿灯笼」「用剑砍巨魔」。
- 规则映射兜底：没有本地模型时也能玩；界面会提示「本地模型未连接，已使用规则映射。」
- 本地模型增强：兼容 Ollama、llama.cpp server、LM Studio 等 OpenAI 兼容接口；完全离线。
- 翻译记忆：优先使用 `tm.json`；可切换「翻译记忆 + 本地模型」对未翻译文本做机翻。
- 英文原文对照：设置里可开启「同时显示英文原文」。
- 游戏内「新游戏」：自动确认 Zork 的重开提示，不需要手动输入 `yes`。
- 存档/读档：使用系统文件对话框，存档文件由游戏自己写入。
- 内置中文字体：Noto Sans SC / Noto Serif SC，Linux 上不装中文字体也不会出现方框。

## 本地模型（可选）

应用默认连接 `http://127.0.0.1:11434/v1`，模型名 `qwen2.5:7b-instruct`。用 Ollama 的示例：

```bash
ollama serve
ollama pull qwen2.5:7b-instruct
```

然后在应用「设置」里确认地址和模型名，点「测试连接」。

llama.cpp server 示例：

```bash
llama-server -m Qwen2.5-7B-Instruct-Q4_K_M.gguf --port 8080 --host 127.0.0.1
```

设置里把地址改成 `http://127.0.0.1:8080/v1`，模型名填实际名称即可。

模型不可用时应用不会卡死：命令会退回规则映射，未翻译文本显示英文原文。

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
npm run build        # 只编译，不打包
npm run dist:linux   # 生成 AppImage
```

测试脚本：

```bash
npm run test:session
npm run test:translation
npm run test:restart
```

## 目录

```
app/
  electron/          主进程：游戏会话、LLM、翻译、配置、存档对话框
  src/               渲染进程：React UI
  src/assets/        内置中文字体（WOFF2 子集）
  resources/         应用图标、字体许可
  scripts/           无头测试脚本
  release/           打包产物
```

## 说明

- 本应用是《Zork I》的玩家自制中文化前端。Zork I 的版权归 Activision/Infocom 所有；请仅在合法拥有的副本上使用。
- 翻译数据采用人工审校流程：机翻只作为「翻译记忆 + 本地模型」模式下的兜底，不会覆盖人工译文。
- 0.1.0 是首个桌面版；翻译记忆为空时界面会显示英文原文和「未翻译」标记，这是预期行为。
