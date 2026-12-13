---
last_updated: 2026-12-13T13-43
---

# Import into Claude Code

## Port a Codex session tree into native Claude Code sessions

`scripts/codex_to_claude.py` accepts a Codex session ID or a `rollout-*.jsonl` path.

```bash
uv run --script scripts/codex_to_claude.py SESSION_ID
```

It converts the full tree. It climbs to the root, converts every fork descendant, joins paginated rollout segments, and converts every sub-agent at any depth. Each session lands in the Claude Code project directory of its working directory, titled with the Codex thread name and `(from Codex)`. The converter prints the resume command of each session.

A fork child copies its parent's lines before the fork point with their ids, the way `claude --fork-session` copies a session. Claude Code has no parent link, so a sub-agent session names the chain of sessions above it in its title.

Every Codex record rides verbatim on exactly one Claude line, under a top-level `codex` key. Claude Code appends on `--resume` and keeps these lines. `--fork-session` keeps the `codex` keys on message entries but drops the inert `codex-record` lines, including the session_meta line.

What Claude sees:

- User messages, images, and assistant text.
- Reasoning summaries, as visible assistant text inside `<thinking>` tags. Pi shows another vendor's thinking the same way.
- Every tool call under its Codex name, such as `exec` with the exact JavaScript, or `collaboration__wait_agent`. Ciphertext strings in arguments become a placeholder.
- Every tool output exactly as Codex's model saw it.
- Sub-agent messages as user messages. Their encrypted parts become a placeholder.
- After a Codex compaction, a summary of the messages that Codex replayed.

What Claude cannot see is reasoning without a summary, the encrypted compaction summary, and every other ciphertext. Reasoning without a summary stays a thinking block. The assistant entries carry the Codex model id, so Claude Code drops those blocks before each API call instead of failing on the foreign signature. Codex harness injections become inert lines, because Claude Code injects its own.

These rules come from real API rejections, and `tests/test_codex_to_claude.py` checks them on the fixture sessions: no unknown key inside a content block, no Claude model id on a converted assistant entry, and every `tool_result` in the message right after its `tool_use`.

## Convert a native Pi session into a native Claude Code session

```bash
uv run --script scripts/pi_to_claude.py PI_SESSION_ID_OR_PATH
```

The script converts one session, without its descendants. It writes the session to the Claude Code project directory of the Pi working directory, titled with the Pi session name and `(from Pi)`, and prints the resume command. Pi's own reader builds the context along the active path, so compaction summaries and custom messages arrive as Pi sends them. Pi's system prompt is left out, because Claude Code sends its own. Tool calls keep their Pi names.

Thinking text from any vendor becomes visible assistant text inside `<thinking>` tags. A signed Anthropic thinking block cannot reach the model after conversion. Claude Code's system prompt and tools differ from Pi's, so the API's [preserved-thinking prefix check](https://platform.claude.com/docs/en/build-with-claude/preserved-thinking) drops it. A 2026-10-21 test showed `thinking_dropped` with `prefix_binding_mismatch` on every converted block. A block without text keeps its signature and Pi model id, so the API or Claude Code drops it without an error. Pi's replay rules carry over: aborted turns are skipped, unanswered tool calls get an error result, and tool call ids are normalized.

`tests/test_pi_to_claude.py` checks these rules. It requires Node and the installed Pi package.
