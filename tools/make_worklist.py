#!/usr/bin/env python3
"""Build translator-friendly CSV batches from the extracted ZIL inventory.

Usage:
    python3 tools/make_worklist.py

Reads:
    docs/translation-inventory.csv
    docs/glossary-starter.csv

Writes:
    translation/README.md
    translation/manifest.json
    translation/p0-01.csv, p1-01.csv, ...
"""

from __future__ import annotations

import argparse
import csv
import hashlib
import json
import re
from collections import defaultdict
from datetime import datetime, timezone
from pathlib import Path

CATEGORY_ORDER = [
    "room",
    "object",
    "parser",
    "main",
    "verb",
    "macro",
    "syntax",
    "dungeon",
    "action",
    "routine",
    "other",
]

FILE_ORDER = [
    "1dungeon.zil",
    "gglobals.zil",
    "gparser.zil",
    "gmain.zil",
    "gmacros.zil",
    "gsyntax.zil",
    "1actions.zil",
    "gverbs.zil",
    "gclock.zil",
]

FIELDS = [
    "id",
    "source",
    "translation",
    "mt_draft",
    "notes",
    "priority",
    "category",
    "contexts",
    "occurrences",
    "char_count",
    "word_count",
    "likely_fragment",
    "suggested_terms",
]


def load_glossary(path: Path):
    if not path.exists():
        return []
    rows = list(csv.DictReader(path.open(encoding="utf-8-sig")))
    terms = []
    for row in rows:
        en = (row.get("en") or "").strip()
        zh = (row.get("zh") or "").strip()
        if not en or not zh or len(en) < 3:
            continue
        terms.append((en, zh))
    # Longest first so "small mailbox" wins over "mailbox".
    terms.sort(key=lambda item: len(item[0]), reverse=True)
    return terms


def suggested_terms(source: str, glossary):
    hits = []
    seen = set()
    for en, zh in glossary:
        if en.lower() in seen:
            continue
        if re.search(r"(?<![A-Za-z])" + re.escape(en) + r"(?![A-Za-z])", source, re.IGNORECASE):
            hits.append(f"{en} → {zh}")
            seen.add(en.lower())
        if len(hits) >= 8:
            break
    return "; ".join(hits)


def looks_like_fragment(source: str, category: str) -> bool:
    # Room/object descriptions are standalone even when they are short noun phrases.
    if category not in ("routine", "verb", "action"):
        return False
    stripped = source.strip()
    if not stripped:
        return False
    if source[:1].isspace() or stripped[:1].islower():
        return True
    if len(stripped) < 30 and not re.search(r"[.!?:\"']$", stripped):
        return True
    if re.search(r"\b(the|a|an|to|of|with|and|or|but|in|on|at|for|from)$", stripped, re.IGNORECASE):
        return True
    return False


def aggregate(rows, glossary):
    groups = {}
    for row in rows:
        key = row["sha1"]
        item = groups.get(key)
        if item is None:
            item = {
                "id": "T" + key[:8],
                "sha1": key,
                "source": row["text"],
                "priority": row["priority"],
                "category": row["category"],
                "first_file": row["file"],
                "first_line": int(row["line"]),
                "contexts": [],
                "occurrences": 0,
                "char_count": int(row["char_count"]),
                "word_count": int(row["word_count"]),
            }
            groups[key] = item
        else:
            # Prefer the longest variant so line breaks are preserved.
            if len(row["text"]) > len(item["source"]):
                item["source"] = row["text"]
        item["occurrences"] += 1
        ctx = (
            f"{row['context_type']}:{row['context_name']}"
            if row["context_type"] and row["context_name"]
            else f"{row['file']}:{row['line']}"
        )
        if ctx not in item["contexts"]:
            item["contexts"].append(ctx)

    for item in groups.values():
        item["likely_fragment"] = "yes" if looks_like_fragment(item["source"], item["category"]) else "no"
        item["suggested_terms"] = suggested_terms(item["source"], glossary)
        item["contexts"] = "; ".join(item["contexts"][:6])
    return list(groups.values())


def sort_key(item):
    priority = 0 if item["priority"] == "P0" else 1
    category = CATEGORY_ORDER.index(item["category"]) if item["category"] in CATEGORY_ORDER else 99
    file_order = FILE_ORDER.index(item["first_file"]) if item["first_file"] in FILE_ORDER else 99
    return (priority, category, file_order, item["first_line"])


def split_batches(items, max_rows=180, max_chars=18000):
    batches = []
    current = []
    chars = 0
    for item in items:
        if current and (len(current) >= max_rows or chars + item["char_count"] > max_chars):
            batches.append(current)
            current = []
            chars = 0
        current.append(item)
        chars += item["char_count"]
    if current:
        batches.append(current)
    return batches


def write_batch(path: Path, items):
    with path.open("w", encoding="utf-8-sig", newline="") as fh:
        writer = csv.DictWriter(fh, fieldnames=FIELDS, lineterminator="\n")
        writer.writeheader()
        for item in items:
            writer.writerow(
                {
                    "id": item["id"],
                    "source": item["source"],
                    "translation": "",
                    "mt_draft": "",
                    "notes": "",
                    "priority": item["priority"],
                    "category": item["category"],
                    "contexts": item["contexts"],
                    "occurrences": item["occurrences"],
                    "char_count": item["char_count"],
                    "word_count": item["word_count"],
                    "likely_fragment": item["likely_fragment"],
                    "suggested_terms": item["suggested_terms"],
                }
            )


def sha256(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def readme_text(batches, total_rows, total_chars, total_words):
    lines = []
    lines.append("# Zork I 中文翻译工作区")
    lines.append("")
    lines.append("本目录是给译者使用的 CSV 批次。每行一条待翻译文本；同一句话只出现一次，")
    lines.append("`occurrences` 表示它在源码中出现的次数，译文会被复用到所有出现位置。")
    lines.append("")
    lines.append(f"- 去重后待翻译：**{total_rows}** 条")
    lines.append(f"- 英文词数：**{total_words:,}**")
    lines.append(f"- 字符数：**{total_chars:,}**")
    lines.append("")
    lines.append("## 怎么填")
    lines.append("")
    lines.append("1. 用 Excel、LibreOffice Calc 或 Numbers 打开批次 CSV。")
    lines.append("2. **不要修改** `id`、`source`、`priority`、`contexts` 等元数据列。")
    lines.append("3. 在 `translation` 列填写中文译文。")
    lines.append("4. 如果使用了机翻，可把机翻结果放在 `mt_draft`，最终译文仍填在 `translation`。")
    lines.append("5. `notes` 可以写上下文说明、疑问或需要统一术语的地方。")
    lines.append("6. 保存为 **UTF-8 CSV**，保持原文件名和列顺序。")
    lines.append("")
    lines.append("## 列说明")
    lines.append("")
    lines.append("| 列 | 说明 |")
    lines.append("|---|---|")
    lines.append("| `id` | 稳定 ID，用于校验和翻译记忆 |")
    lines.append("| `source` | 英文原文，**不要改** |")
    lines.append("| `translation` | 中文译文，**要填** |")
    lines.append("| `mt_draft` | 可选的机翻草稿 |")
    lines.append("| `notes` | 译注/疑问 |")
    lines.append("| `priority` | P0 核心可见文本，P1 动作/谜题文本 |")
    lines.append("| `category` | room/object/parser/routine 等 |")
    lines.append("| `contexts` | 出现的房间、物品或例程，翻译时的重要上下文 |")
    lines.append("| `occurrences` | 在源码中出现的次数 |")
    lines.append("| `likely_fragment` | `yes` 表示可能是拼接片段，翻译时注意不要补全成完整句子 |")
    lines.append("| `suggested_terms` | 根据术语表自动匹配的参考译名 |")
    lines.append("")
    lines.append("## 翻译风格")
    lines.append("")
    lines.append("- 第二人称、现在时、简洁、冷幽默；保留 Infocom 的干巴巴语气。")
    lines.append("- 不添加原文没有的解释、提示或情绪。")
    lines.append("- 房间描述先整体后细节；动作反馈尽量短。")
    lines.append("- 标点用中文全角；`Zork`、`Frobozz`、`Zorkmid`、`Grue` 等专有名词统一。")
    lines.append("- `likely_fragment=yes` 的条目往往是 `TELL` 拼接的一部分，译文要能自然接在前后文之间。")
    lines.append("- 保留原文的换行位置；如果译文需要调整断行，请在 `notes` 说明。")
    lines.append("")
    lines.append("## 术语")
    lines.append("")
    lines.append("参考 `docs/glossary-starter.csv`。如果发现术语表需要增补，直接在 `notes` 里写建议，")
    lines.append("或在返回时附一个补充术语表。")
    lines.append("")
    lines.append("## 批次")
    lines.append("")
    lines.append("| 文件 | 优先级 | 条数 | 字符数 | 英文词数 |")
    lines.append("|---|---:|---:|---:|---:|")
    for batch in batches:
        lines.append(
            f"| `{batch['file']}` | {batch['priority']} | {batch['rows']} | "
            f"{batch['chars']:,} | {batch['words']:,} |"
        )
    lines.append("")
    lines.append("## 校验与生成翻译记忆")
    lines.append("")
    lines.append("翻译完成后，把整个 `translation/` 目录交回，然后运行：")
    lines.append("")
    lines.append("```sh")
    lines.append("python3 tools/validate_translation.py")
    lines.append("```")
    lines.append("")
    lines.append("脚本会检查缺失、重复 ID、术语不一致、占位符丢失等问题，并生成：")
    lines.append("")
    lines.append("- `translation/tm.json`：桌面应用直接加载的翻译记忆")
    lines.append("- `translation/tm.csv`：人工审校用的合并表")
    lines.append("")
    lines.append("## 可选：本地模型机翻草稿")
    lines.append("")
    lines.append("如果你有本地 OpenAI 兼容服务（Ollama、llama.cpp server 等），可以先用：")
    lines.append("")
    lines.append("```sh")
    lines.append("python3 tools/mt_draft.py --base-url http://127.0.0.1:11434/v1 --model qwen2.5:7b-instruct")
    lines.append("```")
    lines.append("")
    lines.append("它只填 `mt_draft`，不会覆盖 `translation`。")
    lines.append("")
    return "\n".join(lines)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--root", default=".")
    parser.add_argument("--out", default="translation")
    parser.add_argument("--max-rows", type=int, default=180)
    parser.add_argument("--max-chars", type=int, default=18000)
    args = parser.parse_args()

    root = Path(args.root).resolve()
    out_dir = root / args.out
    out_dir.mkdir(parents=True, exist_ok=True)

    inventory = list(
        csv.DictReader((root / "docs" / "translation-inventory.csv").open(encoding="utf-8"))
    )
    rows = [
        row
        for row in inventory
        if row["build_artifact"] == "False" and row["normalized"] and row["priority"] in ("P0", "P1")
    ]
    glossary = load_glossary(root / "docs" / "glossary-starter.csv")
    items = sorted(aggregate(rows, glossary), key=sort_key)

    batches_meta = []
    for priority in ("P0", "P1"):
        selected = [item for item in items if item["priority"] == priority]
        batches = split_batches(selected, args.max_rows, args.max_chars)
        for index, batch in enumerate(batches, start=1):
            filename = f"{priority.lower()}-{index:02d}.csv"
            path = out_dir / filename
            write_batch(path, batch)
            batches_meta.append(
                {
                    "file": filename,
                    "priority": priority,
                    "rows": len(batch),
                    "chars": sum(item["char_count"] for item in batch),
                    "words": sum(item["word_count"] for item in batch),
                    "sha256": sha256(path),
                }
            )

    total_rows = sum(batch["rows"] for batch in batches_meta)
    total_chars = sum(batch["chars"] for batch in batches_meta)
    total_words = sum(batch["words"] for batch in batches_meta)

    manifest = {
        "generated": datetime.now(timezone.utc).isoformat(),
        "total_rows": total_rows,
        "total_chars": total_chars,
        "total_words": total_words,
        "batches": batches_meta,
    }
    (out_dir / "manifest.json").write_text(
        json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8"
    )
    (out_dir / "README.md").write_text(
        readme_text(batches_meta, total_rows, total_chars, total_words), encoding="utf-8"
    )

    print(f"Wrote {out_dir}/README.md and {len(batches_meta)} batches")
    print(f"Rows: {total_rows}, chars: {total_chars}, words: {total_words}")
    for batch in batches_meta:
        print(f"  {batch['file']}: {batch['rows']} rows, {batch['chars']} chars")


if __name__ == "__main__":
    main()
