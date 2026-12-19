import assert from 'node:assert/strict';
import { appendFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { buildSessionContext } from '/opt/homebrew/lib/node_modules/@earendil-works/pi-coding-agent/dist/core/session-manager.js';
import { join } from 'node:path';
import test from 'node:test';
import { changeOf, fileReference, open, skeleton } from '../lib/pi.mjs';

const timestamp = '2026-11-01T08:00:00.000Z';
const at = Date.parse(timestamp);
const usage = { input: 10, output: 5, cacheRead: 0, cacheWrite: 0, totalTokens: 15, cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 } };
const assistant = content => ({ role: 'assistant', content, provider: 'anthropic', api: 'anthropic-messages', model: 'claude-opus-5-5', timestamp: at, usage, stopReason: 'stop' });
const user = text => ({ role: 'user', content: [{ type: 'text', text }], timestamp: at });
const header = id => ({ type: 'session', version: 3, id, timestamp, cwd: '/tmp/project' });
const chain = records => records.map(([id, fields], index) => ({ id, parentId: index === 0 ? null : records[index - 1][0], timestamp, ...fields }));
const ENTRIES = chain([
  ['model', { type: 'model_change', provider: 'anthropic', modelId: 'claude-opus-5-5' }],
  ['system', { type: 'message', message: { role: 'system', content: 'You are a fixture.', timestamp: at } }],
  ['question', { type: 'message', message: user('Why is the tree slow?') }],
  ['call', { type: 'message', message: assistant([{ type: 'thinking', thinking: 'Measure first.', thinkingSignature: 'signed' }, { type: 'toolCall', id: 'tool-1', name: 'bash', arguments: { command: 'time herdr-tree session list' } }]) }],
  ['result', { type: 'message', message: { role: 'toolResult', toolCallId: 'tool-1', toolName: 'bash', content: [{ type: 'text', text: 'real 1.3s '.repeat(300) }], isError: false, timestamp: at } }],
  ['bash', { type: 'message', message: { role: 'bashExecution', command: 'pwd', output: '/tmp/project', exitCode: 0, timestamp: at } }],
  ['tick', { type: 'custom_message', customType: 'pi-time-sense', content: 'It is 10:00.', display: false }],
  ['answer', { type: 'message', message: assistant([{ type: 'text', text: 'Reading every session file takes 1.3 s.' }]) }],
  ['followup', { type: 'message', message: user('Make it faster.') }],
  ['final', { type: 'message', message: assistant([{ type: 'text', text: 'Read the daemon snapshot instead.' }]) }],
]);

function fixture(t, { id = '01a19999-aaaa-7000-8000-000000000001', entries = ENTRIES, finalNewline = true } = {}) {
  const directory = mkdtempSync(join(tmpdir(), 'pi-lib-'));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  const sessions = join(directory, 'sessions');
  mkdirSync(join(sessions, '--tmp-project--'), { recursive: true });
  const path = join(sessions, '--tmp-project--', `2026-11-01T08-00-00-000Z_${id}.jsonl`);
  const text = [header(id), ...entries].map(entry => JSON.stringify(entry)).join('\n');
  writeFileSync(path, finalNewline ? text + '\n' : text);
  return { directory, sessions, path, bytes: readFileSync(path) };
}

test('open finds a session by path or by a unique ID prefix, and fails loudly otherwise', t => {
  const { sessions, path } = fixture(t);
  assert.equal(open(path).id, '01a19999-aaaa-7000-8000-000000000001');
  assert.equal(open('01a19999-aaaa', { sessionsDirectory: sessions }).path, path);
  writeFileSync(join(sessions, '--tmp-project--', '2026-11-01T08-00-01-000Z_01a19999-bbbb-7000-8000-000000000002.jsonl'), JSON.stringify(header('01a19999-bbbb-7000-8000-000000000002')) + '\n');
  assert.throws(() => open('01a19999', { sessionsDirectory: sessions }), /ambiguous/);
  assert.throws(() => open('01a1ffff', { sessionsDirectory: sessions }), /No Pi session matches/);
});

test('reading never modifies a session, and broken files fail before any use', t => {
  const { path, bytes } = fixture(t, { finalNewline: false });
  assert.equal(open(path).entries.length, ENTRIES.length);
  assert(readFileSync(path).equals(bytes), 'Pi repairs a missing final newline on load; the library must not');
  for (const [text, message] of [
    [JSON.stringify(header('x')) + '\n{not json\n', /Malformed JSON on line 2/],
    [JSON.stringify({ ...header('x'), version: 2 }) + '\n', /native Pi v3/],
    [[header('x'), ...chain([['a', { type: 'message', message: user('one') }]]), { type: 'message', id: 'b', parentId: 'missing', timestamp, message: user('two') }].map(entry => JSON.stringify(entry)).join('\n'), /archive entry "b"/],
  ]) {
    writeFileSync(path, text);
    assert.throws(() => open(path), message);
  }
});

test('the context lists model-visible entries with their roles, edit rights and tool exchanges', t => {
  const context = open(fixture(t).path).context();
  assert.deepEqual(context.ids, ['system', 'question', 'call', 'result', 'bash', 'tick', 'answer', 'followup', 'final']);
  assert.deepEqual(context.where(item => !item.editable).ids, ['system', 'bash']);
  assert.deepEqual(context.item('call').toolCalls, ['tool-1']);
  assert.equal(context.item('result').answers, 'tool-1');
  assert.equal(context.usage.totalTokens, 15);
  assert(context.tokens > context.item('result').tokens);
  assert.match(context.outline(), /^call +assistant +\d+t/m);
  const rendered = context.render({ clip: 40 });
  assert.match(rendered, /### \[call\] assistant ~\d+t .*\n<thinking signature=6 chars>\nMeasure first\.\n<\/thinking>\n→ toolCall bash id=tool-1\n  command: time herdr-tree session list/);
  assert.match(rendered, /### \[bash\] bashExecution .*\n\$ pwd\n\/tmp\/project/);
  assert.match(rendered, /real 1\.3s real 1\.3s real 1\.3s real 1\.3s … \[\+2960 chars\]/);
  assert.match(rendered, /\[system prompt: 18 chars\]/);
});

test('selections chain, keep context order, and complete tool exchanges', t => {
  const context = open(fixture(t).path).context();
  assert.deepEqual(context.between('call', 'tick').ids, ['call', 'result', 'bash', 'tick']);
  assert.throws(() => context.between('tick', 'call'), /comes after/);
  assert.deepEqual(context.between('call', 'tick').editable().except('result').ids, ['call', 'tick']);
  assert.deepEqual(context.roles('user').ids, ['question', 'followup']);
  assert.deepEqual(context.custom('pi-time-sense').ids, ['tick']);
  assert.deepEqual(context.find('1.3 s').ids, ['answer']);
  assert.deepEqual(context.find(/daemon/).ids, ['final']);
  assert.deepEqual(context.largest(1).ids, ['result']);
  assert.deepEqual(context.where(item => item.id === 'result').complete().ids, ['call', 'result']);
  assert.deepEqual(context.where(item => item.id === 'call').complete().ids, ['call', 'result']);
});

test('a draft collects decisions, previews them, and reports what they save', t => {
  const session = open(fixture(t).path);
  const draft = session.edit()
    .omit(session.context().between('call', 'result'), 'tick')
    .replace('answer', 'Measured: 1.3 s.')
    .rewrite('final', content => [...content, { type: 'text', text: 'Then measure again.' }])
    .omit('followup')
    .keep('followup');
  assert.deepEqual(draft.decisions.map(({ targetId }) => targetId), ['call', 'result', 'tick', 'answer', 'final']);
  const preview = draft.context();
  assert.deepEqual(preview.ids, ['system', 'question', 'bash', 'answer', 'followup', 'final']);
  assert.deepEqual(preview.item('answer').content, [{ type: 'text', text: 'Measured: 1.3 s.' }]);
  assert(preview.item('answer').edited);
  assert.equal(preview.item('final').content.at(-1).text, 'Then measure again.');
  const report = draft.report();
  assert.deepEqual([report.omitted, report.replaced, report.items.before, report.items.after], [3, 2, 9, 6]);
  assert(report.estimatedTokens.after < report.estimatedTokens.before);
  assert.throws(() => session.edit().omit('call').rewrite('call', content => content), /omitted/);
  assert.throws(() => session.edit().omit('bash'), /bashExecution entry/);
  assert.throws(() => session.edit().omit('model'), /not in the model context/);
});

test('check refuses an orphaned tool exchange and a context that starts with the assistant', t => {
  const session = open(fixture(t).path);
  assert.throws(() => session.edit().omit('result').check(), /Tool call tool-1 in call has no result/);
  assert.throws(() => session.edit().omit('call').check(), /Tool result result answers tool-1, which has no call/);
  assert.throws(() => session.edit().omit('question').check(), /start with an assistant message/);
  assert.doesNotThrow(() => session.edit().omit('question', 'call', 'result').check(), 'Pi sends a Bash execution as a user message');
});

test('apply appends checked edits in place after a verified backup, and Pi reloads the preview', t => {
  const { path, bytes } = fixture(t);
  const draft = open(path).edit().omit('call', 'result', 'tick');
  const preview = draft.context().messages;
  const result = draft.apply({ marker: { pass: 7 } });
  assert.equal(result.backup, `${path}.backup-0`);
  assert(readFileSync(result.backup).equals(bytes));
  assert(readFileSync(path).subarray(0, bytes.length).equals(bytes), 'Stored history must survive byte for byte');
  const reopened = open(path);
  assert.deepEqual(reopened.context().messages, preview);
  assert.equal(reopened.entry('result').message.content[0].text.length, 3000, 'Omitted entries stay inspectable in the archive');
  const marker = reopened.entries.at(-1);
  assert.equal(marker.customType, 'smart-compact-context-edits');
  assert.deepEqual([marker.data.pass, marker.data.edits, marker.data.leafBefore], [7, 3, 'final']);
  assert.equal(reopened.edit().replace('answer', 'Again').apply().backup, `${path}.backup-1`);
  assert.deepEqual(reopened.check().abandoned, 0);
});

test('offline operations leave the input unchanged and report the folded result', t => {
  const { path, bytes, directory } = fixture(t);
  const session = open(path);
  const change = session.operations([{ fold: 'call.c0', note: 'private' }, { id: 'final', replacement: 'Read the snapshot.' }]);
  assert.deepEqual(change.effects, ['fold call.c0: also removes its result result']);
  change.check();
  assert.deepEqual(readFileSync(path), bytes);
  assert(!existsSync(path + '.backup-0'));
  assert(session.context().byId.has('result'));
  const copy = join(directory, 'copy.jsonl');
  change.apply({ to: copy });
  const reopened = open(copy);
  assert.deepEqual(reopened.context().messages, change.context.messages);
  assert.deepEqual(reopened.entries.slice(session.entries.length), change.entries);
  assert(!reopened.context().byId.has('result'));
  assert.deepEqual(reopened.context().item('call').content.map(block => block.type), ['thinking']);
  assert(!JSON.stringify(reopened.context().messages).includes('private'));
  assert.equal(reopened.context().item('final').text, 'Read the snapshot.');
  assert.deepEqual(readFileSync(path), bytes);
  assert.throws(() => change.apply({ to: copy }), /EEXIST/);
});

test('offline operations reject invalid final order, stranded results, stale writes and conflicting edits', t => {
  const { path, bytes } = fixture(t);
  const session = open(path);
  assert.throws(() => session.operations([{ fold: 'call.c0', note: 'n' }, { id: 'result', replacement: 'trimmed' }]), /Operation 2 .*result.*operation 1.*call\.c0/);
  assert.throws(() => session.operations([{ id: 'question', replacement: null }]).check(), /start with/);
  assert.throws(() => session.operations([{ id: 'call', replacement: 'no call' }]).check(), /lose its call|no call/);
  assert.doesNotThrow(() => session.operations([{ id: 'call', replacement: 'no call' }, { id: 'result', replacement: null }]).check());
  const change = session.operations([{ id: 'final', replacement: 'short' }]);
  assert.deepEqual(readFileSync(path), bytes);
  appendFileSync(path, '\\n');
  assert.throws(() => change.apply(), /changed since/);
  assert(!existsSync(path + '.backup-0'));
});

test('range recovery survives reloading and restoring the summary carrier alone', t => {
  const { path } = fixture(t);
  const change = open(path).operations([{ foldRange: { from: 'tick', to: 'followup', note: 'fit only', summary: 'bottom line' } }]);
  const record = change.entries.find(entry => entry.type === 'custom');
  assert.deepEqual(record.data.members, ['tick', 'answer', 'followup']);
  assert.equal(record.data.note, 'fit only');
  assert.equal(change.context.item('tick').text, 'bottom line');
  assert(!JSON.stringify(change.context.messages).includes('fit only'));
  change.apply();
  const partial = open(path).operations([{ restore: 'tick' }, { id: 'tick', replacement: 'shorter' }]);
  assert.equal(partial.context.item('tick').text, 'shorter');
  assert.equal(partial.entries.filter(e => e.targetId === 'tick').length, 1);
  assert(!partial.context.byId.has('answer'));
  partial.apply();
  const reopened = open(path);
  const full = reopened.operations([{ restoreRange: record.id }]);
  assert.deepEqual(full.context.between('tick', 'followup').ids, ['tick', 'answer', 'followup']);
  assert.equal(full.context.item('tick').text, 'It is 10:00.');
});

test('a stopped session cannot revive a hidden call with no result', t => {
  const entries = chain([
    ['ask', { type: 'message', message: user('start') }],
    ['missing', { type: 'message', message: ENTRIES[3].message }],
    ['hidden', { type: 'context_edit', targetId: 'missing', replacement: null }],
    ['next', { type: 'message', message: user('next') }],
    ['done', { type: 'message', message: assistant([{ type: 'text', text: 'done' }]) }],
  ]);
  const { path, bytes } = fixture(t, { entries });
  const session = open(path);
  session.check();
  assert.throws(() => session.operations([{ restore: 'missing' }]).apply(), /missing\.c0 would lose its result/);
  assert.deepEqual(readFileSync(path), bytes);
  assert(!existsSync(path + '.backup-0'));
});

test('an operation snapshots arguments and refuses values that would change in JSON', t => {
  const { path, bytes } = fixture(t);
  const session = open(path);
  const parameters = { command: 'old' };
  const operation = { id: 'call.c0', replacement: { arguments: parameters } };
  const change = session.operations([operation]).check();
  parameters.command = 'new';
  assert.equal(change.context.item('call').content[1].arguments.command, 'old');
  parameters.command = NaN;
  assert.throws(() => session.operations([operation]), /JSON/);
  assert.deepEqual(readFileSync(path), bytes);
});

test('operations do not write an empty batch and validate only messages Pi actually replays', t => {
  const entries = ENTRIES.map(e => e.id === 'call' ? { ...e, message: { ...e.message, stopReason: 'aborted' } } :
    e.id === 'result' ? { ...e, message: user('retry') } : e);
  const { path } = fixture(t, { entries });
  const session = open(path);
  assert.throws(() => session.operations([{ restore: 'question' }]).apply(), /Nothing to apply/);
  assert(!existsSync(path + '.backup-0'));
  assert.doesNotThrow(() => session.operations([{ id: 'question', replacement: null }]).check());
});

test('hidden Bash is not the first user and a visible notice cannot interrupt a tool exchange', t => {
  const entries = ENTRIES.map(e => e.id === 'system' ? { ...e, message: { ...ENTRIES[5].message, excludeFromContext: true } } : e);
  const { path } = fixture(t, { entries });
  assert.throws(() => open(path).operations([{ id: 'question', replacement: null }]).check(), /start with/);
  const interrupted = chain([ENTRIES[2], ENTRIES[3], ENTRIES[6], ENTRIES[4], ENTRIES[7], { id: 'hide', type: 'context_edit', targetId: 'tick', replacement: null }]
    .map(({ id, parentId, ...entry }) => [id, entry]));
  writeFileSync(path, [header('test'), ...interrupted].map(e => JSON.stringify(e)).join('\n') + '\n');
  assert.throws(() => open(path).operations([{ restore: 'tick' }]).check(), /lose its call/);
});

test('offline operations reject an intervening system entry between assistant messages', t => {
  const entries = ENTRIES.map(e => e.id === 'followup' ? { ...e, message: { role: 'system', content: 'update', timestamp: at } } : e);
  const { path } = fixture(t, { entries });
  assert.throws(() => open(path).operations([{ id: 'answer', replacement: 'x' }]).check(), /system entry followup/);
});

test('apply refuses a session that changed after it was opened, before writing anything', t => {
  const { path } = fixture(t);
  const session = open(path);
  appendFileSync(path, JSON.stringify({ type: 'message', id: 'late', parentId: 'final', timestamp, message: user('Late') }) + '\n');
  const changed = readFileSync(path);
  assert.throws(() => session.edit().omit('tick').apply(), /changed since it was opened/);
  assert(readFileSync(path).equals(changed));
  assert(!existsSync(`${path}.backup-0`));
});

test('apply can write a reviewed copy instead, and never overwrites a file', t => {
  const { directory, path, bytes } = fixture(t);
  const copy = join(directory, 'copy.jsonl');
  const draft = open(path).edit().omit('tick');
  draft.apply({ to: copy });
  assert(readFileSync(path).equals(bytes), 'The source must stay untouched');
  assert.deepEqual(open(copy).context().ids, ['system', 'question', 'call', 'result', 'bash', 'answer', 'followup', 'final']);
  assert.throws(() => draft.apply({ to: copy }), { code: 'EEXIST' });
});

test('saved decisions restore the same draft', t => {
  const { directory, path } = fixture(t);
  const saved = join(directory, 'decisions.json');
  const draft = open(path).edit().omit('tick').replace('answer', 'Short').save(saved);
  assert.deepEqual(open(path).edit(JSON.parse(readFileSync(saved, 'utf8'))).decisions, draft.decisions);
});

test('install puts prepared messages on a new root and keeps the archive', t => {
  const { directory, path } = fixture(t);
  const output = join(directory, 'installed.jsonl');
  open(path).install([user('Only this question')]).apply({ to: output });
  const installed = open(output);
  assert.deepEqual(installed.context().messages, [user('Only this question')]);
  assert(installed.entry('result'), 'The old context stays in the archive');
  assert.throws(() => open(path).install([{ role: 'typo' }]), /Prepared message 0 has an unsupported role/);
});

test('wire converts the context through Pi for the session model', async t => {
  const context = open(fixture(t).path).context();
  const messages = await context.wire();
  assert.equal(messages.at(-1).content[0].text, 'Read the daemon snapshot instead.');
  await assert.rejects(context.wire({ provider: 'anthropic', modelId: 'no-such-model' }), /does not know the model/);
});

const DOCUMENT = 'Design doc line.\n'.repeat(200);
const SECTION = 'Shared section line.\n'.repeat(80);
const IMAGE = 'iVBOR'.repeat(400);
const result = (toolCallId, toolName, text) => ({ role: 'toolResult', toolCallId, toolName, content: [{ type: 'text', text }], isError: false, timestamp: at });
const picture = { type: 'image', data: IMAGE, mimeType: 'image/png' };
const DUPLICATES = chain([
  ['question', { type: 'message', message: user('Write the doc.') }],
  ['write', { type: 'message', message: assistant([{ type: 'thinking', thinking: DOCUMENT, thinkingSignature: 'signed' }, { type: 'toolCall', id: 'w1', name: 'write', arguments: { path: 'doc.md', content: DOCUMENT } }]) }],
  ['written', { type: 'message', message: result('w1', 'write', 'Wrote doc.md') }],
  ['read', { type: 'message', message: assistant([{ type: 'toolCall', id: 'r1', name: 'read', arguments: { path: 'doc.md' } }]) }],
  ['readResult', { type: 'message', message: result('r1', 'read', DOCUMENT) }],
  ['screenshot', { type: 'message', message: { role: 'user', content: [picture, { type: 'text', text: 'First shot' }], timestamp: at } }],
  ['screenshotAgain', { type: 'message', message: { role: 'user', content: [picture, { type: 'text', text: 'Second shot' }], timestamp: at } }],
  ['sectionA', { type: 'message', message: assistant([{ type: 'text', text: `Output:\n${SECTION}\nTail A` }]) }],
  ['sectionB', { type: 'message', message: user(`Header\n${SECTION}\nTail B`) }],
  ['answer', { type: 'message', message: assistant([{ type: 'text', text: 'Done.' }]) }],
]);

test('duplicateStrings groups exact repeats wherever they sit, but never inside signed thinking or images', t => {
  const context = open(fixture(t, { entries: DUPLICATES }).path).context();
  const groups = context.duplicateStrings({ minLength: 1000 });
  assert.deepEqual(groups.map(({ length, locations }) => ({ length, locations })), [{
    length: DOCUMENT.length,
    locations: [
      { entryId: 'write', path: ['content', 1, 'arguments', 'content'] },
      { entryId: 'readResult', path: ['content', 0, 'text'] },
    ],
  }], 'Expected one group: the written and read document, without its thinking copy, the repeated image, or the section embedded in larger strings');
  assert.deepEqual(context.duplicateStrings({ minLength: DOCUMENT.length + 1 }), []);
});

test('dedupe keeps the last copy as a marked anchor and points every earlier repeat at it', t => {
  const session = open(fixture(t, { entries: DUPLICATES }).path);
  const [group] = session.context().duplicateStrings({ minLength: 1000 });
  const preview = session.edit().dedupe(group).check().context();
  assert.equal(preview.item('readResult').content[0].text, `[Payload readResult:1]\n${DOCUMENT}\n[/Payload]`, 'The later read must survive in full');
  assert.equal(preview.item('write').content[1].arguments.content, '[Exact duplicate of payload readResult:1.]', 'The earlier write must point at the later read');
  assert.deepEqual(preview.item('write').content[0], { type: 'thinking', thinking: DOCUMENT, thinkingSignature: 'signed' }, 'Signed thinking must stay byte for byte');
  assert.throws(() => session.edit().dedupe([group.locations[0], { entryId: 'answer', path: ['content', 0, 'text'] }]), /not byte-identical/);
  assert.throws(() => session.edit().dedupe([{ entryId: 'write', path: ['content', 0, 'thinking'] }, group.locations[1]]), /thinking block/);
});

test('dedupePassage links a passage shared by larger strings and keeps the text around it', t => {
  const session = open(fixture(t, { entries: DUPLICATES }).path);
  const context = session.context();
  const start = context.item('sectionA').content[0].text.indexOf(SECTION);
  const passage = { entryId: 'sectionA', path: ['content', 0, 'text'], start, end: start + SECTION.length };
  const preview = session.edit().dedupePassage(passage, { within: context }).check().context();
  assert.equal(preview.item('sectionA').content[0].text, `Output:\n[Payload sectionA:1]\n${SECTION}\n[/Payload]\nTail A`);
  assert.equal(preview.item('sectionB').content[0].text, 'Header\n[Exact duplicate of payload sectionA:1.]\nTail B');
  assert.throws(() => session.edit().dedupePassage({ ...passage, end: passage.end + '\nTail A'.length }, { within: context }), /nowhere else/);
  assert.throws(() => session.edit().dedupePassage({ ...passage, end: passage.end + 99 }, { within: context }), /out of range/);
});

test('a draft refuses a payload reference whose anchor leaves the context', t => {
  const session = open(fixture(t, { entries: DUPLICATES }).path);
  const context = session.context();
  const start = context.item('sectionA').content[0].text.indexOf(SECTION);
  const draft = session.edit().dedupePassage({ entryId: 'sectionA', path: ['content', 0, 'text'], start, end: start + SECTION.length }, { within: context }).omit('sectionA');
  assert.throws(() => draft.check(), /payload sectionA:1, which is not in the context/);
  assert.throws(() => draft.apply(), /payload sectionA:1, which is not in the context/);
});

test('notation helpers escape attribute values', () => {
  assert.equal(skeleton({ name: 'bash', command: 'a && b', purpose: 'Say "hi"', outcome: '<ok>' }), '<tool-skeleton name="bash" command="a &amp;&amp; b" purpose="Say &quot;hi&quot;" outcome="&lt;ok&gt;"/>');
  assert.equal(fileReference('Read', 'src/a.py', 'r1'), '<Read path="src/a.py" id="r1"/>');
});

const WINDOWED = chain([
  ['question', { type: 'message', message: user('Why is the tree slow?') }],
  ['call', { type: 'message', message: assistant([{ type: 'toolCall', id: 'tool-1', name: 'bash', arguments: { command: 'time herdr-tree session list' } }]) }],
  ['result', { type: 'message', message: result('tool-1', 'bash', 'real 1.3s') }],
  ['answer', { type: 'message', message: assistant([{ type: 'text', text: 'Reading every session file takes 1.3 s.' }]) }],
  ['omitCall', { type: 'context_edit', targetId: 'call', replacement: null }],
  ['omitResult', { type: 'context_edit', targetId: 'result', replacement: null }],
  ['bookkeeping', { type: 'custom', customType: 'some-extension', data: {} }],
  ['summarize', { type: 'context_edit', targetId: 'answer', replacement: { content: [{ type: 'text', text: 'Measured: 1.3 s.' }] } }],
  ['rewordQuestion', { type: 'context_edit', targetId: 'question', replacement: { content: [{ type: 'text', text: 'Slow tree?' }] } }],
  ['restoreQuestion', { type: 'context_edit', targetId: 'question', replacement: { content: [{ type: 'text', text: 'Why is the tree slow?' }] } }],
  ['followup', { type: 'message', message: user('Make it faster.') }],
  ['final', { type: 'message', message: assistant([{ type: 'text', text: 'Read the daemon snapshot instead.' }]) }],
  ['lone', { type: 'context_edit', targetId: 'final', replacement: { content: [{ type: 'text', text: 'Use the snapshot.' }] } }],
  ['compaction', { type: 'compaction', summary: 'We made the tree fast.', firstKeptEntryId: 'final', tokensBefore: 100 }],
  ['after', { type: 'message', message: user('Thanks.') }],
]);

test('windows split at compactions and at edit series, which bookkeeping entries do not interrupt', t => {
  const windows = open(fixture(t, { entries: WINDOWED }).path).windows();
  assert.deepEqual(windows.map(({ index, kind, edits }) => [index, kind, edits]), [[1, 'start', 0], [2, 'edits', 5], [3, 'edits', 1], [4, 'compaction', 0]]);
  assert.deepEqual(windows.map(window => window.created.map(entry => entry.id)), [['question', 'call', 'result', 'answer'], ['followup', 'final'], [], ['compaction', 'after']]);
  assert.deepEqual(windows[1].context().ids, ['question', 'answer', 'followup', 'final']);
  assert.deepEqual(windows.at(-1).context().ids, open(fixture(t, { entries: WINDOWED }).path).context().ids, 'The latest snapshot is what the model receives now');
});

test('a window view lists what each earlier window still contributes, and marks replaced entries Summarized', t => {
  const windows = open(fixture(t, { entries: WINDOWED }).path).windows();
  assert.equal(windows[1].text({ preview: 12 }), [
    '--- Window 1 ---',
    'question [ user message: Why is the… ]',
    '... 2 entries ...',
    'answer [ agent response: Reading eve… ] _Summarized_',
    '--- Window 2 ---',
    '... all 2 entries in this window ...',
  ].join('\n'), 'A restored entry is not Summarized; omitted entries fold into one run');
  assert.equal(windows[3].text(), [
    '--- Window 1 ---',
    '... 4 entries ...',
    '--- Window 2 ---',
    '... 1 entry ...',
    'final [ agent response: Read the daemon snapshot instead. ] _Summarized_',
    '--- Window 3 ---',
    '--- Window 4 ---',
    '... all 2 entries in this window ...',
  ].join('\n'));
  const html = windows[3].html();
  assert.match(html, /<h2>--- Window 2 ---<\/h2>\n<p class="run">\.\.\. 1 entry \.\.\.<\/p>\n<p><span class="id">final<\/span>/);
  assert.doesNotMatch(html, /<script|https?:/, 'The page is self-contained and static');
});

const REPLY = 'Plannotator Inbox: Coordination (msg_1)\nThis is a user reply from Plannotator Inbox.\n[Thread msg_0: 9 messages, nothing open]\n\nShip it on Sunday.\n\n[for context: read_thread]';

test('a Plannotator reply that only lost whole wrapper lines is Inbox-trimmed; any other change is Summarized', () => {
  assert.equal(changeOf(REPLY, 'Plannotator Inbox: Coordination (msg_1)\n\nShip it on Sunday.'), 'Inbox-trimmed');
  assert.equal(changeOf(REPLY, 'Plannotator Inbox: Coordination (msg_1)\n\nShip it soon.'), 'Summarized', 'A changed line may change the person\'s words');
  assert.equal(changeOf(REPLY, '[Folded. Span: the Sunday release.] Gilad approved shipping.'), 'Summarized', 'A fold note replaces the reply');
  assert.equal(changeOf('Line one.\nLine two.', 'Line one.'), 'Summarized', 'Only Inbox replies are Inbox-trimmed');
  assert.equal(changeOf(REPLY, [{ type: 'text', text: REPLY }]), null, 'A restored entry is unchanged');
});

const REAL_SESSION = join(homedir(), '.pi/agent/sessions/--Users-giladbarnea-clients-avidor--/2026-12-10T20-59-13-044Z_01a261c0-c512-70a5-b84d-ec74853214f3.jsonl');

test('on a long real session, the latest view shows exactly the model context, in order', { skip: !existsSync(REAL_SESSION) && 'real session not on this machine' }, () => {
  const session = open(REAL_SESSION);
  const latest = session.windows().at(-1);
  const shown = latest.composition().flatMap(({ entries }) => entries.filter(({ item }) => item).map(({ entry }) => entry.id));
  assert.deepEqual(shown, session.context().ids);
  const piMessages = buildSessionContext(session.entries).messages.length;
  assert.equal(latest.composition().flatMap(({ entries }) => entries.filter(({ item }) => item)).reduce((total, { item }) => total + item.messages.length, 0), piMessages);
});
