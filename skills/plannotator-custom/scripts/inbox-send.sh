#!/usr/bin/env bash
# Send a Plannotator Inbox message with a footer of named links.
set -euo pipefail

usage() {
  cat >&2 <<'EOF'
Usage: <json> | inbox-send.sh --footer <footer.json> [--as <name>]
       inbox-send.sh -h | --help

Reads one JSON object on stdin (the send_message tool's arguments) and sends it through
`plannotator inbox call send_message`, as this shell's agent session.
Appends the footer's links after a rule, joined with " • ".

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

links="$(jq -r --arg skip "$as" \
  'to_entries | map(select(.key != $skip) | "[\(.key)](\(.value))") | join(" • ")' \
  "$footer")"

result="$(jq --arg links "$links" \
  'if $links == "" then . else .body += "\n\n---\n\n" + $links end' \
  | plannotator inbox call send_message -)"
printf '%s\n' "$result"

if [ -n "$as" ]; then
  link="$(jq -er '.url + "&msg=" + .message_id' <<<"$result")"
  updated="$(jq --arg name "$as" --arg link "$link" '.[$name] = $link' "$footer")"
  printf '%s\n' "$updated" > "$footer"
fi
