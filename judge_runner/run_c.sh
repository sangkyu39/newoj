#!/bin/sh
set -eu

MODE="${1:-run}"
TIME_LIMIT_MS="${TIME_LIMIT_MS:-2000}"
TIME_LIMIT_SEC=$(awk "BEGIN { printf \"%.3f\", ${TIME_LIMIT_MS}/1000 }")

if [ "$MODE" = "compile" ]; then
  gcc main.c -O2 -std=c11 -o main
  exit $?
fi

if [ "$MODE" = "run" ]; then
  if [ ! -x ./main ]; then
    gcc main.c -O2 -std=c11 -o main
  fi
  /usr/bin/timeout "${TIME_LIMIT_SEC}s" /usr/bin/time -f '\n{"time_ms":%e,"memory_kb":%M}' sh -lc './main < /workspace/stdin.txt'
  exit $?
fi

echo "unsupported mode" >&2
exit 1
