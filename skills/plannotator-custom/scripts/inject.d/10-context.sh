#!/usr/bin/env bash
# Print this Pi session's context use as "Context N%", from its last model response.
# Prints nothing outside a Pi session.
set -euo pipefail

[ -n "${PI_SESSION_ID:-}" ] || exit 0

session_file="$(fd -a --max-results 1 "_${PI_SESSION_ID}.jsonl" ~/.pi/agent/sessions)"
read -r provider model tokens < <(
  tail -n 2000 "$session_file" \
    | jq -r 'select(.type == "message" and .message.role == "assistant" and .message.usage)
             | "\(.message.provider) \(.message.model) \(.message.usage.totalTokens)"' \
    | tail -n 1
)

models_cache="${XDG_CACHE_HOME:-$HOME/.cache}/pi-model-windows.txt"
window_of() { awk -v p="$provider" -v m="$model" '$1 == p && $2 == m { print $3; exit }' "$models_cache"; }
window="$( [ -f "$models_cache" ] && window_of || true )"
if [ -z "$window" ]; then
  mkdir -p "$(dirname "$models_cache")"
  pi --list-models > "$models_cache"
  window="$(window_of)"
fi

case "$window" in
  *M) window_tokens=$(( ${window%M} * 1000000 )) ;;
  *K) window_tokens=$(( ${window%K} * 1000 )) ;;
esac

echo "Context $(( tokens * 100 / window_tokens ))%"
