#!/usr/bin/env -S uv run
# /// script
# requires-python = ">=3.12"
# dependencies = ["markdown-it-py>=3"]
# ///
"""Build one self-contained HTML page for composing a Markdown doc from 2 or 3 variants, on a phone, in the Plannotator Inbox.

Usage: compose-docs.py A.md B.md [C.md] [--labels a,b[,c]] [--out compose.html] [--picks "Composer picks · build <hash> · 1.3 2.5"]
"""
import argparse
from base64 import b64encode
from functools import cache
from hashlib import sha256
from html import escape, unescape
import json
import mimetypes
from pathlib import Path
from typing import NoReturn
import re
import shutil
import subprocess
import sys
from urllib.parse import unquote

from markdown_it import MarkdownIt

PARSER = MarkdownIt('commonmark').enable('table')
INBOX_PAGE_MAX_BYTES = 8 * 1024 * 1024
IMAGE_SOURCE = re.compile(r'(<(?:img|embed)\b[^>]*?\bsrc=")([^"]+)(")')
PICKS_RECORD = re.compile(r'^Composer picks · build (\w+) · ((?:\d+\.\d+)(?: \d+\.\d+)*)$')
WRAPPERS = ('<div align="center">', '</div>')


def fail(message: str) -> NoReturn:
    sys.exit(f'compose-docs: {message}')


def require_pandoc() -> None:
    if shutil.which('pandoc') is None:
        fail('pandoc is not on PATH. Install it (macOS: `brew install pandoc`; others: https://pandoc.org/installing.html) and rerun.')
    subprocess.run(['pandoc', '--version'], stdout=subprocess.DEVNULL, check=True)


def split_blocks(markdown: str) -> list[str]:
    """Return each top-level block's exact source lines, trailing blank lines dropped.

    >>> split_blocks('# A\\n\\n- x\\n- y\\n\\ntext\\n')
    ['# A', '- x\\n- y', 'text']
    """
    lines = markdown.splitlines()
    return [
        '\n'.join(lines[start:end]).rstrip('\n')
        for token in PARSER.parse(markdown)
        if token.level == 0 and token.map and token.nesting >= 0
        for start, end in [token.map]
    ]


@cache
def pandoc(block: str) -> str:
    return subprocess.run(['pandoc', '-f', 'gfm', '-t', 'html5'], input=block.encode(), stdout=subprocess.PIPE, check=True).stdout.decode()


def inline_image(match: re.Match[str], document: Path) -> str:
    source = unescape(match[2])
    if re.match(r'(?i)(https?|data):', source):
        return match[0]
    path = (document.parent / unquote(source)).resolve()
    if not path.is_file():
        fail(f'missing image {path} (referenced as "{source}" in {document})')
    mime = mimetypes.guess_type(path.name)[0]
    if not mime or not mime.startswith('image/'):
        fail(f'not an image type: {path} (referenced in {document})')
    return f'{match[1]}data:{mime};base64,{b64encode(path.read_bytes()).decode()}{match[3]}'


def document_data(document: Path, label: str) -> dict:
    markdown = document.read_text()
    blocks = split_blocks(markdown)
    covered = '\n'.join(blocks).splitlines()
    if [line for line in covered if line.strip()] != [line for line in markdown.splitlines() if line.strip()]:
        fail(f'splitting {document} into blocks lost lines; please report this doc')
    return {'name': label, 'blocks': [{'markdown': block, 'html': render_block(block, document)} for block in blocks]}


def render_block(block: str, document: Path) -> str:
    """Render one block; a centering wrapper line shows as a tappable chip, since alone it renders to nothing."""
    if block in WRAPPERS:
        return f'<code class="wrapper">{escape(block)}</code>'
    return IMAGE_SOURCE.sub(lambda match: inline_image(match, document), pandoc(block))


def seed_picks(record: str, build: str, documents: list[dict]) -> list[list[int]]:
    """Turn a saved picks line from a reply into [doc index, block index] pairs, for docs that still build to its hash."""
    match = PICKS_RECORD.match(record.strip())
    if not match:
        fail(f'--picks takes the reply\'s whole line, "Composer picks · build <hash> · 1.3 2.5", got "{record}"')
    if match[1] != build:
        fail(f'--picks was saved for build {match[1]}, but these docs build to {build}: they changed since, so its block numbers no longer apply')
    pairs = [[int(doc) - 1, int(index)] for doc, index in (pick.split('.') for pick in match[2].split())]
    for doc, index in pairs:
        if not (0 <= doc < len(documents) and 0 <= index < len(documents[doc]['blocks'])):
            fail(f'--picks names {doc + 1}.{index}, which these docs do not have')
    return pairs


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument('docs', nargs='+', type=Path, help='2 or 3 Markdown files')
    parser.add_argument('--labels', help='comma-separated pane labels, one per doc (default: file stems)')
    parser.add_argument('--out', type=Path, default=Path('compose.html'))
    parser.add_argument('--picks', help='start from the "Composer picks · build …" line in a reply, verbatim')
    arguments = parser.parse_args()
    if len(arguments.docs) not in (2, 3):
        fail(f'expected 2 or 3 Markdown files, got {len(arguments.docs)}')
    for document in arguments.docs:
        if not document.is_file():
            fail(f'no such file: {document}')
    labels = arguments.labels.split(',') if arguments.labels else [document.stem for document in arguments.docs]
    if len(labels) != len(arguments.docs):
        fail(f'--labels has {len(labels)} names for {len(arguments.docs)} docs')
    require_pandoc()

    documents = [document_data(document, label) for document, label in zip(arguments.docs, labels, strict=True)]
    data = json.dumps(documents, ensure_ascii=False, separators=(',', ':'))
    build = sha256(data.encode()).hexdigest()[:12]
    seed = seed_picks(arguments.picks, build, documents) if arguments.picks else []
    page = (
        TEMPLATE.replace('/*HASH*/', build)
        .replace('/*SEED*/[]', json.dumps(seed))
        .replace('/*TITLE*/', escape(' · '.join(labels)))
        .replace('/*DATA*/null', data.replace('</', '<\\/'))
    )
    size = len(page.encode())
    if size > INBOX_PAGE_MAX_BYTES:
        fail(f'the page is {size / 1e6:.1f} MB; the Inbox viewer serves HTML pages up to 8 MB. Shrink or drop large images.')
    arguments.out.write_text(page)
    print(f'{arguments.out} · build {build} · {size / 1e3:.0f} KB · blocks {" ".join(str(len(d["blocks"])) for d in documents)}')


TEMPLATE = r'''<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>Compose · /*TITLE*/</title>
<style>
:root {color-scheme: light dark; --paper:#d1d9e0; --pane:#fff; --ink:#1f2328; --muted:#59636e; --line:#d1d9e0; --accent:#0969da; --code:#eff1f3; --pressed-bg:#d3d8de; --pressed-ink:#8c949d}
@media (prefers-color-scheme:dark) {
  :root {--paper:#3d444d; --pane:#151b23; --ink:#f0f6fc; --muted:#9198a1; --line:#3d444d; --accent:#58a6ff; --code:#212830; --pressed-bg:#2a3038; --pressed-ink:#5f6873}
}
* {box-sizing:border-box}
html, body {margin:0; height:100%}
body {color:var(--ink); background:var(--paper); font:clamp(12px, 1.4vw, 15px)/1.45 system-ui,sans-serif}
main {height:100vh; height:100dvh; display:grid; grid-template:minmax(0,1fr) minmax(0,1fr) / minmax(0,1fr) minmax(0,1fr); gap:2px}
/* composed comes first in the DOM: the viewer anchors a native comment to the first match of its quote. */
#composed-quadrant {order:1; position:relative}
/* Two docs: the variants sit side by side for comparison and the composed doc gets the full width below. */
main.docs-2 #composed-quadrant {grid-column:1 / -1}
.quadrant {display:flex; flex-direction:column; min-width:0; min-height:0; background:var(--pane)}
.quadrant > header {padding:3px 8px; font:600 11px/1.5 ui-monospace,monospace; color:var(--accent); background:var(--code); white-space:nowrap; overflow:hidden; text-overflow:ellipsis}
.quadrant > header span {color:var(--muted); font-weight:400}
.scroll {flex:1; min-height:0; overflow:auto; overscroll-behavior:contain; padding:6px 9px 24px; overflow-wrap:anywhere}
.empty {color:var(--muted); font-style:italic; margin-top:8px}
.bar {display:flex; flex-wrap:wrap; gap:4px; padding:5px 6px; border-top:1px solid var(--line); background:var(--code)}
.bar button {flex:1 1 auto; font:600 11px system-ui,sans-serif; padding:6px 4px; border:1px solid var(--line); border-radius:5px; color:var(--ink); background:var(--pane)}
.bar output {flex-basis:100%; font-size:10px; color:var(--muted); min-height:1.3em}
#raw {flex:1; min-height:0; margin:0; padding:6px; border:0; resize:none; font:10.5px/1.4 ui-monospace,monospace; color:var(--ink); background:var(--pane)}
#raw[hidden] {display:none}
.block {position:relative; -webkit-touch-callout:none; margin:0 -5px 3px; padding:3px 5px; border-radius:5px; cursor:pointer; -webkit-tap-highlight-color:transparent; -webkit-user-select:none; user-select:none}
.content > :first-child {margin-top:0}
.content > :last-child {margin-bottom:0}
#composed:has(.block) .empty {display:none}
.block.centered {text-align:center}
.block.pressed {background:var(--pressed-bg); color:var(--pressed-ink); cursor:default}
.block.pressed :is(a, em, blockquote, code, .wrapper) {color:inherit}
.block.pressed img {opacity:.35; filter:grayscale(1)}
.block.flash {outline:2px solid var(--accent)}
.block.commenting {outline:2px solid var(--accent); outline-offset:1px; box-shadow:inset 3px 0 0 var(--accent)}
.block.commenting .content {-webkit-user-select:text; user-select:text}
.quadrant.commenting {outline:2px solid var(--accent); outline-offset:-2px}
.picks-record {position:absolute; width:1px; height:1px; margin:0; overflow:hidden; clip-path:inset(50%); white-space:pre; -webkit-user-select:text; user-select:text}
.quote-text {position:absolute; width:1px; height:1px; overflow:hidden; clip-path:inset(50%); white-space:nowrap}
.origin {float:right; margin:0 0 2px 6px; font:600 9px/1.6 ui-monospace,monospace; color:var(--muted); border:1px solid var(--line); border-radius:3px; padding:0 3px}
.wrapper {font-size:.82em; color:var(--muted); background:none}
.doc h1 {font-size:1.45em; line-height:1.2; margin:6px 0}
.doc h2 {font-size:1.2em; line-height:1.25; margin:8px 0 2px}
.doc h3 {font-size:1.05em; margin:6px 0 2px}
.doc p {margin:0 0 6px}
.doc ul, .doc ol {padding-left:16px; margin:0 0 6px}
.doc li+li {margin-top:2px}
.doc a {color:var(--accent); text-underline-offset:2px}
.doc img {max-width:100%; height:auto; vertical-align:middle}
.doc hr {margin:6px 0; border:0; border-bottom:1px solid var(--line)}
.doc blockquote {margin:0 0 6px; padding:1px 8px; border-left:3px solid var(--line); color:var(--muted)}
.doc blockquote p {margin:0}
.doc code {font:.88em ui-monospace,SFMono-Regular,Consolas,monospace; background:var(--code); border-radius:3px; padding:1px 3px}
.doc pre {margin:0 0 6px; padding:6px; border-radius:5px; background:var(--code); white-space:pre-wrap}
.doc pre code {padding:0; background:none}
.doc table {display:block; overflow:auto; border-collapse:collapse}
.doc :is(td, th) {border:1px solid var(--line); padding:2px 5px}
.doc em {color:var(--muted)}
</style>
</head>
<body>
<main id="grid">
  <section class="quadrant" aria-label="composed" id="composed-quadrant">
    <header id="composed-label">composed</header>
    <div class="scroll doc" id="composed"><p class="empty">Tap blocks in the docs to add them here. Tap a block here to send it back; press and hold it to comment.</p></div>
    <pre id="picks-record" class="picks-record"></pre>
    <textarea id="raw" readonly hidden aria-label="Composed Markdown"></textarea>
    <div class="bar">
      <button type="button" id="copy">Copy Markdown</button>
      <button type="button" id="download">Download .md</button>
      <button type="button" id="toggle-raw">Raw</button>
      <button type="button" id="save-picks">Save picks</button>
      <output id="status"></output>
    </div>
  </section>
</main>
<script>
const DOCS = /*DATA*/null;
const BUILD = '/*HASH*/';
const STORAGE_KEY = `compose-docs:${BUILD}`;
const SEED = /*SEED*/[];
const PICKS_RECORD = /^Composer picks · build (\w+) · ([\d. ]*)$/m;
const WRAPPERS = {'<div align="center">': 1, '</div>': -1};
const TAP_SLOP = 8;
const HOLD_MS = 500;

const grid = document.getElementById('grid');
const composedQuadrant = document.getElementById('composed-quadrant');
const composedView = document.getElementById('composed');
const composedLabel = document.getElementById('composed-label');
const raw = document.getElementById('raw');
const status = document.getElementById('status');
const picksRecord = document.getElementById('picks-record');
const savePicks = document.getElementById('save-picks');
const picksLine = () => `Composer picks · build ${BUILD} · ${composed.map(({doc, index}) => `${doc + 1}.${index}`).join(' ')}`;
let savedPicksLine = null;
let savingPicks = false;

// A sandboxed frame (the Inbox viewer) gets a new opaque origin on every load, so its storage never survives a reload.
const sandboxed = location.protocol !== 'file:' && window.origin === 'null';
let persists = !sandboxed;
let stored = [];
try {
  if (persists) stored = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]');
} catch { persists = false; }

const blockOf = ({doc, index}) => DOCS[doc].blocks[index];
const markdownOf = entry => blockOf(entry).markdown;
let composed = [];
const composedMarkdown = () => composed.length ? composed.map(markdownOf).join('\n\n') + '\n' : '';
const isPressed = (doc, index) => composed.some(entry =>
  entry.doc === doc ? entry.index === index : markdownOf(entry) === DOCS[doc].blocks[index].markdown);

function blockElement(block, dataset, origin) {
  const element = document.createElement('div');
  element.className = 'block';
  element.innerHTML = (origin ? `<span class="origin">${origin}</span>` : '') + `<div class="content">${block.html}</div>`;
  Object.assign(element.dataset, dataset);
  const content = element.lastElementChild;
  if (!content.textContent.trim()) {
    // Gives text-less blocks (images, rules) words for a native comment to quote.
    const quote = document.createElement('span');
    quote.className = 'quote-text';
    quote.textContent = [...content.querySelectorAll('img')].map(image => `Image: ${image.alt}`).join(' ') || 'Horizontal rule';
    content.append(quote);
  }
  return element;
}

function center(entries) {
  let depth = 0;
  for (const {element, block} of entries) {
    const change = WRAPPERS[block.markdown] ?? 0;
    element.classList.toggle('centered', depth + Math.min(change, 0) > 0);
    depth = Math.max(depth + change, 0);
  }
}

const sources = DOCS.map((doc, docIndex) => {
  const quadrant = document.createElement('section');
  quadrant.className = 'quadrant';
  quadrant.setAttribute('aria-label', doc.name);
  quadrant.innerHTML = '<header></header><div class="scroll doc"></div>';
  quadrant.firstElementChild.textContent = `${docIndex + 1} · ${doc.name}`;
  const view = quadrant.lastElementChild;
  const entries = doc.blocks.map((block, index) => ({block, element: blockElement(block, {doc: docIndex, index})}));
  view.append(...entries.map(entry => entry.element));
  center(entries);
  grid.append(quadrant);
  return view;
});

function append(doc, index) {
  const element = blockElement(DOCS[doc].blocks[index], {}, doc + 1);
  composedView.append(element);
  composed.push({doc, index, element});
}

function update() {
  sources.forEach((view, doc) => {
    for (const element of view.children) element.classList.toggle('pressed', isPressed(doc, Number(element.dataset.index)));
  });
  center(composed.map(entry => ({element: entry.element, block: blockOf(entry)})));
  composedLabel.textContent = `composed · ${composed.length} block${composed.length === 1 ? '' : 's'}`;
  raw.value = composedMarkdown();
  picksRecord.textContent = `${picksLine()}\n\n${raw.value}`;
  savePicks.textContent = picksLine() === savedPicksLine ? 'Picks saved' : 'Save picks';
  if (persists) {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(composed.map(({doc, index}) => [doc, index]))); } catch { persists = false; }
  }
  status.textContent = persists ? 'Saved on this device.' : 'This viewer cannot store picks: tap Save picks to keep them in your reply.';
}

function restore(pairs) {
  for (const {element} of composed) element.remove();
  composed = [];
  for (const [doc, index] of pairs) append(doc, index);
  update();
}

function activate(element) {
  if (composedView.contains(element)) {
    composed.splice(composed.findIndex(entry => entry.element === element), 1);
    element.remove();
    update();
    return;
  }
  const doc = Number(element.dataset.doc);
  const index = Number(element.dataset.index);
  if (isPressed(doc, index)) return;
  append(doc, index);
  update();
  element.classList.add('flash');
  setTimeout(() => element.classList.remove('flash'), 250);
  composedView.scrollTop = composedView.scrollHeight;
}

// Selecting the block hands it to the Inbox viewer, which opens its native comment sheet for any selection.
function comment(element) {
  element.classList.add('commenting');
  const range = document.createRange();
  range.selectNodeContents(element.querySelector('.content'));
  getSelection().removeAllRanges();
  getSelection().addRange(range);
}

let pending = null;
const moved = event => Math.hypot(event.clientX - pending.x, event.clientY - pending.y) >= TAP_SLOP;
function cancelPress() {
  clearTimeout(pending?.timer);
  pending = null;
}
document.addEventListener('selectionchange', () => {
  const selection = getSelection();
  const selected = selection.isCollapsed ? null : selection.getRangeAt(0).commonAncestorContainer;
  for (const marked of document.querySelectorAll('.commenting')) marked.classList.toggle('commenting', marked.contains(selected));
  savingPicks &&= picksRecord.contains(selected);
});
grid.addEventListener('pointerdown', event => {
  cancelPress();
  const element = event.target.closest('.scroll .block');
  if (!element) return;
  const press = {element, pointer: event.pointerId, x: event.clientX, y: event.clientY, held: false};
  if (composedView.contains(element)) press.timer = setTimeout(() => { press.held = true; comment(element); }, HOLD_MS);
  pending = press;
});
grid.addEventListener('pointermove', event => {
  if (pending?.pointer === event.pointerId && moved(event)) cancelPress();
});
grid.addEventListener('pointercancel', cancelPress);
grid.addEventListener('pointerup', event => {
  if (pending?.pointer === event.pointerId && !pending.held && !moved(event)) activate(pending.element);
  cancelPress();
});
grid.addEventListener('contextmenu', event => {
  if (event.target.closest('.block')) event.preventDefault();
});
grid.addEventListener('click', event => {
  if (event.target.closest('.block a')) event.preventDefault();
});

function showRaw(visible) {
  raw.hidden = !visible;
  composedView.hidden = visible;
  document.getElementById('toggle-raw').textContent = visible ? 'Rendered' : 'Raw';
  if (visible) raw.select();
}

document.getElementById('toggle-raw').addEventListener('click', () => showRaw(raw.hidden));
document.getElementById('copy').addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(composedMarkdown());
    status.textContent = 'Copied to clipboard.';
  } catch {
    showRaw(true);
    const copied = document.execCommand('copy');
    status.textContent = copied ? 'Copied (fallback).' : 'Clipboard blocked: select the text and copy it.';
  }
});
document.getElementById('download').addEventListener('click', () => {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([composedMarkdown()], {type: 'text/markdown'}));
  link.download = 'composed.md';
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), 10000);
  if (sandboxed) showRaw(true);
  status.textContent = sandboxed ? 'This viewer may block downloads: the Markdown is in Raw.' : 'Download started.';
});

// The viewer re-offers its unsent comments to the page on every load, so a saved picks record restores the picks after a reload.
// It also tells the page when a comment is saved, which marks the current picks as saved.
window.addEventListener('message', event => {
  if (event.data?.type === 'plannotator-bridge-create-mark' && savingPicks) {
    savedPicksLine = picksLine();
    update();
  }
  if (event.data?.type !== 'plannotator-bridge-find-and-mark') return;
  const record = PICKS_RECORD.exec(event.data.originalText ?? '');
  if (record?.[1] !== BUILD) return;
  restore(record[2].split(' ').filter(Boolean).map(pick => pick.split('.').map(Number)).map(([doc, index]) => [doc - 1, index]));
  savedPicksLine = picksLine();
  update();
  status.textContent = 'Picks restored from your saved picks comment.';
});
savePicks.addEventListener('click', () => {
  savingPicks = true;
  composedQuadrant.classList.add('commenting');
  const range = document.createRange();
  range.selectNodeContents(picksRecord);
  getSelection().removeAllRanges();
  getSelection().addRange(range);
  status.textContent = persists ? 'Saved on this device; Save picks only opens a comment inside the Inbox.' : 'Type a word in the comment and tap Comment: your picks go with it.';
});

grid.classList.add(`docs-${DOCS.length}`);
restore(stored.length ? stored : SEED);
</script>
</body>
</html>
'''


if __name__ == '__main__':
    main()
