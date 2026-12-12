#!/usr/bin/env python3
"""Validate translator-filled CSV batches and build the translation memory.

Usage:
    python3 tools/validate_translation.py [--strict]

Reads:
    translation/manifest.json
    translation/*.csv
    translation/runtime.csv (optional, for engine-generated text)
    docs/glossary-starter.csv

Writes:
    translation/tm.json
    translation/tm.csv
"""

from __future__ import annotations

import argparse
import csv
import json
import re
from collections import defaultdict
from datetime import datetime, timezone
from pathlib import Path

CJK_RE = re.compile(r"[\u4e00-\u9fff]")
PLACEHOLDER_RE = re.compile(r"%[A-Za-z0-9_]+|\{[^}]+\}|\[[^\]]+\]|#\d+")
SKIP_GLOSSARY = {
    "the",
    "and",
    "with",
    "from",
    "that",
    "this",
    "you",
    "your",
    "for",
    "are",
    "was",
    "were",
    "have",
    "has",
    "not",
    "but",
    "all",
    "any",
    "can",
    "out",
    "in",
    "on",
    "at",
    "to",
    "of",
    "is",
    "it",
    "a",
    "an",
    "door",
    "room",
}


def load_glossary(path: Path):
    if not path.exists():
        return []
    terms = []
    for row in csv.DictReader(path.open(encoding="utf-8-sig")):
        en = (row.get("en") or "").strip()
        zh = (row.get("zh") or "").strip()
        if not en or not zh:
            continue
        if en.lower() in SKIP_GLOSSARY or len(en) < 4:
            continue
        terms.append((en, zh))
    terms.sort(key=lambda item: len(item[0]), reverse=True)
    return terms


def check_row(row, glossary, warnings, errors, allow_partial=False):
    row_id = row.get("id", "")
    source = row.get("source", "")
    translation = row.get("translation", "").strip()

    if not translation:
        (warnings if allow_partial else errors).append(f"{row_id}: missing translation")
        return

    if translation == source.strip():
        warnings.append(f"{row_id}: translation is identical to source")

    if not CJK_RE.search(translation) and re.search(r"[A-Za-z]{3}", source):
        warnings.append(f"{row_id}: translation has no Chinese characters")

    src_breaks = source.count("\n")
    dst_breaks = translation.count("\n")
    if src_breaks and dst_breaks != src_breaks:
        warnings.append(f"{row_id}: line-break count {src_breaks} -> {dst_breaks}")

    src_placeholders = PLACEHOLDER_RE.findall(source)
    for token in src_placeholders:
        if token not in translation:
            warnings.append(f"{row_id}: placeholder {token!r} missing")

    for en, zh in glossary:
        if re.search(r"(?<![A-Za-z])" + re.escape(en) + r"(?![A-Za-z])", source, re.IGNORECASE):
            if zh not in translation:
                warnings.append(f"{row_id}: glossary {en!r} -> {zh!r} not used")
            break


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--root", default=".")
    parser.add_argument("--strict", action="store_true", help="Treat warnings as errors")
    parser.add_argument(
        "--allow-partial",
        action="store_true",
        help="Write tm.json even when some rows are untranslated",
    )
    args = parser.parse_args()

    root = Path(args.root).resolve()
    translation_dir = root / "translation"
    manifest_path = translation_dir / "manifest.json"
    if not manifest_path.exists():
        raise SystemExit("translation/manifest.json not found; run tools/make_worklist.py first")

    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    glossary = load_glossary(root / "docs" / "glossary-starter.csv")

    warnings = []
    errors = []
    entries = []
    seen_ids = set()
    by_priority = defaultdict(lambda: {"total": 0, "done": 0})

    for batch in manifest["batches"]:
        path = translation_dir / batch["file"]
        if not path.exists():
            errors.append(f"{batch['file']}: missing batch file")
            continue
        rows = list(csv.DictReader(path.open(encoding="utf-8-sig")))
        if len(rows) != batch["rows"]:
            warnings.append(f"{batch['file']}: expected {batch['rows']} rows, found {len(rows)}")
        for row in rows:
            row_id = row.get("id", "")
            if not row_id:
                errors.append(f"{batch['file']}: row without id")
                continue
            if row_id in seen_ids:
                errors.append(f"{row_id}: duplicate id")
                continue
            seen_ids.add(row_id)
            priority = row.get("priority", "?")
            by_priority[priority]["total"] += 1
            translation = (row.get("translation") or "").strip()
            if translation:
                by_priority[priority]["done"] += 1
            check_row(row, glossary, warnings, errors, args.allow_partial)
            entries.append(
                {
                    "id": row_id,
                    "source": row.get("source", ""),
                    "translation": translation,
                    "priority": priority,
                    "category": row.get("category", ""),
                    "contexts": row.get("contexts", ""),
                }
            )

    runtime_entries = []
    runtime_path = translation_dir / "runtime.csv"
    if runtime_path.exists():
        for row in csv.DictReader(runtime_path.open(encoding="utf-8-sig")):
            row_id = (row.get("id") or "").strip()
            source = (row.get("source") or "").strip()
            translation = (row.get("translation") or "").strip()
            if not row_id or not source:
                errors.append(f"{runtime_path.name}: row without id or source")
                continue
            if row_id in seen_ids:
                errors.append(f"{row_id}: duplicate id")
                continue
            seen_ids.add(row_id)
            check_row(row, glossary, warnings, errors, True)
            runtime_entries.append(
                {
                    "id": row_id,
                    "source": source,
                    "translation": translation,
                    "priority": "RUNTIME",
                    "category": "runtime",
                    "contexts": "runtime:generated",
                }
            )

    pattern_entries = []
    patterns_path = translation_dir / "patterns.csv"
    if patterns_path.exists():
        for row in csv.DictReader(patterns_path.open(encoding="utf-8-sig")):
            row_id = (row.get("id") or "").strip()
            source = (row.get("source") or "").strip()
            translation = (row.get("translation") or "").strip()
            if not row_id or not source or not translation:
                errors.append(f"{patterns_path.name}: row without id, source, or translation")
                continue
            if row_id in seen_ids:
                errors.append(f"{row_id}: duplicate id")
                continue
            seen_ids.add(row_id)
            pattern_entries.append(
                {
                    "id": row_id,
                    "source": source,
                    "translation": translation,
                    "priority": "PATTERN",
                    "category": "pattern",
                    "contexts": "runtime:pattern",
                }
            )

    if args.strict:
        errors.extend(warnings)
        warnings = []

    all_entries = entries + runtime_entries + pattern_entries
    tm = {
        "version": 1,
        "generated": datetime.now(timezone.utc).isoformat(),
        "source_manifest": manifest.get("generated"),
        "entries": {entry["id"]: entry for entry in all_entries if entry["translation"]},
    }
    (translation_dir / "tm.json").write_text(
        json.dumps(tm, ensure_ascii=False, indent=2), encoding="utf-8"
    )

    with (translation_dir / "tm.csv").open("w", encoding="utf-8-sig", newline="") as fh:
        writer = csv.DictWriter(
            fh,
            fieldnames=["id", "source", "translation", "priority", "category", "contexts"],
            lineterminator="\n",
        )
        writer.writeheader()
        writer.writerows(all_entries)

    total = len(entries)
    done = sum(1 for entry in entries if entry["translation"])
    print(f"Rows: {total}, translated: {done}, missing: {total - done}")
    if runtime_entries:
        print(f"Runtime entries: {len(runtime_entries)}")
    if pattern_entries:
        print(f"Pattern entries: {len(pattern_entries)}")
    for priority in sorted(by_priority):
        item = by_priority[priority]
        print(f"  {priority}: {item['done']}/{item['total']}")
    print(f"Warnings: {len(warnings)}, errors: {len(errors)}")
    for message in errors[:50]:
        print(f"  ERROR {message}")
    for message in warnings[:50]:
        print(f"  WARN  {message}")
    if len(errors) > 50:
        print(f"  ... and {len(errors) - 50} more errors")
    if len(warnings) > 50:
        print(f"  ... and {len(warnings) - 50} more warnings")

    if errors:
        raise SystemExit(1)


if __name__ == "__main__":
    main()
