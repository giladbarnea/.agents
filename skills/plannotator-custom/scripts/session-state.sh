#!/usr/bin/env bash
# Print this Pi session's model, thinking level and context use, such as "opus-2 high · Context 57%".
# Reads the session's last model response. Prints nothing outside a Pi session.
set -euo pipefail

[ -n "${PI_SESSION_ID:-}" ] || exit 0

session_file="$(fd -a --max-results 1 "_${PI_SESSION_ID}.jsonl" ~/.pi/agent/sessions)"
read -r provider model thinking tokens < <(
  tail -n 2000 "$session_file" \
    | jq -r 'select(.type == "message" and .message.role == "assistant" and .message.usage)
             | "\(.message.provider) \(.message.model) \(.message.thinkingLevel // "off") \(.message.usage.totalTokens)"' \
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

# claude-opus-5-5 -> opus, gpt-6.2-astra -> astra; a second account adds its number: opus-2.
short_model="$(sed -E 's/^(claude|gpt)-//; s/^[0-9.]+-//; s/-[0-9].*$//' <<<"$model")"
account="$(sed -nE 's/.*-([0-9]+)$/-\1/p' <<<"$provider")"

echo "${short_model}${account} ${thinking} · Context $(( tokens * 100 / window_tokens ))%"
