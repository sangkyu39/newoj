#!/bin/sh
set -eu

MODE="${1:-run}"
TIME_LIMIT_MS="${TIME_LIMIT_MS:-2000}"
TIME_LIMIT_SEC=$(awk "BEGIN { printf \"%.3f\", ${TIME_LIMIT_MS}/1000 }")

if [ "$MODE" = "run" ]; then
  /usr/bin/timeout "${TIME_LIMIT_SEC}s" /usr/bin/time -f '\n{"time_ms":%e,"memory_kb":%M}' sh -lc 'python main.py < /workspace/stdin.txt'
  exit $?
fi

echo "unsupported mode" >&2
exit 1
