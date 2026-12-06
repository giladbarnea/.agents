#!/usr/bin/env bash
# Send a Plannotator Inbox message with a footer of named links.
set -euo pipefail

usage() {
  cat >&2 <<'EOF'
Usage: <json> | inbox-send.sh --footer <footer.json> [--as <name>]
       inbox-send.sh -h | --help

Reads one JSON object on stdin (the send_message tool's arguments) and sends it through
`plannotator inbox call send_message`, as this shell's agent session.
Appends a footer after a rule, joined with " • ": the footer file's links, then
the output of each executable in scripts/inject.d/, run at send time.

  --footer <file>  JSON object of name -> link. Keep one file per thread.
                   Created as {} when missing. Edit it by hand freely.
  --as <name>      This message becomes the link target for <name>: the
                   name is left out of this message's footer, then saved
                   to the footer file with this message's link.
EOF
  exit "${1:-2}"
}

footer=""
as=""
while [ $# -gt 0 ]; do
  case "$1" in
    -h|--help) usage 0 ;;
    --footer) [ $# -ge 2 ] || usage; footer="$2"; shift 2 ;;
    --as) [ $# -ge 2 ] || usage; as="$2"; shift 2 ;;
    *) usage ;;
  esac
done
[ -n "$footer" ] || usage
[ ! -t 0 ] || usage

[ -f "$footer" ] || printf '{}\n' > "$footer"

items=()
while IFS= read -r link; do
  items+=("$link")
done < <(jq -r --arg skip "$as" \
  'to_entries[] | select(.key != $skip) | "[\(.key)](\(.value))"' "$footer")

inject_dir="$(cd "$(dirname "$0")" && pwd)/inject.d"
for injector in "$inject_dir"/*; do
  [ -x "$injector" ] || continue
  if output="$("$injector")"; then
    [ -n "$output" ] && items+=("$output")
  else
    echo "inbox-send: $injector failed" >&2
    items+=("⚠ $(basename "$injector") failed")
  fi
done

footer_line=""
for item in "${items[@]+"${items[@]}"}"; do
  footer_line="${footer_line:+$footer_line • }$item"
done

result="$(jq --arg footer_line "$footer_line" \
  'if $footer_line == "" then . else .body += "\n\n---\n\n" + $footer_line end' \
  | plannotator inbox call send_message -)"
printf '%s\n' "$result"

if [ -n "$as" ]; then
  link="$(jq -er '.url + "&msg=" + .message_id' <<<"$result")"
  updated="$(jq --arg name "$as" --arg link "$link" '.[$name] = $link' "$footer")"
  printf '%s\n' "$updated" > "$footer"
fi
