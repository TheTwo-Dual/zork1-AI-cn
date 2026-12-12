# Zork I 中文翻译工作区

本目录是给译者使用的 CSV 批次。每行一条待翻译文本；同一句话只出现一次，
`occurrences` 表示它在源码中出现的次数，译文会被复用到所有出现位置。

- 去重后待翻译：**1668** 条
- 英文词数：**14,370**
- 字符数：**77,398**

## 怎么填

1. 用 Excel、LibreOffice Calc 或 Numbers 打开批次 CSV。
2. **不要修改** `id`、`source`、`priority`、`contexts` 等元数据列。
3. 在 `translation` 列填写中文译文。
4. 如果使用了机翻，可把机翻结果放在 `mt_draft`，最终译文仍填在 `translation`。
5. `notes` 可以写上下文说明、疑问或需要统一术语的地方。
6. 保存为 **UTF-8 CSV**，保持原文件名和列顺序。

## 列说明

| 列 | 说明 |
|---|---|
| `id` | 稳定 ID，用于校验和翻译记忆 |
| `source` | 英文原文，**不要改** |
| `translation` | 中文译文，**要填** |
| `mt_draft` | 可选的机翻草稿 |
| `notes` | 译注/疑问 |
| `priority` | P0 核心可见文本，P1 动作/谜题文本 |
| `category` | room/object/parser/routine 等 |
| `contexts` | 出现的房间、物品或例程，翻译时的重要上下文 |
| `occurrences` | 在源码中出现的次数 |
| `likely_fragment` | `yes` 表示可能是拼接片段，翻译时注意不要补全成完整句子 |
| `suggested_terms` | 根据术语表自动匹配的参考译名 |

## 翻译风格

- 第二人称、现在时、简洁、冷幽默；保留 Infocom 的干巴巴语气。
- 不添加原文没有的解释、提示或情绪。
- 房间描述先整体后细节；动作反馈尽量短。
- 标点用中文全角；`Zork`、`Frobozz`、`Zorkmid`、`Grue` 等专有名词统一。
- `likely_fragment=yes` 的条目往往是 `TELL` 拼接的一部分，译文要能自然接在前后文之间。
- 保留原文的换行位置；如果译文需要调整断行，请在 `notes` 说明。

## 术语

参考 `docs/glossary-starter.csv`。如果发现术语表需要增补，直接在 `notes` 里写建议，
或在返回时附一个补充术语表。

## 批次

| 文件 | 优先级 | 条数 | 字符数 | 英文词数 |
|---|---:|---:|---:|---:|
| `p0-01.csv` | P0 | 180 | 11,513 | 2,176 |
| `p0-02.csv` | P0 | 180 | 8,759 | 1,578 |
| `p0-03.csv` | P0 | 87 | 2,893 | 499 |
| `p1-01.csv` | P1 | 180 | 6,029 | 1,151 |
| `p1-02.csv` | P1 | 180 | 12,448 | 2,319 |
| `p1-03.csv` | P1 | 180 | 12,471 | 2,316 |
| `p1-04.csv` | P1 | 180 | 7,876 | 1,464 |
| `p1-05.csv` | P1 | 180 | 7,159 | 1,296 |
| `p1-06.csv` | P1 | 180 | 4,436 | 866 |
| `p1-07.csv` | P1 | 141 | 3,814 | 705 |

## 引擎生成文本

`runtime.csv` 放**不在 ZIL 字符串清单里、由游戏引擎自动生成**的文本，例如
“There is a small mailbox here.”。它不参与 1668 条的统计，但会被校验工具合并进
`tm.json`，桌面版可以正常显示中文。

格式：`id,source,translation,notes`，`id` 以 `R` 开头，不能与批次 ID 重复。

## 内部字符串

`p0-03.csv` 里有一部分 `gparser.zil` / `gmacros.zil` 的内部标识符和代码注释
（如 `ARGS`、`AUX`、`CRLF`、`DESC`），不会出现在游戏输出中，因此保留英文，
不进入玩家可见文本的翻译范围。玩家可见的对象描述和解析器提示已经翻译。

## 校验与生成翻译记忆

翻译完成后，把整个 `translation/` 目录交回，然后运行：

```sh
python3 tools/validate_translation.py
```

脚本会检查缺失、重复 ID、术语不一致、占位符丢失等问题，并生成：

- `translation/tm.json`：桌面应用直接加载的翻译记忆
- `translation/tm.csv`：人工审校用的合并表

## 可选：本地模型机翻草稿

如果你有本地 OpenAI 兼容服务（Ollama、llama.cpp server 等），可以先用：

```sh
python3 tools/mt_draft.py --base-url http://127.0.0.1:11434/v1 --model qwen2.5:7b-instruct
```

它只填 `mt_draft`，不会覆盖 `translation`。
