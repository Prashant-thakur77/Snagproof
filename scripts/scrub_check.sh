#!/usr/bin/env bash
# Fails when any tracked file contains a forbidden token.
# Patterns: one case-insensitive extended regex per line, read from .local/scrub-tokens.txt
# (git-ignored) or, when that file is missing, from the SCRUB_TOKENS env var (newline separated).
set -euo pipefail

cd "$(git rev-parse --show-toplevel)"

tokens_file=".local/scrub-tokens.txt"
tmp=""
if [[ ! -f "$tokens_file" ]]; then
  if [[ -z "${SCRUB_TOKENS:-}" ]]; then
    echo "scrub_check: no patterns (create $tokens_file or set SCRUB_TOKENS)" >&2
    exit 2
  fi
  tmp="$(mktemp)"
  trap 'rm -f "$tmp"' EXIT
  printf '%s\n' "$SCRUB_TOKENS" | sed '/^[[:space:]]*$/d' > "$tmp"
  tokens_file="$tmp"
fi

set +e
hits="$(git grep -n -i -I -E -f "$tokens_file" -- . ':!.local' ':!PLAN.md')"
status=$?
set -e

if [[ $status -eq 0 ]]; then
  printf '%s\n' "$hits"
  echo "scrub_check: $(printf '%s\n' "$hits" | wc -l) hit(s)" >&2
  exit 1
elif [[ $status -eq 1 ]]; then
  echo "scrub_check: clean"
  exit 0
else
  echo "scrub_check: git grep failed (exit $status)" >&2
  exit 2
fi
