// Shell access to lib/pi.mjs: read a Pi session's live context or its context windows, or apply saved context-edit decisions.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { open } from '../lib/pi.mjs';

const USAGE = `usage:
  node pi_context_edit.mjs dump SESSION OUT_DIR
  node pi_context_edit.mjs apply SESSION DECISIONS.json [--dry-run] [--to COPY.jsonl] [--marker JSON]
  node pi_context_edit.mjs windows SESSION [--list] [--window K] [--preview N] [--text] [--out FILE.html]

SESSION is a path or a unique session-ID prefix.
dump   writes OUT_DIR/context.md (readable, with entry IDs) and OUT_DIR/outline.txt (one line per entry).
apply  applies Draft decisions, [{targetId, replacement}], where replacement null omits the entry.
       In place after a verified backup, or to a new --to file.
windows writes an HTML page of what window K's snapshot was compiled of (default: the latest window), and prints its path.
       --list prints the window boundaries instead; --text prints the view as plain text; --preview clips previews (default 60).`;

function dump(reference, directory) {
  const context = open(reference).context();
  mkdirSync(directory, { recursive: true });
  writeFileSync(join(directory, 'context.md'), context.render());
  writeFileSync(join(directory, 'outline.txt'), context.outline() + '\n');
  return { items: context.length, estimatedTokens: context.tokens, directory };
}

const valueOf = (options, flag) => options.includes(flag) ? options[options.indexOf(flag) + 1] : undefined;

function apply(reference, decisionsPath, options) {
  const draft = open(reference).edit(JSON.parse(readFileSync(decisionsPath, 'utf8')));
  const report = draft.check().report();
  if (options.includes('--dry-run')) return { dryRun: true, ...report };
  return { ...report, ...draft.apply({ to: valueOf(options, '--to'), marker: JSON.parse(valueOf(options, '--marker') ?? '{}') }) };
}

function windows(reference, options) {
  const session = open(reference);
  const all = session.windows();
  if (options.includes('--list')) {
    const latest = all.at(-1).context();
    return ['window  start             kind        created  visible  still-visible-now', ...all.map(window => [
      String(window.index).padStart(6), window.timestamp.slice(0, 16).replace('T', ' ').padEnd(16),
      (window.kind === 'edits' ? `edits x${window.edits}` : window.kind).padEnd(11),
      String(window.created.length).padStart(7), String(window.context().length).padStart(8),
      String(window.created.filter(entry => latest.byId.has(entry.id)).length).padStart(18),
    ].join('  '))].join('\n');
  }
  const window = all[Number(valueOf(options, '--window') ?? all.length) - 1];
  if (!window) throw new Error(`No window ${valueOf(options, '--window')}; the session has windows 1 to ${all.length}`);
  const preview = Number(valueOf(options, '--preview') ?? 60);
  if (options.includes('--text')) return window.text({ preview });
  const out = valueOf(options, '--out') ?? join(tmpdir(), `pi-context-window-${session.id.slice(0, 13)}-${window.index}.html`);
  writeFileSync(out, window.html({ preview }));
  return out;
}

if (import.meta.main) {
  const [command, reference, ...rest] = process.argv.slice(2);
  const [target, ...options] = rest;
  const commands = { dump: () => dump(reference, target), apply: () => apply(reference, target, options), windows: () => windows(reference, rest) };
  if (!commands[command] || !reference || (command !== 'windows' && !target)) {
    console.error(USAGE);
    process.exitCode = 2;
  } else {
    try {
      const output = commands[command]();
      console.log(typeof output === 'string' ? output : JSON.stringify(output, null, 1));
    } catch (error) {
      console.error(error.message);
      process.exitCode = 1;
    }
  }
}
