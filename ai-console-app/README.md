# Zork AI 控制台（独立桌面应用）

这是《Zork I 中文版》的独立 AI 自动试玩控制台。它有自己的 Electron 窗口和任务栏图标，不依赖浏览器，也不需要先打开游戏。

## 使用

1. 安装 `Zork-AI-Console-v3.0.1.0-Windows-x64-Setup.exe`，或解压单文件便携版 `Zork-AI-Console-v3.0.1.0-Windows-x64-Portable.exe`。
2. 打开「Zork AI 控制台」。
3. 在界面里填写游戏 exe 路径（通常会自动找到）和 OpenAI 兼容模型配置。
4. 点「开始 AI 试玩」。控制台会自动启动游戏、连接调试端口并开始。

游戏顶栏的「AI」按钮会优先打开独立控制台；没有安装独立控制台时才回退到游戏内置窗口。

## 开发

```bash
npm install
npm start
npm run dist:linux
npm run dist:win
npm run dist:win:portable
```

运行时脚本来自 `../app/scripts`，打包时会复制到 `resources/ai/scripts`。控制台配置保存在 Electron `userData` 目录下的 `ai-config.json`。
