#!/usr/bin/env python3
"""Fill mt_draft columns using a local OpenAI-compatible chat endpoint.

Works with Ollama (/v1), llama.cpp server (/v1), LM Studio, vLLM, etc.
It never overwrites the human `translation` column.

Example:
    python3 tools/mt_draft.py --base-url http://127.0.0.1:11434/v1 \
        --model qwen2.5:7b-instruct --limit 20
"""

from __future__ import annotations

import argparse
import csv
import json
import os
import re
import sys
import urllib.error
import urllib.request
from pathlib import Path

SYSTEM_PROMPT = """你是《Zork I》的资深游戏本地化译者。把英文原文翻译成简体中文。
要求：
1. 第二人称、现在时、简洁、冷幽默，保留 1983 年 Infocom 的干巴巴语气。
2. 不添加原文没有的解释、提示或情绪。
3. 保留换行、数字、专有名词和占位符。
4. 房间名、物品名、NPC 名尽量使用给定的参考术语。
5. 只输出 JSON 数组，不要 Markdown 代码块，不要解释。"""


def build_prompt(rows):
    payload = [
        {
            "id": row["id"],
            "source": row["source"],
            "context": row.get("contexts", ""),
            "terms": row.get("suggested_terms", ""),
        }
        for row in rows
    ]
    return (
        "请翻译下面 JSON 数组中的 source 字段。输出格式："
        '[{"id":"...","translation":"..."}]\n\n'
        + json.dumps(payload, ensure_ascii=False, indent=2)
    )


def post_json(url: str, body: dict, api_key: str | None, timeout: int):
    data = json.dumps(body, ensure_ascii=False).encode("utf-8")
    headers = {"Content-Type": "application/json"}
    if api_key:
        headers["Authorization"] = f"Bearer {api_key}"
    request = urllib.request.Request(url, data=data, headers=headers, method="POST")
    with urllib.request.urlopen(request, timeout=timeout) as response:
        return json.loads(response.read().decode("utf-8"))


def parse_translations(content: str):
    match = re.search(r"\[.*\]", content, re.DOTALL)
    if not match:
        raise ValueError("model response did not contain a JSON array")
    items = json.loads(match.group(0))
    result = {}
    for item in items:
        if isinstance(item, dict) and item.get("id") and item.get("translation"):
            result[str(item["id"])] = str(item["translation"]).strip()
    return result


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--root", default=".")
    parser.add_argument("--base-url", default="http://127.0.0.1:11434/v1")
    parser.add_argument("--model", default="qwen2.5:7b-instruct")
    parser.add_argument("--api-key", default=os.environ.get("OPENAI_API_KEY"))
    parser.add_argument("--batch-size", type=int, default=10)
    parser.add_argument("--limit", type=int, default=0, help="Only process N rows (0 = all)")
    parser.add_argument("--timeout", type=int, default=180)
    parser.add_argument("--dry-run", action="store_true")
    args = parser.parse_args()

    root = Path(args.root).resolve()
    translation_dir = root / "translation"
    manifest_path = translation_dir / "manifest.json"
    if not manifest_path.exists():
        raise SystemExit("translation/manifest.json not found; run tools/make_worklist.py first")
    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))

    url = args.base_url.rstrip("/") + "/chat/completions"
    processed = 0
    filled = 0
    for batch in manifest["batches"]:
        path = translation_dir / batch["file"]
        rows = list(csv.DictReader(path.open(encoding="utf-8-sig")))
        pending = [row for row in rows if not (row.get("mt_draft") or "").strip()]
        if args.limit:
            pending = pending[: max(0, args.limit - processed)]
        if not pending:
            continue

        for start in range(0, len(pending), args.batch_size):
            chunk = pending[start : start + args.batch_size]
            prompt = build_prompt(chunk)
            body = {
                "model": args.model,
                "messages": [
                    {"role": "system", "content": SYSTEM_PROMPT},
                    {"role": "user", "content": prompt},
                ],
                "temperature": 0.2,
                "max_tokens": 4096,
            }
            if args.dry_run:
                print(f"DRY RUN {batch['file']} rows {start + 1}-{start + len(chunk)}")
                print(prompt[:2000])
                return
            try:
                response = post_json(url, body, args.api_key, args.timeout)
                content = response["choices"][0]["message"]["content"]
                translations = parse_translations(content)
            except urllib.error.URLError as exc:
                raise SystemExit(
                    f"Cannot reach {url}: {exc}\n"
                    "Start Ollama or llama.cpp server first, or pass --base-url."
                )
            except Exception as exc:
                print(f"WARN {batch['file']} rows {start + 1}-{start + len(chunk)}: {exc}", file=sys.stderr)
                continue

            for row in chunk:
                if row["id"] in translations:
                    row["mt_draft"] = translations[row["id"]]
                    filled += 1
            processed += len(chunk)
            print(f"{batch['file']}: {min(start + len(chunk), len(pending))}/{len(pending)}")

        with path.open("w", encoding="utf-8-sig", newline="") as fh:
            writer = csv.DictWriter(fh, fieldnames=list(rows[0].keys()), lineterminator="\n")
            writer.writeheader()
            writer.writerows(rows)
        if args.limit and processed >= args.limit:
            break

    print(f"Filled {filled} mt_draft rows")


if __name__ == "__main__":
    main()
