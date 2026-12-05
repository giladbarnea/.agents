# Compose one doc from 2–3 variants

Use this when Gilad picks the parts of a final Markdown doc from 2 or 3 variants, on his phone, in the Inbox. Each top-level block of each variant (a heading, paragraph, image, list, table or code block) is one tap target, and the tapped blocks form a composed doc.

## Build

```sh
uv run ~/.pi/agent/skills/plannotator-custom/scripts/compose-docs.py A.md B.md [C.md] --out compose.html
```

- **Optional flags:** `--labels a,b[,c]` replaces the pane labels, which default to the file stems; use it when two files share a stem. `--picks "<line>"` starts the page from a saved picks line (below).
- **Requirements:** `pandoc` and `uv` on PATH. Local images are inlined relative to each doc's own folder, and remote images stay remote links. The script stops with a message on any bad input.

## Send

Attach `compose.html` to an Inbox message in the thread for that doc, and link it by relative name in the body: `[Open the composer](compose.html)`. It opens in the Inbox HTML viewer.

## What Gilad does and what comes back

- **Pick:** a tap appends a block to `composed`. Identical blocks in the other variants gray out. A tap on a composed block returns it.
- **Comment:** a press and hold on a composed block opens Plannotator's own Comment sheet, quoting that block. His comments arrive in his reply as ordinary feedback.
- **Save picks:** the viewer cannot store anything, so a reload loses unsaved picks. **Save picks** opens a comment whose quote is the record: `Composer picks · build <hash> · 1.3 2.5 …`, followed by the composed Markdown.
  - Before he sends, a reload restores the picks from that comment.
  - After he sends, the record is in his reply. To give him his picks back, rebuild with the same docs and `--picks "<that line, verbatim>"`, then send the new file. If the docs changed since, the build hash differs and the script refuses.
- **The result:** Copy Markdown or Raw gives the composed Markdown byte-exact.

## Viewer limits

- **Download:** blocked in the viewer, so the button opens Raw instead.
- **Comment sheet:** docks at the bottom of the screen on a phone. A tap outside discards an empty draft and keeps a typed one.
- **Copy:** works through a fallback that is unverified on iOS Safari. If it fails, Raw is the way out.
