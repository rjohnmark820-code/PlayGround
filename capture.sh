#!/usr/bin/env bash
set -euo pipefail
PROJECT_DIR="$(cd "$(dirname "$0")" && pwd)"
cd "$PROJECT_DIR"
: "${CAPTURE_URL:?Set CAPTURE_URL to the exact preview URL.}" "${CAPTURE_DIR:?Set CAPTURE_DIR to an output directory.}" "${RUNTIME_DIR:?RUNTIME_DIR must point to the worker runtime.}"

run() { /usr/bin/time -p "$@"; }
case "$CAPTURE_URL" in http://*|https://*) ;; *) echo 'CAPTURE_URL must be an absolute HTTP(S) URL.' >&2; exit 1 ;; esac
run mkdir -p "$CAPTURE_DIR"
run node "$RUNTIME_DIR/scripts/default-capture.mjs"
