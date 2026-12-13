---
last_updated: 2026-12-13T13-43
---

# Port a Codex session tree into native Pi sessions

Only import trusted sessions: saved dispatch options can name executable extensions.

`scripts/codex_to_pi.py` accepts a Codex session ID or a `rollout-*.jsonl` path.

```bash
uv run --script scripts/codex_to_pi.py SESSION_ID ~/.pi/agent/sessions "Session name"
```

The selected session can sit anywhere in a persisted native fork tree. The converter climbs to the root, recursively converts every fork descendant, and links each Pi child to its converted parent through `parentSession`. Each child copies only the converted parent history before its Codex fork point, even when that history lives in a grandparent's rollout. The converter also joins paginated rollout segments that belong to one Codex session.

It keeps user messages with their images, assistant text, encrypted reasoning, and Codex compaction checkpoints. Historical tools keep their original names, namespaces, arguments, and complete results. An `exec` call keeps its JavaScript in an `input` argument instead of becoming a partial or fictitious Bash command. Pi serializes this as historical function-call data and supplies its own tools for future work. Tool output is not unwrapped, so literal file content and exit/status/session information survive. A compaction replays its retained messages and original encrypted checkpoint in order. Harness instructions are excluded without discarding other content blocks in the same user message.

Every Codex record rides verbatim under a `codex` key, so `pi_to_codex.py` gives back the same records. The header holds the session_meta record. Every other record sits, in order, in the `codex` list of the Pi entry written next. That includes records the model never reads, such as events, token usage, and harness injections. Pi never sends these lists to a model. Reasoning and encrypted checkpoints also stay in `thinkingSignature`, and assistant ids stay in `textSignature`, the slots Pi's OpenAI provider reads back.

The converted session resumes with its last source model. Imported assistant messages use that model as their replay label so Pi's exact-model filter keeps compatible reasoning. Original model identities remain in the archived Codex records. The converter rejects incompatible reasoning families before writing a session. Use the printed `pi --extension .../codex-replay.ts --session ...` command. Later manual model changes still follow Pi's ordinary reasoning-replay rules.

A persisted Codex sub-agent, at any depth, becomes a separate Pi session with `parentSession`. Delivered messages retain their sender, recipient, position, and readable body. Encrypted bodies show placeholders in Pi's display, while the companion extension replays their original native items to OpenAI. A missing child JSONL is reported and skipped. Conversion never starts or changes source agents, and never inserts undelivered child work into the parent's conversation.

Codex side chats are ephemeral and pathless. Codex writes no rollout for them, so the converter ignores any surviving references.

Codex-internal calls keep readable fields such as paths, task names, models, and outcomes. Explicit plaintext calls remain plaintext even when their text resembles ciphertext. Verify session structure with `scripts/pi-goldload.mjs`; a ported compaction makes `reached` smaller than `expected` by design.

## Converted runtime

`scripts/codex-replay.ts` uses supported Pi hooks to replay marked opaque items from the active projection. It honors context edits and compaction boundaries, and aborts a request if rewriting fails. Ordinary reasoning continues through Pi's provider serializer.

Encrypted arguments for `collaboration.spawn_agent`, `send_message`, and `followup_task` require the native schemas in `scripts/codex-coordination-tools.json`. The snapshot records Codex 0.159.3 provenance. Only required historical schemas are added; tool-choice restrictions keep them unavailable for new execution. Backend schema changes can require updating this snapshot. Other internal tool schemas are not recreated. There is no plaintext fallback.

On startup, `scripts/pi_runtime.py` registers fresh dormant `pi-simple-team` attachments for the converted copies. Use `team_list` and `team_resume` to reconnect them. This requires a `pi-simple-team` build with `extensionPaths` support, so restored children also load the replay extension. Existing destination attachments are not overwritten. User-owned `pi-user-agents` children keep their dispatch options and attach through `/agent-attach`; they do not become automatic team members.

For new Pi compaction, the extension reuses Pi's exported `compact()` and native preparation, prompts, and checkpoint writer. Its stream wrapper supplies only the opaque items and complete tool pairs in each actual summary span, including active encrypted checkpoints. Failure cancels compaction rather than summarizing placeholders. Saved CLI retry settings apply; SDK in-memory overrides are outside this integration.

Runtime tests use Pi 0.99.1–0.99.2 and Codex 0.159.3. Run `uv run --script tests/test_codex_runtime.py` for projection, schema, split-compaction, failure-abort, and attachment checks; it requires Bun and installed Pi. `tests/test_codex_pi_replay.py` checks ordinary reasoning and checkpoint serialization. [Validation evidence and reproduction](conversion-validation.md) separates real OpenAI checks from local-model runtime checks.
