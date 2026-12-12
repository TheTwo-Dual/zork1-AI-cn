#!/usr/bin/env python3
"""Extract the parser-facing vocabulary from the ZIL sources.

This is a source-level approximation of the 684-word Z-machine dictionary.
It is intended to seed the Chinese-to-English command glossary used by the
AI/UI layer.

Usage:
    python3 tools/extract_vocabulary.py [--root .] [--out docs]
"""

from __future__ import annotations

import argparse
import csv
import re
from collections import Counter, defaultdict
from pathlib import Path

from extract_strings import tokenize

ZIL_FILES = [
    "gsyntax.zil",
    "1dungeon.zil",
    "gglobals.zil",
    "gmain.zil",
    "gparser.zil",
    "gverbs.zil",
    "1actions.zil",
]

SKIP = {
    "OBJECT",
    "FIND",
    "HELD",
    "CARRIED",
    "ON-GROUND",
    "IN-ROOM",
    "TAKE",
    "HAVE",
    "MANY",
    "ALL",
    "BUT",
    "EXCEPT",
    "=",
    "T",
    "<>",
    "PURE",
    "ITABLE",
    "TABLE",
    "LTABLE",
    "GLOBAL",
    "LOCAL",
}

WORD_RE = re.compile(r"^[A-Z][A-Z0-9-]*$")


def clean(word: str) -> str | None:
    word = word.strip()
    if not word or not WORD_RE.match(word):
        return None
    return word


def extract(root: Path):
    rows = []
    syntax_verbs = set()
    directions = set()
    buzz = set()

    for name in ZIL_FILES:
        path = root / name
        if not path.exists():
            continue
        frames = []
        for kind, value, line in tokenize(path.read_text(encoding="latin-1")):
            if kind == "open":
                context_type = ""
                context_name = ""
                for parent in reversed(frames):
                    if parent["context_name"]:
                        context_type = parent["context_type"]
                        context_name = parent["context_name"]
                        break
                frames.append(
                    {
                        "head": "",
                        "atoms": [],
                        "context_type": context_type,
                        "context_name": context_name,
                    }
                )
                continue
            if kind == "close":
                if not frames:
                    continue
                frame = frames.pop()
                head = frame["head"]
                atoms = frame["atoms"]
                ctx_type = frame["context_type"]
                ctx_name = frame["context_name"]
                if head == "SYNTAX" and atoms:
                    start = 1
                    verb = clean(atoms[0])
                    if verb:
                        syntax_verbs.add(verb)
                        rows.append((verb, "verb", verb, name, line))
                    elif atoms[0].startswith("\\") and len(atoms) > 1:
                        # Escaped meta-command verb, e.g. \#RANDOM.
                        verb = "#" + atoms[1]
                        start = 2
                        rows.append((verb, "meta", verb, name, line))
                    for atom in atoms[start:]:
                        if atom == "=":
                            break
                        word = clean(atom)
                        if not word or word in SKIP:
                            continue
                        if word.endswith("BIT") or word.endswith("FLAG"):
                            continue
                        if word.startswith(("V-", "PRE-")):
                            continue
                        rows.append((word, "preposition", word, name, line))
                elif head == "DIRECTIONS":
                    for atom in atoms:
                        word = clean(atom)
                        if word:
                            directions.add(word)
                            rows.append((word, "direction", word, name, line))
                elif head == "BUZZ":
                    for atom in atoms:
                        word = clean(atom)
                        if word:
                            buzz.add(word)
                            rows.append((word, "buzz", word, name, line))
                elif head in ("OBJECT", "ROOM") and atoms:
                    word = clean(atoms[0])
                    if word:
                        rows.append((word, head.lower(), word, name, line))
                elif head == "SYNONYM" and atoms:
                    canonical = clean(atoms[0])
                    if not canonical:
                        continue
                    for atom in atoms:
                        word = clean(atom)
                        if not word:
                            continue
                        if ctx_type in ("object", "room"):
                            typ = "noun"
                            canon = ctx_name or word
                        else:
                            typ = "synonym"
                            canon = canonical
                        rows.append((word, typ, canon, name, line))
                elif head == "ADJECTIVE":
                    for atom in atoms:
                        word = clean(atom)
                        if word:
                            rows.append((word, "adjective", ctx_name or word, name, line))
                continue
            if frames:
                frame = frames[-1]
                if not frame["head"]:
                    frame["head"] = value
                elif len(frame["atoms"]) == 0:
                    frame["atoms"].append(value)
                else:
                    frame["atoms"].append(value)
                if frame["head"] in ("OBJECT", "ROOM") and len(frame["atoms"]) == 1:
                    word = clean(frame["atoms"][0])
                    if word:
                        frame["context_type"] = frame["head"].lower()
                        frame["context_name"] = word
        # end tokenize

    # Reclassify synonyms whose canonical form is a known verb/direction/preposition.
    syntax_preps = {row[0] for row in rows if row[1] == "preposition"}
    final = []
    for word, typ, canon, file, line in rows:
        if typ == "synonym":
            if canon in syntax_verbs:
                typ = "verb"
            elif canon in directions:
                typ = "direction"
            elif canon in syntax_preps:
                typ = "preposition"
            elif canon in buzz:
                typ = "buzz"
        final.append((word, typ, canon, file, line))
    return final, syntax_verbs, directions, buzz


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--root", default=".")
    parser.add_argument("--out", default="docs")
    args = parser.parse_args()
    root = Path(args.root).resolve()
    out = root / args.out
    out.mkdir(parents=True, exist_ok=True)

    rows, syntax_verbs, directions, buzz = extract(root)

    # Deduplicate by word/type/canonical, keeping the first source location.
    seen = set()
    unique = []
    for row in rows:
        key = row[:3]
        if key in seen:
            continue
        seen.add(key)
        unique.append(row)

    path = out / "vocabulary.csv"
    with path.open("w", encoding="utf-8", newline="") as fh:
        writer = csv.writer(fh)
        writer.writerow(["word", "type", "canonical", "source", "line"])
        writer.writerows(sorted(unique, key=lambda r: (r[1], r[0], r[2])))

    counts = Counter(row[1] for row in unique)
    print(f"Wrote {path}")
    print(f"Unique vocabulary entries: {len(unique)}")
    print(f"Syntax verbs: {len(syntax_verbs)}")
    print(f"Directions: {len(directions)}")
    print(f"Buzz words: {len(buzz)}")
    for typ, count in counts.most_common():
        print(f"  {typ}: {count}")


if __name__ == "__main__":
    main()
