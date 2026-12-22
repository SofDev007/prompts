'use strict';

const test = require('tape');
const color = require('kleur');
const { PassThrough } = require('stream');
const { beep, cursor } = require('sisteransi');
const TogglePrompt = require('../lib/elements/toggle');
const { strip, figures } = require('../lib/util');

const setup = (opts) => {
  const stdin = new PassThrough();
  const written = [];
  const stdout = { columns: 80, write: (str) => written.push(str) };
  const prompt = new TogglePrompt({ message: 'Sure?', stdin, stdout, ...opts });
  const events = [];
  ['state', 'submit', 'abort'].forEach((name) => {
    prompt.on(name, (payload) => events.push([name, payload]));
  });
  const press = (str, key = {}) => stdin.emit('keypress', str, key);
  return { prompt, written, events, press };
};

test('toggle defaults', (t) => {
  t.plan(3);

  const { prompt, written } = setup();
  t.equal(prompt.value, false, 'value is false by default');
  t.equal(written[0], cursor.hide, 'cursor is hidden on first render');
  t.equal(strip(prompt.outputText), `? Sure? ${figures.pointerSmall} off / on`, 'renders message and default labels');
  prompt.submit();
});

test('toggle without options', (t) => {
  t.plan(1);

  const originalWrite = process.stdout.write;
  let prompt;
  process.stdout.write = () => true;
  try {
    prompt = new TogglePrompt();
    prompt.submit();
  } finally {
    process.stdout.write = originalWrite;
  }
  t.equal(prompt.value, false, 'can be constructed without options');
});

test('toggle custom options', (t) => {
  t.plan(2);

  const { prompt } = setup({ initial: 1, active: 'yes', inactive: 'no' });
  t.equal(prompt.value, true, 'initial is cast to a boolean');
  t.equal(strip(prompt.outputText), `? Sure? ${figures.pointerSmall} no / yes`, 'renders custom labels');
  prompt.submit();
});

test('toggle highlights the selected label', (t) => {
  t.plan(2);

  const wasEnabled = color.enabled;
  color.enabled = true;
  try {
    const { prompt } = setup();
    const highlight = (label) => color.cyan().underline(label);
    const slash = color.gray('/');
    t.ok(prompt.outputText.endsWith(`${highlight('off')} ${slash} on`), 'only off is highlighted when false');
    prompt.activate();
    t.ok(prompt.outputText.endsWith(`off ${slash} ${highlight('on')}`), 'only on is highlighted when true');
    prompt.submit();
  } finally {
    color.enabled = wasEnabled;
  }
});

test('toggle keys', (t) => {
  // [label, str, key name, initial value, expected value, rings the bell]
  const cases = [
    ['right', undefined, 'right', false, true, false],
    ['right when active', undefined, 'right', true, true, true],
    ['up', undefined, 'up', false, true, false],
    ['left', undefined, 'left', true, false, false],
    ['left when inactive', undefined, 'left', false, false, true],
    ['down', undefined, 'down', true, false, false],
    ['backspace', undefined, 'backspace', true, false, false],
    ['space when inactive', ' ', 'space', false, true, false],
    ['space when active', ' ', 'space', true, false, false],
    ['1', '1', '1', false, true, false],
    ['0', '0', '0', true, false, false],
    ['other character', 'x', 'x', true, true, true]
  ];
  t.plan(cases.length * 2);

  cases.forEach(([label, str, name, initial, expected, bell]) => {
    const { prompt, written, press } = setup({ initial });
    press(str, { name });
    t.equal(prompt.value, expected, `${label} sets value to ${expected}`);
    t.equal(written.includes(beep), bell, `${label} ${bell ? 'rings' : 'does not ring'} the bell`);
    prompt.submit();
  });
});

test('toggle next and reset', (t) => {
  t.plan(1);

  const { prompt, events, press } = setup({ initial: true });
  press(undefined, { name: 'tab' });
  press(undefined, { name: 'g', ctrl: true });
  t.same(events, [
    ['state', { value: false, aborted: false, exited: false }],
    ['state', { value: true, aborted: false, exited: false }]
  ], 'tab flips the value and reset restores it');
  prompt.submit();
});

[
  ['submit', { name: 'return' }, 'submit', figures.tick],
  ['abort', { name: 'c', ctrl: true }, 'abort', figures.cross],
  ['exit', { name: 'escape' }, 'abort', figures.cross]
].forEach(([name, key, event, symbol]) => {
  test(`toggle ${name}`, (t) => {
    t.plan(4);

    const { prompt, written, events, press } = setup({ initial: true });
    press(undefined, key);
    t.same(events, [
      ['state', { value: true, aborted: event === 'abort', exited: false }],
      [event, true]
    ], `emits state and ${event}`);
    t.equal(strip(prompt.outputText), `${symbol} Sure? ${figures.ellipsis} off / on`, 'renders the final state');
    t.same(written.slice(-2), ['\n', cursor.show], 'ends the line and restores the cursor');

    const count = written.length;
    prompt.render();
    t.equal(written.length, count, 'does not render once closed');
  });
});
