#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")"

VERSION="${VERSION:-0.1.0}"
RELEASE="${RELEASE:-1}"
SERIAL="${SERIAL:-$(date +%y%m%d)}"
OUT="${OUT:-dist/zork1-v${VERSION}.z3}"

if ! command -v zilf >/dev/null 2>&1; then
    echo "error: zilf not found. Install ZILF 1.10+ from https://zilf.io" >&2
    exit 1
fi

mkdir -p "$(dirname "$OUT")"
zilf build zork1.zil "$OUT" --asm-options="-r,${RELEASE},-s,${SERIAL}"

echo "Wrote ${OUT}"
