'use strict';

const test = require('tape');
const color = require('kleur');
const { PassThrough } = require('stream');
const { beep, cursor } = require('sisteransi');
const Prompt = require('../lib/elements/prompt');

const setup = (opts = {}, PromptClass = Prompt) => {
  const stdin = new PassThrough();
  const written = [];
  const stdout = { write: (str) => written.push(str) };
  const prompt = new PromptClass({ stdin, stdout, ...opts });
  const events = [];
  ['state', 'submit', 'abort', 'exit'].forEach((name) => {
    prompt.on(name, (payload) => events.push([name, payload]));
  });
  const press = (str, key = {}) => stdin.emit('keypress', str, key);
  return { prompt, stdin, written, events, press };
};

test('prompt defaults', (t) => {
  t.plan(4);
  const { prompt, stdin, written } = setup();
  t.equal(prompt.firstRender, true, 'starts with firstRender set');
  t.equal(prompt.onRender(), undefined, 'onRender defaults to a no-op');
  t.equal(stdin.listenerCount('keypress'), 1, 'listens for keypress events');
  t.same(written, [], 'writes nothing on construction');
  prompt.close();
});

test('prompt without options', (t) => {
  t.plan(2);
  const originalWrite = process.stdout.write;
  process.stdout.write = () => true;
  try {
    const prompt = new Prompt();
    t.equal(prompt.in, process.stdin, 'defaults to process.stdin');
    t.equal(prompt.out, process.stdout, 'defaults to process.stdout');
    prompt.close();
  } finally {
    process.stdout.write = originalWrite;
  }
});

test('prompt raw mode on TTY input', (t) => {
  t.plan(2);
  const stdin = new PassThrough();
  const modes = [];
  stdin.isTTY = true;
  stdin.setRawMode = (mode) => modes.push(mode);
  const prompt = new Prompt({ stdin, stdout: { write: () => true } });
  t.same(modes, [true], 'enables raw mode on construction');
  prompt.close();
  t.same(modes, [true, false], 'disables raw mode on close');
});

test('prompt render, bell and fire', (t) => {
  t.plan(7);
  const calls = [];
  const { prompt, written, events } = setup({ onRender(kleur) { calls.push([this, kleur]); } });
  prompt.render();
  t.same(calls, [[prompt, color]], 'calls onRender bound to the prompt with kleur');
  t.equal(prompt.firstRender, false, 'clears firstRender');
  prompt.render();
  t.equal(prompt.firstRender, false, 'firstRender stays false');
  prompt.bell();
  t.same(written, [beep], 'bell writes the beep sequence');
  prompt.value = 'x';
  prompt.fire();
  Object.assign(prompt, { aborted: 1, exited: 'yes' });
  prompt.fire();
  t.same(events[0], ['state', { value: 'x', aborted: false, exited: false }], 'casts falsy flags to false');
  t.same(events[1], ['state', { value: 'x', aborted: true, exited: true }], 'casts truthy flags to true');
  t.equal(events.length, 2, 'emits one state per fire');
  prompt.close();
});

test('prompt keypress handling', (t) => {
  t.plan(5);
  const { prompt, written, press } = setup();
  const calls = [];
  prompt.submit = (key) => calls.push(['submit', key]);
  const ret = { name: 'return' };
  press('\r', ret);
  t.same(calls, [['submit', ret]], 'calls the action method with the key');
  press(undefined, { name: 'up' });
  t.same(written, [beep], 'rings the bell when the action is not implemented');
  press('a', { name: 'a' });
  t.same(written, [beep], 'ignores plain keys without _');
  prompt._ = (str, key) => calls.push([str, key]);
  const a = { name: 'a' };
  press('a', a);
  t.same(calls[1], ['a', a], 'passes plain keys to _');
  t.same(written, [beep], 'does not ring the bell for plain keys');
  prompt.close();
});

test('prompt select key mapping', (t) => {
  t.plan(2);
  class SelectPrompt extends Prompt {}
  [[SelectPrompt, 'down', 'j maps to down for select prompts'], [Prompt, '_', 'j is a plain key for other prompts']]
    .forEach(([PromptClass, expected, msg]) => {
      const { prompt, press } = setup({}, PromptClass);
      const keys = [];
      prompt.down = () => keys.push('down');
      prompt._ = () => keys.push('_');
      press('j', { name: 'j' });
      t.same(keys, [expected], msg);
      prompt.close();
    });
});

[
  ['submit', {}],
  ['abort', { aborted: true }],
  ['exit', { exited: true }],
  ['abort', { aborted: true, exited: true }]
].forEach(([event, flags]) => {
  test(`prompt close emits ${event} for ${JSON.stringify(flags)}`, (t) => {
    t.plan(5);
    const { prompt, stdin, written, events } = setup();
    Object.assign(prompt, flags, { value: 'v' });
    t.notOk(prompt.closed, 'is not closed before close');
    prompt.close();
    t.same(events, [[event, 'v']], `emits ${event} with the value`);
    t.same(written, [cursor.show], 'restores the cursor');
    t.equal(prompt.closed, true, 'sets closed');
    t.equal(stdin.listenerCount('keypress'), 0, 'stops listening for keypress events');
  });
});
