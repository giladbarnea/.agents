---
last_updated: 2026-12-13T13-43
---

# Import into Codex or restore a Codex rollout

## Convert a native Pi conversation to Codex

```bash
uv run --script scripts/pi_to_codex.py pi-session.jsonl ~/.codex/sessions/
```

For a Pi-origin session, the script creates a new Codex identity and prints its resume command. It uses the installed Pi reader and OpenAI message converter to export the active model context: text, images, reasoning replay data, and paired tool history. Existing compaction summaries replace summarized history, as they do in Pi. Pre-compaction history is not separately exported. Codex supplies its own instructions and tools.

The script also converts persisted descendants recursively. `pi_session_tree.py` discovers `pi-user-agents` children through their dispatch record and `parentSession`, and `pi-simple-team` children through saved tool receipts and team manifests. It does not mistake ordinary Pi forks for subagents. Each existing child JSONL becomes one native Codex child rollout with its own context. Missing JSONLs are reported and skipped. Undelivered child results are not inserted into main; readable team deliveries retain their attribution.

Native v2 metadata lets Codex register the converted graph on resume without a toolkit database writer. A developer routing note maps original child names/IDs to their new canonical paths, without task or result text. It marks user-owned children as requiring an explicit user request. New conversations use Codex's native team behavior.

`session_meta.piRuntime` retains known Pi attachment configuration for the return to Pi. Direct native Codex continuation preserves this metadata. Native Codex forks do not preserve the extra field, so original Pi attachment restoration is not promised for those new forks.

`tests/test_roundtrip_pi_codex_pi.py` compares actual installed-Pi serializer output across a Pi-origin round trip, including all four core tools, encrypted reasoning, recursive user agents, fresh/inherited team children, message attribution, and exact archive restoration.

The script requires Node, the installed Pi package, Codex, and `$CODEX_HOME/models_cache.json` (default `~/.codex/models_cache.json`). It checks model IDs against that Codex catalog. Non-`openai-codex` and unknown models produce a warning and select `gpt-6-luna`. Codex receives bare model IDs. Pi stores the provider separately from the bare model ID.

Model fallback never permits reasoning loss. Every thinking block must have a native OpenAI replay payload, and every payload must survive unchanged. GPT-6 and GPT-5.6 each permit replay within their own family, not across those families. Other model IDs require an exact match. A fallback that crosses an incompatible reasoning family stops the import. Foreign-provider or unsigned reasoning stops the import before it writes a file. The script never substitutes a summary or ordinary assistant text for reasoning.

This does not add support for turns appended after a Codex-to-Pi conversion. Such sessions still use the restoration path below.

## Restore a Codex rollout from a converted Pi or Claude Code session

For a session with preserved original Codex records, `scripts/pi_to_codex.py` restores those records instead of creating a new conversation. `scripts/claude_to_codex.py` is restore-only. They unfold the `codex` records preserved by the forward converters into one rollout. A Pi session is read along its active path.

```bash
uv run --script scripts/pi_to_codex.py pi-session.jsonl output-directory/
uv run --script scripts/claude_to_codex.py claude-session.jsonl output-directory/
```

The restore gives back every record of the Codex session. A single-file session comes back record for record, and byte for byte unless the original used a different JSON escape for a character. A fork child comes back standalone: it holds its parent's history inline, so its session_meta loses the fork links and takes ordinal 0. A session that spans several rollout files comes back as one file with its active history. Records that a later file superseded are left out.

These scripts restore the imported Codex history, not work added later in Pi or Claude Code. New ordinary messages raise an error. Pi restoration also rejects added custom messages, compaction, branch summaries, and context edits rather than silently dropping their effect. Restoring a converted Pi parent also restores its existing converted descendants; historical tool receipts never redirect restoration to the original live Pi children. The restore also stops for a Pi session that an older `codex_to_pi.py` wrote, and for a copy that `claude --fork-session` made. Convert the Codex session again in those two cases.

Codex resumes a restored rollout and adds its own harness context on the next turn. Put the file under `$CODEX_HOME/sessions/` and run `codex resume <codex-session-id>`. Exact restoration retains original Codex IDs, unlike a fresh native import. Stop the original session or use an isolated Codex home before resuming the restored archive. An existing index for the same ID at another path can select the original rollout or report `no rollout found`.

`tests/test_codex_restore.py` runs every scenario through both converters and compares the restored records with records written out from the Codex format. `tests/test_roundtrip_codex_pi_codex.py` projects rollouts onto the facts the model reads or writes. Both suites run on real September 2026 sessions under `tests/fixtures/codex/sessions`.

Shapes that stopped before July 2026 are out of scope. The function-call form of exec, `web_search_call`, `image_generation_call`, and `multi_agent_v1` are not handled.
