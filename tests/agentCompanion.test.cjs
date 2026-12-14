// Run with: node --test tests/agentCompanion.test.cjs
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const ts = require('typescript');
const messages = require('../locales/zh-CN.json');

function translate(key, params = {}) {
  const message = key.split('.').reduce((value, part) => value?.[part], messages) ?? key;
  return message.replace(/\{(\w+)\}/g, (match, name) => params[name] ?? match);
}

function compile(name) {
  return ts.transpileModule(
    fs.readFileSync(path.join(__dirname, '../src', name), 'utf8'),
    { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } },
  ).outputText;
}
const code = compile('agentCompanion.ts');
const labels = { exports: {} };
vm.runInNewContext(compile('agentCompanionLabel.ts'), labels);

function element(animate) {
  const classes = new Set();
  return {
    dataset: {}, children: [], parent: null, text: '',
    style: { setProperty() {} }, setAttribute(name, value) { this[name] = value; },
    getAnimations: () => [], animate,
    getBoundingClientRect: () => ({ left: 0, top: 0, bottom: 22, width: 110, height: 22 }),
    get isConnected() { return Boolean(this.parent); },
    classList: { toggle: (name, on) => on ? classes.add(name) : classes.delete(name), add: x => classes.add(x), remove: x => classes.delete(x), contains: x => classes.has(x) },
    get textContent() { return this.text + this.children.map(child => child.textContent).join(''); },
    set textContent(value) { this.text = value; this.children = []; },
    get firstElementChild() { return this.children[0]; },
    get lastElementChild() { return this.children.at(-1); },
    append(...nodes) { nodes.forEach(node => this.insertBefore(node, null)); },
    insertBefore(node, next) {
      node.remove();
      const index = next ? this.children.indexOf(next) : this.children.length;
      this.children.splice(index, 0, node); node.parent = this;
    },
    remove() {
      if (this.parent) this.parent.children.splice(this.parent.children.indexOf(this), 1);
      this.parent = null;
    },
  };
}

function harness(is3d = false, autoTypingEnabled = true, isTypingBlocked) {
  let now = 10_000;
  let id = 0;
  const timers = new Map();
  function animate(_, { duration }) {
    const timer = ++id;
    const animation = { onfinish: null, cancel: () => timers.delete(timer) };
    timers.set(timer, { at: now + duration, fn: () => animation.onfinish?.() });
    return animation;
  }
  const bubble = element(animate);
  bubble.classList.add('hidden');
  const actions = [];
  const sounds = [];
  const pressedKeys = new Set();
  let keyDownCount = 0;
  const target = {
    triggerPointAt() { return true; }, cancelPointing() {},
    onKeyDown(vk) { pressedKeys.add(vk); keyDownCount++; },
    onKeyUp(vk) { pressedKeys.delete(vk); },
    triggerSleepDemo() { actions.push('sleep'); },
    triggerCuriousDemo() { actions.push('curious'); },
    triggerCrossDemo() { actions.push('error'); },
    triggerHappyDemo() { actions.push('happy'); },
  };
  const context = {
    exports: {}, require: module => module === './pointingAction'
      ? { POINT_DURATION_MS: 1100, triggerSweep: target => target.triggerPointAt() }
      : module === './agentCompanionLabel' ? labels.exports
      : module === './i18n' ? { t: translate }
      : module.startsWith('./assets/agents/') ? { default: module }
      : ({ catAudio: { playAgentNotice: kind => sounds.push(kind) } }),
    Math: Object.assign(Object.create(Math), { random: () => 0 }),
    performance: { now: () => now },
    document: { createElement: () => element(animate) },
    requestAnimationFrame: fn => context.window.setTimeout(fn, 1),
    cancelAnimationFrame: key => timers.delete(key),
    window: {
      matchMedia: () => ({ matches: true }),
      setTimeout(fn, ms) { timers.set(++id, { fn, at: now + ms }); return id; },
      clearTimeout(id) { timers.delete(id); },
    },
  };
  vm.runInNewContext(code, context);
  const controller = new context.exports.AgentCompanionController({
    bubbleEl: bubble, getTarget: () => target, is3DTarget: () => is3d, allowSound: () => true,
    isTypingBlocked,
  });
  if (autoTypingEnabled) controller.setAutoTypingEnabled(true);
  return {
    controller, bubble, actions, sounds, pressedKeys,
    keyDownCount: () => keyDownCount,
    send(source, status, extra = {}) { controller.handleEvent({ kind: 'status', source, status, ...extra }); },
    advance(ms) {
      const until = now + ms;
      while (true) {
        const next = [...timers].filter(([, t]) => t.at <= until).sort((a, b) => a[1].at - b[1].at)[0];
        if (!next) break;
        timers.delete(next[0]); now = next[1].at; next[1].fn();
      }
      now = until;
    },
    status: () => controller.getStatus(),
    typing: () => controller.autoTyping,
    visible: () => !bubble.classList.contains('hidden'),
    timerCount: () => timers.size,
  };
}

for (const is3d of [false, true]) {
  test(`exclusive activity keeps rows current and releases the paws (${is3d ? '3D' : '2D'})`, () => {
    let blocked = false;
    const h = harness(is3d, true, () => blocked);
    h.send('ZCode', 'working', { session: 'sess_814b715b-056c-4548-95b8-7a8442952a48' });
    h.advance(1200);
    blocked = true;
    h.controller.syncExternalActivityState();
    assert.equal(h.typing(), false);
    assert.equal(h.pressedKeys.size, 0);
    h.send('ZCode', 'waiting', { session: 'sess_814b715b-056c-4548-95b8-7a8442952a48' });
    assert.equal(h.bubble.children[0].dataset.tone, 'waiting');
    assert.match(h.bubble.textContent, /ZCode/);
    assert.doesNotMatch(h.bubble.textContent, /sess_/);
    h.controller.handleEvent({ kind: 'action', action: 'sleep' });
    assert.deepEqual(h.actions, []);
    h.send('other', 'working');
    assert.equal(h.bubble.children.length, 2);
    assert.equal(h.typing(), false);
    blocked = false;
    h.controller.syncExternalActivityState();
    assert.equal(h.typing(), true);
  });

  test(`auto-typing preference gates events and switches immediately (${is3d ? '3D' : '2D'})`, () => {
    const h = harness(is3d, false);
    h.send('A', 'working', { autoType: true });
    h.advance(1200);
    assert.equal(h.keyDownCount(), 0);
    assert.equal(h.status(), 'working');
    h.controller.setAutoTypingEnabled(true);
    h.advance(40);
    assert.equal(h.keyDownCount(), 1);
    assert.equal(h.pressedKeys.size, 1);
    h.controller.setAutoTypingEnabled(false);
    assert.equal(h.pressedKeys.size, 0);
    h.advance(5000);
    assert.equal(h.keyDownCount(), 1);
    assert.equal(h.typing(), false);
    h.controller.setAutoTypingEnabled(true);
    h.send('A', 'working', { autoType: false });
    h.advance(1000);
    assert.equal(h.keyDownCount(), 1);
    assert.equal(h.typing(), false);
  });

  test(`partial completion preserves remaining work (${is3d ? '3D' : '2D'})`, () => {
    const h = harness(is3d);
    h.send('A', 'working'); h.send('B', 'working'); h.send('B', 'done');
    assert.equal(h.status(), 'working'); assert.equal(h.typing(), true);
    h.advance(1800);
    assert.equal(h.bubble.children.length, 2);
    assert.equal(h.bubble.children[0].dataset.tone, 'done');
    assert.equal(h.bubble.children[1].dataset.tone, 'working');
    assert.deepEqual(h.actions, []);
    h.advance(7000);
    assert.equal(h.status(), 'working'); assert.equal(h.typing(), true);
    h.send('A', 'done'); assert.deepEqual(h.actions, ['happy']);
  });
}

test('waiting remains visible while another session works, even past its old TTL', () => {
  const h = harness();
  h.send('Codex', 'waiting', { sessionId: 'one', ttlMs: 1200 });
  h.send('Codex', 'working', { sessionId: 'two' });
  h.advance(100_000);
  assert.equal(h.status(), 'waiting'); assert.equal(h.typing(), true);
  assert.equal(h.bubble.children.length, 2);
  assert.match(h.bubble.children[0].textContent, /one · 等你确认/);
  assert.match(h.bubble.children[1].textContent, /two · 写代码/);
  h.controller.handleEvent({ kind: 'bubble', text: 'unrelated' });
  assert.match(h.bubble.textContent, /等你确认/);
  h.send('Codex', 'working', { sessionId: 'one' });
  assert.equal(h.status(), 'working');
  h.advance(1700);
  assert.equal(h.bubble.children[0].dataset.tone, 'working');
  assert.equal(h.bubble.children[1].dataset.tone, 'working');
});

test('ending a session retires its children without clearing another session', () => {
  const h = harness();
  h.send('Codex', 'working', { sessionId: 'one' });
  h.send('Codex', 'waiting', { sessionId: 'one', agentId: 'child' });
  h.send('Codex', 'working', { sessionId: 'two' });
  h.send('Codex', 'idle', { sessionId: 'one', lifecycle: 'session_end' });
  assert.equal(h.status(), 'working'); assert.equal(h.typing(), true);
  assert.doesNotMatch(h.bubble.textContent, /待确认/);
});

test('child completion cannot celebrate or finish its parent', () => {
  const h = harness();
  h.send('Claude', 'working', { sessionId: 'one' });
  h.send('Claude', 'working', { sessionId: 'one', agentId: 'child', lifecycle: 'subagent_start' });
  h.send('Claude', 'done', { sessionId: 'one', agentId: 'child', lifecycle: 'subagent_stop' });
  assert.equal(h.status(), 'working'); assert.deepEqual(h.actions, []);
  h.send('Claude', 'done', { sessionId: 'one', lifecycle: 'subagent_stop' });
  assert.equal(h.status(), 'working');
});

test('bubble and action notices coexist with session rows without stopping work', () => {
  const h = harness();
  h.send('A', 'working');
  h.controller.handleEvent({ kind: 'bubble', source: 'B', text: 'FYI', ttlMs: 1200 });
  h.advance(5);
  assert.match(h.bubble.textContent, /FYI/);
  assert.equal(h.bubble.children.length, 2);
  assert.match(h.bubble.children[0].textContent, /未命名会话 · 写代码/);
  h.advance(1300); assert.equal(h.status(), 'working'); assert.equal(h.typing(), true);
  assert.match(h.bubble.children[0].title, /A/);
  h.controller.handleEvent({ kind: 'action', action: 'curious', text: 'look', ttlMs: 1200 });
  h.advance(1300); assert.equal(h.status(), 'working'); assert.equal(h.typing(), true);
});

test('old events and duplicate completion do not resurrect work or replay celebration', () => {
  const h = harness();
  h.send('A', 'working', { ts: 100 }); h.send('A', 'done', { ts: 200 });
  h.advance(2000); h.send('A', 'done', { ts: 300 });
  assert.deepEqual(h.actions, ['happy']); assert.deepEqual(h.sounds, ['done']);
  h.send('A', 'working', { ts: 150 }); assert.equal(h.status(), 'done');
  h.advance(5000); assert.equal(h.status(), 'idle');
  h.send('A', 'working', { ts: 150 }); assert.equal(h.status(), 'idle');
});

test('working uses an inactivity lease and expiry never celebrates', () => {
  const h = harness();
  h.send('A', 'working', { ttlMs: 1200 }); h.advance(60_000);
  assert.equal(h.status(), 'working');
  h.advance(15 * 60_000); assert.equal(h.status(), 'idle');
  assert.equal(h.typing(), false); assert.equal(h.visible(), false);
  assert.deepEqual(h.actions, []);
});

test('privacy hides animation but retains lifecycle updates for resume', () => {
  const h = harness();
  h.send('A', 'working'); h.controller.setPrivacyMode(true);
  h.send('A', 'done'); h.send('B', 'waiting');
  assert.equal(h.visible(), false); assert.equal(h.typing(), false);
  assert.deepEqual(h.actions, []); assert.deepEqual(h.sounds, []);
  h.controller.setPrivacyMode(false);
  h.advance(5);
  assert.equal(h.status(), 'waiting'); assert.equal(h.visible(), true);
  assert.deepEqual(h.actions, []);
});

test('dispose clears timers, state and synthetic typing', () => {
  const h = harness(); h.send('A', 'working');
  h.controller.dispose();
  assert.equal(h.status(), 'idle'); assert.equal(h.typing(), false);
  assert.equal(h.visible(), false); assert.equal(h.timerCount(), 0);
});

test('a replayed event ID is ignored even after another update', () => {
  const h = harness();
  h.send('A', 'working', { eventId: 'one' });
  h.send('A', 'done', { eventId: 'two' });
  h.send('A', 'working', { eventId: 'one' });
  assert.equal(h.status(), 'done'); assert.equal(h.typing(), false);
});

test('late children cannot reopen a closed session', () => {
  const h = harness();
  h.send('A', 'idle', { sessionId: 's', lifecycle: 'session_end', ts: 200 });
  h.send('A', 'working', { sessionId: 's', agentId: 'late-child', ts: 100 });
  assert.equal(h.status(), 'idle'); assert.equal(h.typing(), false);
});

test('the last child can celebrate only after the parent has finished', () => {
  const h = harness();
  h.send('A', 'working', { sessionId: 's' });
  h.send('A', 'working', { sessionId: 's', agentId: 'child', lifecycle: 'subagent_start' });
  h.send('A', 'done', { sessionId: 's' });
  assert.deepEqual(h.actions, []);
  h.send('A', 'done', { sessionId: 's', agentId: 'child' });
  assert.deepEqual(h.actions, ['happy']);
});

test('session rows retain their DOM identity and order across updates and independent expiry', () => {
  const h = harness();
  h.send('Codex', 'working', { sessionId: 'first', text: 'edit' });
  h.send('Codex', 'waiting', { sessionId: 'second' });
  h.advance(3300);
  const [first, second] = h.bubble.children;
  h.send('Codex', 'error', { sessionId: 'first', text: 'build failed' });
  assert.equal(h.bubble.children[0], first);
  assert.equal(h.bubble.children[1], second);
  h.advance(1700);
  assert.equal(first.dataset.tone, 'error');
  assert.match(first.textContent, /build failed/);
  h.send('Codex', 'done', { sessionId: 'first', ttlMs: 1200 });
  h.advance(5000);
  assert.deepEqual(h.bubble.children, [second]);
  assert.equal(second.dataset.tone, 'waiting');
});

test('Codex keeps its icon beside the project title as the operation changes', () => {
  const h = harness();
  const session = { sessionId: 'thread-a', sessionName: 'kurocat · 前爪姿势' };
  h.send('Codex', 'working', { ...session, text: '正在修改 catEngine3d.ts' });
  h.advance(3300);
  const main = h.bubble.children[0].firstElementChild;
  const [icon, name, , detail] = main.children;
  assert.equal(icon['aria-label'], 'Codex');
  assert.ok(icon.classList.contains('agent-source-app-icon'));
  assert.equal(name.textContent, session.sessionName);
  assert.equal(detail.textContent, '正在修改 catEngine3d.ts');
  h.send('Codex', 'done', { ...session, text: '本轮已结束' });
  h.advance(1700);
  assert.equal(h.bubble.children[0].firstElementChild.children[0], icon);
  assert.equal(detail.textContent, '本轮已结束');
});

test('children remain inside their session and retain position when the parent expires', () => {
  const h = harness();
  h.send('Codex', 'working', { sessionId: 'first' });
  h.send('Codex', 'working', { sessionId: 'second' });
  h.send('Codex', 'waiting', {
    sessionId: 'first', agentId: 'child', parentAgentId: 'main', inputTokens: 20, cacheReadTokens: 80,
  });
  h.advance(3400);
  assert.equal(h.bubble.children.length, 2);
  const first = h.bubble.children[0];
  assert.match(first.textContent, /子任务：等你确认/);
  const summary = first.children.find(el => el.className === 'agent-session-children');
  assert.match(summary.textContent, /1 个待确认/);
  assert.match(first.lastElementChild.textContent, /缓存 80%/);
  h.send('Codex', 'done', { sessionId: 'first', ttlMs: 1200 });
  h.advance(1300);
  assert.equal(h.bubble.children[0], first);
  assert.equal(first.dataset.tone, 'waiting');
  h.send('Codex', 'done', { sessionId: 'first', agentId: 'child', parentAgentId: 'main' });
  h.advance(1700);
  assert.equal(first.dataset.tone, 'done');
  assert.equal(h.bubble.children[1].dataset.tone, 'working');
});

test('session grouping includes source and unidentified agents fall back to their own identity', () => {
  const h = harness();
  h.send('Codex', 'working', { sessionId: 'same' });
  h.send('Claude', 'waiting', { sessionId: 'same' });
  h.send('Codex', 'thinking', { agentId: 'agent1' });
  h.send('Codex', 'error', { agentId: 'agent2' });
  h.advance(5000);
  assert.equal(h.bubble.children.length, 4);
  assert.match(h.bubble.children[0].title, /Codex\n会话 · same/);
  assert.match(h.bubble.children[1].title, /Claude\n会话 · same/);
  assert.match(h.bubble.children[2].textContent, /agent1/);
  assert.match(h.bubble.children[3].textContent, /agent2/);
});

test('an unrelated session update does not erase a temporary notice', () => {
  const h = harness();
  h.send('A', 'working');
  h.controller.handleEvent({ kind: 'bubble', source: 'B', text: '<b>plain text</b>', ttlMs: 1200 });
  h.send('A', 'thinking');
  h.advance(5);
  assert.equal(h.bubble.children.length, 2);
  assert.match(h.bubble.children[1].firstElementChild.textContent, /<b>plain text<\/b>/);
  h.advance(1300);
  assert.equal(h.bubble.children.length, 1);
  assert.equal(h.bubble.children[0].dataset.tone, 'thinking');
});


test('main session keys coexist with custom parent and child identities', () => {
  const h = harness();
  h.send('Codex', 'working', { session: 'Build' });
  h.send('Claude', 'waiting', { sessionId: 'review', sessionName: 'Review' });
  h.send('Codex', 'waiting', { sessionId: 'Build', agentId: 'child', parentAgentId: 'root' });
  h.advance(3400);
  assert.equal(h.bubble.children.length, 2);
  assert.match(h.bubble.children[0].title, /Build/);
  assert.match(h.bubble.children[0].textContent, /1 个待确认/);
  assert.match(h.bubble.children[1].title, /Review/);
});
