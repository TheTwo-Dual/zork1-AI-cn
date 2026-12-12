#!/usr/bin/env python3
"""Extract string literals from the ZIL sources for localization planning.

Usage:
    python3 tools/extract_strings.py [--root .] [--out docs]

Outputs:
    docs/translation-inventory.csv
    docs/translation-inventory.json
    docs/translation-inventory.md
"""

from __future__ import annotations

import argparse
import csv
import hashlib
import json
import re
import subprocess
from collections import Counter, defaultdict
from pathlib import Path

ZIL_FILES = [
    "zork1.zil",
    "gmacros.zil",
    "gsyntax.zil",
    "1dungeon.zil",
    "gglobals.zil",
    "gclock.zil",
    "gmain.zil",
    "gparser.zil",
    "gverbs.zil",
    "1actions.zil",
]

BUILD_PREFIXES = (
    "subtitle ",
    "renovated ",
    "generic ",
    "frequent-words",
    "(c) copyright",
)


def tokenize(text: str):
    """Yield (kind, value, line) for strings, atoms and form delimiters."""
    i = 0
    n = len(text)
    line = 1
    while i < n:
        c = text[i]
        if c == "\n":
            line += 1
            i += 1
            continue
        if c == ";":
            if i + 1 < n and text[i + 1] == '"':
                # ZIL comment string: ;" ... " (may span lines)
                j = i + 2
                while j < n:
                    if text[j] == "\n":
                        line += 1
                    if text[j] == "\\" and j + 1 < n:
                        j += 2
                        continue
                    if text[j] == '"':
                        j += 1
                        break
                    j += 1
                i = j
                continue
            j = text.find("\n", i)
            if j < 0:
                break
            i = j
            continue
        if c == "\\" and i + 1 < n:
            # Escaped punctuation outside a string, e.g. the buzz words \. \, \"
            yield ("atom", text[i : i + 2], line)
            i += 2
            continue
        if c == "!" and i + 1 < n and text[i + 1] == '"':
            # ZIL character escape for a literal quote, e.g. <STRING !\" ...>
            yield ("atom", text[i : i + 2], line)
            i += 2
            continue
        if c == '"':
            start_line = line
            j = i + 1
            buf = []
            while j < n:
                d = text[j]
                if d == "\\" and j + 1 < n:
                    buf.append(text[j : j + 2])
                    if text[j + 1] == "\n":
                        line += 1
                    j += 2
                    continue
                if d == '"':
                    j += 1
                    break
                if d == "\n":
                    line += 1
                buf.append(d)
                j += 1
            yield ("string", "".join(buf), start_line)
            i = j
            continue
        if c in "<(":
            yield ("open", c, line)
            i += 1
            continue
        if c in ">)":
            yield ("close", c, line)
            i += 1
            continue
        if c.isspace():
            i += 1
            continue
        j = i
        while j < n and text[j] not in '<>()";\\' and not text[j].isspace():
            if text[j] == "!" and j + 1 < n and text[j + 1] == '"':
                break
            j += 1
        if j == i:
            j += 1
        yield ("atom", text[i:j], line)
        i = j


def decode_zil(text: str) -> str:
    out = []
    i = 0
    while i < len(text):
        c = text[i]
        if c == "\\" and i + 1 < len(text):
            nxt = text[i + 1]
            if nxt in ('"', "\\"):
                out.append(nxt)
            elif nxt == "n":
                out.append("\n")
            else:
                out.append(nxt)
            i += 2
            continue
        if c == "|":
            out.append("\n")
        else:
            out.append(c)
        i += 1
    return "".join(out)


def normalize(text: str) -> str:
    return re.sub(r"\s+", " ", text).strip()


def is_build_artifact(text: str, path: str) -> bool:
    if path == "zork1.zil":
        return True
    low = normalize(text).lower()
    if low.startswith(BUILD_PREFIXES):
        return True
    if low in ("fights",) or low.startswith("messages for "):
        return True
    if re.match(r"^(?:zork1|1dungeon|1actions|gmacros|gsyntax|gglobals|gclock|gmain|gparser|gverbs) for\b", low):
        return True
    return False


def classify(path: str, context_type: str | None) -> str:
    if context_type:
        return context_type
    if path in ("1dungeon.zil", "gglobals.zil"):
        return "dungeon"
    if path == "1actions.zil":
        return "action"
    if path == "gverbs.zil":
        return "verb"
    if path == "gparser.zil":
        return "parser"
    if path == "gmain.zil":
        return "main"
    if path == "gclock.zil":
        return "clock"
    if path == "gmacros.zil":
        return "macro"
    if path == "gsyntax.zil":
        return "syntax"
    return "other"


def priority(category: str, build_artifact: bool) -> str:
    if build_artifact:
        return "-"
    if category in ("room", "object", "parser", "main", "verb", "macro", "syntax", "dungeon"):
        return "P0"
    return "P1"


def extract_file(path: Path):
    text = path.read_text(encoding="latin-1")
    frames = []
    rows = []
    for kind, value, line in tokenize(text):
        if kind == "open":
            frames.append({"head": None, "name": None, "seen": 0})
            continue
        if kind == "close":
            if frames:
                frames.pop()
            continue
        if frames:
            frame = frames[-1]
            frame["seen"] += 1
            if frame["seen"] == 1:
                frame["head"] = value
            elif frame["seen"] == 2 and frame["head"] in ("ROOM", "OBJECT", "ROUTINE"):
                frame["name"] = value
        if kind != "string":
            continue
        context_type = None
        context_name = None
        for frame in reversed(frames):
            if frame["name"]:
                context_type = str(frame["head"]).lower()
                context_name = frame["name"]
                break
        decoded = decode_zil(value)
        normalized = normalize(decoded)
        category = classify(path.name, context_type)
        build_artifact = is_build_artifact(decoded, path.name)
        rows.append(
            {
                "file": path.name,
                "line": line,
                "context_type": context_type or "",
                "context_name": context_name or "",
                "category": category,
                "priority": priority(category, build_artifact) if normalized else "-",
                "text": decoded,
                "normalized": normalized,
                "char_count": len(normalized),
                "word_count": len(normalized.split()),
                "has_linebreak": "\n" in decoded,
                "has_quote": '"' in decoded,
                "build_artifact": build_artifact,
            }
        )
    return rows


def extract_frequent_words(root: Path):
    path = root / "zork1freq.xzap"
    if not path.exists():
        return []
    rows = []
    for line in path.read_text(encoding="latin-1").splitlines():
        m = re.match(r'\s*\.FSTR\s+FSTR\?(\d+)\s*,\s*"(.*)"\s*;\s*(\d+)\s+(\d+)', line)
        if m:
            rows.append(
                {
                    "id": int(m.group(1)),
                    "text": decode_zil(m.group(2)),
                    "uses": int(m.group(3)),
                    "saved_bytes": int(m.group(4)),
                }
            )
    return rows


def git_commit(root: Path) -> str:
    try:
        return subprocess.check_output(
            ["git", "-C", str(root), "rev-parse", "--short", "HEAD"], text=True
        ).strip()
    except Exception:
        return "unknown"


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--root", default=".")
    parser.add_argument("--out", default="docs")
    args = parser.parse_args()

    root = Path(args.root).resolve()
    out_dir = root / args.out
    out_dir.mkdir(parents=True, exist_ok=True)

    rows = []
    for name in ZIL_FILES:
        path = root / name
        if not path.exists():
            continue
        rows.extend(extract_file(path))

    # Stable ids and translation-memory hash.
    for idx, row in enumerate(rows, start=1):
        row["id"] = f"S{idx:04d}"
        row["sha1"] = hashlib.sha1(row["normalized"].encode("utf-8")).hexdigest()[:16]

    counts = Counter(row["normalized"] for row in rows if row["normalized"])
    for row in rows:
        row["duplicate_count"] = counts[row["normalized"]] if row["normalized"] else 0

    translatable = [r for r in rows if not r["build_artifact"] and r["normalized"]]
    unique = {}
    for row in translatable:
        unique.setdefault(row["normalized"], row)

    csv_path = out_dir / "translation-inventory.csv"
    fields = [
        "id",
        "file",
        "line",
        "category",
        "priority",
        "context_type",
        "context_name",
        "char_count",
        "word_count",
        "has_linebreak",
        "has_quote",
        "build_artifact",
        "duplicate_count",
        "sha1",
        "text",
        "normalized",
    ]
    with csv_path.open("w", encoding="utf-8", newline="") as fh:
        writer = csv.DictWriter(fh, fieldnames=fields)
        writer.writeheader()
        writer.writerows(rows)

    frequent = extract_frequent_words(root)

    by_file = defaultdict(lambda: {"all": 0, "translatable": 0, "unique": 0, "chars": 0, "words": 0})
    for row in rows:
        item = by_file[row["file"]]
        item["all"] += 1
        if not row["build_artifact"] and row["normalized"]:
            item["translatable"] += 1
            item["chars"] += row["char_count"]
            item["words"] += row["word_count"]
    for row in translatable:
        if unique.get(row["normalized"], {}).get("id") == row["id"]:
            by_file[row["file"]]["unique"] += 1

    by_category = defaultdict(lambda: {"count": 0, "chars": 0, "words": 0})
    by_priority = defaultdict(lambda: {"count": 0, "chars": 0, "words": 0})
    for row in translatable:
        item = by_category[row["category"]]
        item["count"] += 1
        item["chars"] += row["char_count"]
        item["words"] += row["word_count"]
        pri = by_priority[row["priority"]]
        pri["count"] += 1
        pri["chars"] += row["char_count"]
        pri["words"] += row["word_count"]

    summary = {
        "commit": git_commit(root),
        "all_strings": len(rows),
        "build_artifacts": sum(1 for r in rows if r["build_artifact"]),
        "translatable_occurrences": len(translatable),
        "translatable_unique": len(unique),
        "translatable_chars": sum(r["char_count"] for r in translatable),
        "translatable_words": sum(r["word_count"] for r in translatable),
        "files": dict(by_file),
        "categories": dict(by_category),
        "priorities": dict(by_priority),
        "frequent_words": {
            "count": len(frequent),
            "note": "ZILF 1.10 does not reference .FSTR fragments in generated ZAP; "
            "this table is legacy Infocom optimization data.",
        },
    }

    json_path = out_dir / "translation-inventory.json"
    json_path.write_text(
        json.dumps({"summary": summary, "strings": rows, "frequent_words": frequent}, ensure_ascii=False, indent=2),
        encoding="utf-8",
    )

    longest = sorted(translatable, key=lambda r: r["char_count"], reverse=True)[:15]
    md = []
    md.append("# Zork I 待翻译文本清单")
    md.append("")
    md.append(f"生成自 commit `{summary['commit']}`。")
    md.append("")
    md.append("## 总量")
    md.append("")
    md.append("| 指标 | 数量 |")
    md.append("|---|---:|")
    md.append(f"| 字符串出现次数（含编译期字符串） | {summary['all_strings']} |")
    md.append(f"| 编译期/非玩家可见字符串 | {summary['build_artifacts']} |")
    md.append(f"| 待翻译字符串（出现次数） | {summary['translatable_occurrences']} |")
    md.append(f"| 待翻译字符串（去重后） | {summary['translatable_unique']} |")
    md.append(f"| 待翻译字符数 | {summary['translatable_chars']:,} |")
    md.append(f"| 待翻译英文词数 | {summary['translatable_words']:,} |")
    md.append("")
    md.append("## 按文件")
    md.append("")
    md.append("| 文件 | 全部字符串 | 待翻译 | 去重后 | 字符数 | 英文词数 |")
    md.append("|---|---:|---:|---:|---:|---:|")
    for name in ZIL_FILES:
        if name not in by_file:
            continue
        item = by_file[name]
        md.append(
            f"| `{name}` | {item['all']} | {item['translatable']} | {item['unique']} | "
            f"{item['chars']:,} | {item['words']:,} |"
        )
    md.append("")
    md.append("## 按类别")
    md.append("")
    md.append("| 类别 | 出现次数 | 字符数 | 英文词数 |")
    md.append("|---|---:|---:|---:|")
    for name, item in sorted(by_category.items(), key=lambda kv: kv[1]["chars"], reverse=True):
        md.append(f"| {name} | {item['count']} | {item['chars']:,} | {item['words']:,} |")
    md.append("")
    md.append("## 按优先级")
    md.append("")
    md.append("| 优先级 | 出现次数 | 字符数 | 英文词数 |")
    md.append("|---|---:|---:|---:|")
    for name in ("P0", "P1", "P2"):
        if name in by_priority:
            item = by_priority[name]
            md.append(f"| {name} | {item['count']} | {item['chars']:,} | {item['words']:,} |")
    md.append("")
    md.append("## 最长的 15 条待翻译文本")
    md.append("")
    for row in longest:
        preview = row["normalized"].replace("\n", " / ")
        if len(preview) > 140:
            preview = preview[:137] + "..."
        md.append(f"- `{row['file']}:{row['line']}` ({row['char_count']} 字符): {preview}")
    md.append("")
    md.append("## 高频字符串片段（`zork1freq.xzap`）")
    md.append("")
    md.append(
        f"共 {len(frequent)} 条。它们是 Infocom 原编译器的压缩优化数据，"
        "ZILF 1.10 生成的 ZAP 中未引用这些片段，因此汉化时无需翻译，"
        "可保留或从构建中移除。"
    )
    md.append("")
    md.append("## 完整清单")
    md.append("")
    md.append("逐条文本见 `docs/translation-inventory.csv`；机器可读版本见 `docs/translation-inventory.json`。")
    md.append("")

    md_path = out_dir / "translation-inventory.md"
    md_path.write_text("\n".join(md), encoding="utf-8")

    print(f"Wrote {csv_path}")
    print(f"Wrote {json_path}")
    print(f"Wrote {md_path}")
    print(
        f"Translatable: {len(translatable)} occurrences, {len(unique)} unique, "
        f"{summary['translatable_chars']} chars, {summary['translatable_words']} words"
    )


if __name__ == "__main__":
    main()
