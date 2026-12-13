---
last_updated: 2026-12-13T13-43
---

# Probe collections of session JSONL files

Load `scripts/stats_toolkit.py` in IPython when the task spans many AI sessions.

Its functions support:

- Schema probes that omit content values
- Entry-type counts
- Per-session size, line, role, project, and modification statistics
- Collection filtering and distributions
- Optional model-based session labels
- Dry-run deletion of selected paths

The module runs nothing at import time. Start with `probe_schema`, `probe_type_counts`, or `probe_sample` when the provider schema is unknown.
