# Zork I Source Code Collection

Zork I is a 1980 interactive fiction game written by Marc Blank, Dave Lebling, Bruce Daniels and Tim Anderson and published by Infocom.

Further information on Zork I:

* [Wikipedia](https://en.wikipedia.org/wiki/Zork_I)
* [The Digital Antiquarian](https://www.filfre.net/2012/01/selling-zork/)
* [The Interactive Fiction Database](https://ifdb.tads.org/viewgame?id=0dbnusxunq7fw5ro)
* [The Infocom Gallery](http://gallery.guetech.org/zork1/zork1.html)
* [IFWiki](http://www.ifwiki.org/index.php/Zork_I)

__What is this Repository?__

This repository is a directory of source code for the Infocom game "Zork I", including a variety of files both used and discarded in the production of the game. It is written in ZIL (Zork Implementation Language), a refactoring of MDL (Muddle), itself a dialect of LISP created by MIT students and staff.

The source code was contributed anonymously and represents a snapshot of the Infocom development system at time of shutdown - there is no remaining way to compare it against any official version as of this writing, and so it should be considered canonical, but not necessarily the exact source code arrangement for production.

__Basic Information on the Contents of This Repository__

It is mostly important to note that there is currently no known way to compile the source code in this repository into a final "Z-machine Interpreter Program" (ZIP) file using an official Infocom-built compiler. There is a user-maintained compiler named [ZILF](http://zilf.io) that has been shown to successfully compile these .ZIL files with minor issues. There are .ZIP files in some of the Infocom Source Code repositories but they were there as of final spin-down of the Infocom Drive and the means to create them is currently lost.

Throughout its history, Infocom used a TOPS20 mainframe with a compiler (ZILCH) to create and edit language files - this repository is a mirror of the source code directory archive of Infocom but could represent years of difference from what was originally released.

In general, Infocom games were created by taking previous Infocom source code, copying the directory, and making changes until the game worked the way the current Implementor needed. Structure, therefore, tended to follow from game to game and may or may not accurately reflect the actual function of the code.

There are also multiple versions of the "Z-Machine" and code did change notably between the first years of Infocom and a decade later. Addition of graphics, sound and memory expansion are all slowly implemented over time.

__What is the Purpose of this Repository__

This collection is meant for education, discussion, and historical work, allowing researchers and students to study how code was made for these interactive fiction games and how the system dealt with input and processing.

Researchers are encouraged to share their discoveries about the information in this source code and the history of Infocom and its many innovative employees.

__构建与游玩（中文）__

本仓库已使用开源编译器 [ZILF](https://zilf.io) 1.10 重新编译，可直接生成可游玩的 Z-machine v3 故事文件。

```sh
# 安装 ZILF 1.10+ 后（确保 zilf、zapf 在 PATH 中）
./build.sh
# 输出：dist/zork1-v0.1.0.z3
```

可自定义版本号、release 和 serial：

```sh
VERSION=0.1.0 RELEASE=1 SERIAL=261212 ./build.sh
```

游玩方式：用任意 Z-machine 解释器打开生成的 `.z3` 文件。

* 桌面：Windows Frotz、Gargoyle、Lectrote
* 命令行：`dfrotz dist/zork1-v0.1.0.z3`
* 浏览器：在 <https://iplayif.com/> 中打开该文件

首个可游玩版本为 v0.1.0（游戏内显示 Release 1 / Serial 261212），其逐条命令输出已与仓库内 Infocom 原始 `COMPILED/zork1.z3` 对比一致。

__桌面版（中文，离线）__

`app/` 提供 Electron 桌面应用：中文自然语言输入、本地模型（可选）、翻译记忆、内置中文字体。

```sh
cd app
npm install
npm run dev          # 开发
npm run dist:linux   # 生成 release/Zork-I-CN-v3.0.1.0.AppImage
npm run dist:win     # 生成 Windows NSIS 安装包

cd ../ai-console-app
npm install
npm start            # 开发独立 AI 控制台
npm run dist:win     # 生成独立控制台安装包
```

当前 Release 同时提供 Linux AppImage 和 Windows x64 安装版/便携版：
`Zork-I-CN-v3.0.1.0.exe` 安装后运行；或解压
`Zork-I-CN-v3.0.1.0-Windows-x64-Portable.zip` 后进入 `win-unpacked` 运行 `Zork I 中文版.exe`，
也可以直接运行单文件便携版 `Zork-I-CN-v3.0.1.0-Windows-x64-Portable.exe`。
Windows 包未做代码签名，SmartScreen 可能提示“未知发布者”。

想用 AI 自动试玩，单独下载并安装 `Zork-AI-Console-v3.0.1.0-Windows-x64-Setup.exe`（或解压单文件便携版 `Zork-AI-Console-v3.0.1.0-Windows-x64-Portable.exe`）。这是独立的「Zork AI 控制台」桌面应用，有自己的窗口和任务栏图标，不需要浏览器，也不依赖游戏窗口先启动。

安装后打开控制台，填写游戏 exe 路径和模型配置即可；它会自动启动游戏、连接调试端口并开始 AI 试玩。游戏顶栏不再提供「AI」按钮，请直接启动独立控制台。控制台 API 只监听本机，所有 `/api/*` 需要每次启动的随机 token；API Key 用系统密钥库加密保存。

`Zork-I-CN-v3.0.1.0-AI-tools.zip` 只用于命令行或单独调试：`Start-ZorkAI-UI.cmd` 会优先启动独立控制台；`Start-ZorkAI.cmd` 走命令行。工具包自带 Node 和依赖，不需要单独安装 Node.js。

详见 [app/README.md](app/README.md)。

版本记录：[CHANGELOG.md](CHANGELOG.md)。

用 API/LLM 自动试玩：[docs/api-play.md](docs/api-play.md)。模型支持文字地图/物品栏工具、思考链和滚动上下文；独立控制台可图形化调整参数；外部 API 调用带预检、超时、重试和失败上限。

v2.5.x 阶段任务总结：[docs/v2.5-summary.md](docs/v2.5-summary.md)。

v3.0.1.0 交接与审查：

- [交接文档](docs/v3.0.1.0-handoff.md)
- [代码审查与验收报告](docs/v3.0.1.0-review.md)
- [独立 AI 控制台架构](docs/ai-console-standalone.md)

__汉化与 AI UI 方案（中文）__

* 待翻译文本清单：[docs/translation-inventory.md](docs/translation-inventory.md)
* 翻译工作清单（10 批 CSV，直接填写 `translation` 列）：[translation/README.md](translation/README.md)
* 汉化技术方案（含 AI 自然语言前端与 UI 架构）：[docs/localization-plan.md](docs/localization-plan.md)
* 术语表初始版：[docs/glossary-starter.csv](docs/glossary-starter.csv)
* 解析器词汇表：[docs/vocabulary.csv](docs/vocabulary.csv)

重新生成清单：

```sh
python3 tools/extract_strings.py
python3 tools/extract_vocabulary.py --root . --out docs
```
