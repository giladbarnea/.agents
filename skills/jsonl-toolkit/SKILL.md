---
name: jsonl-toolkit
description: Tools and workflows for inspecting AI session JSONL files. Load this skill before reading, editing, or analyzing .jsonl files.
last_updated: 2026-12-13
---

Use `ch` to skim or search a session. **It can silently omit content.** If a conclusion depends on completeness, verify it against the raw JSONL. For native Pi sessions, use [`lib/pi.mjs`](references/pi-lib.md) in Node.

## Choose the workflow

Read only the references that match your task. Run commands from the toolkit root.

| Task | Read |
| --- | --- |
| Inspect or search ordinary JSONL | [Safe inspection below](#inspect-any-large-jsonl-file) |
| Skim or search a session by ID | [Session search with ch](references/ch.md) |
| Inspect a native Pi session or reconstruct model context | [Pi library](references/pi-lib.md) |
| Change a native Pi session | Also read [Pi session invariants](references/pi-session-jsonl.md) before writing |
| Export, render or analyze a transcript array | [Exported transcripts](references/exported-transcripts.md) |
| Map an export back to Pi entries | [Native provenance](references/pi-session-jsonl.md#exported-transcript-provenance-maps-back-to-native-entries) |
| Compare or filter many sessions | [Session collections](references/session-collections.md) |
| Convert Codex to Pi | [Pi import and replay](references/codex-to-pi.md) |
| Convert Codex or Pi to Claude Code | [Claude Code import](references/to-claude.md) |
| Convert Pi to Codex or restore original Codex records from Pi or Claude Code | [Codex import and restoration](references/to-codex.md) |
| Your leader explicitly requested smart compaction | [smart-compact](smart-compact/SKILL.md) |

## Identify the file format

The toolkit handles three formats:

1. Ordinary JSONL contains one JSON value per line. Its schema can be arbitrary.
2. A native AI session is JSONL with a provider-specific session schema.
3. An exported transcript is usually one top-level JSON array stored in a `.json` file.

Do not use JSON-array commands on JSONL. Avoid commands that slurp a large JSONL file into memory.

When the format is unknown, inspect only a bounded prefix first:

```bash
scripts/filestats.sh path/to/file
head -c 300 path/to/file
```

## Inspect any large JSONL file

Start by measuring the file:

```bash
scripts/filestats.sh data.jsonl
```

The report includes bytes, lines, words, and token estimates. It also accepts ordinary text and binary files.

Inspect the first few object shapes without printing full values:

```bash
jq -c 'keys_unsorted' data.jsonl | head -20
```

Count a known discriminator when the schema has one:

```bash
jq -r '.type // "NO_TYPE"' data.jsonl | sort | uniq -c | sort -nr
```

Use streaming processing for aggregate work. In Python, parse and process one line at a time rather than building one list of every object.

## Search huge JSONL lines safely

Plain `rg` can print hundreds of kilobytes for one matching line. Use `scripts/rgjsonl.sh` to print a bounded window around a literal match.

```bash
scripts/rgjsonl.sh data.jsonl 'search text'
scripts/rgjsonl.sh data.jsonl query='"role":"user"' span=40:120 rows=1
scripts/rgjsonl.sh data.jsonl query=162 200 1 -m5
```

The script uses PCRE2 literal quoting. It clips match and context lines to the requested width.

Use `query=TEXT` when the query looks like a number or an existing path.

## Transform data through stable identities

Back up a file before changing it in place:

```bash
cp source.jsonl source.backup.jsonl
```

Address records through stable identifiers rather than positions that shift after removal. Transcript examples include `original_index`, `native_entry_id`, and exact tool occurrences.

When decisions are stored separately from their source, bind them to the source checksum. Reject stale decisions before writing.

After a transformation, compare stable identifier sets and count remaining record or block types. This reveals unintended removals and residues without comparing full payloads.

## When the toolkit falls short

Report workarounds for missing Pi library support to your leader. [Grow the library and shrink older tools](references/pi-lib.md#shrink-everything-else) rather than extending them.

For toolkit papercuts, pass `file: /Users/giladbarnea/.agents/skills/jsonl-toolkit/.papercuts.jsonl` to the papercuts tool.
