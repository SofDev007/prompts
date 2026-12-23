'use strict';

const test = require('tape');
const color = require('kleur');
const { PassThrough } = require('stream');
const { beep, cursor, erase } = require('sisteransi');
const NumberPrompt = require('../lib/elements/number');
const { strip, figures } = require('../lib/util');

const setup = (opts, text = '') => {
  const stdin = new PassThrough();
  const written = [];
  const stdout = { columns: 80, write: (str) => written.push(str) };
  const prompt = new NumberPrompt({ message: 'Age?', stdin, stdout, ...opts });
  const events = [];
  ['state', 'submit', 'abort'].forEach((name) => prompt.on(name, (payload) => events.push([name, payload])));
  const press = (name, ctrl = false) => stdin.emit('keypress', undefined, { name, ctrl });
  const type = (str) => str.split('').forEach((char) => stdin.emit('keypress', char, { name: char }));
  type(text);
  return { prompt, written, events, press, type };
};

test('number initial value', (t) => {
  t.plan(6);
  t.equal(strip(setup().prompt.outputText), `? Age? ${figures.pointerSmall} `, 'renders no value by default');
  const { prompt, press } = setup({ initial: 0 });
  t.equal(prompt.value, '', 'initial is only a placeholder');
  t.equal(strip(prompt.outputText), `? Age? ${figures.pointerSmall} 0`, 'renders initial as placeholder');
  press('tab');
  t.equal(prompt.value, 0, 'tab accepts the initial value');
  t.equal(prompt.placeholder, false, 'an accepted 0 is not a placeholder');

  const originalWrite = process.stdout.write;
  let bare;
  process.stdout.write = () => true;
  try {
    bare = new NumberPrompt();
    bare.abort();
  } finally {
    process.stdout.write = originalWrite;
  }
  t.equal(bare.value, '', 'can be constructed without options');
});

test('number keys', (t) => {
  // [label, options, typed text, key pressed afterwards, expected value, rings the bell]
  const cases = [
    ['integer', {}, '42', null, 42, false],
    ['negative integer', {}, '-5', null, -5, false],
    ['lone minus', {}, '-', null, '', false],
    ['letter', {}, '4x', null, 4, true],
    ['decimal point without float', {}, '4.2', null, 42, true],
    ['float rounded to 2 decimals', { float: true }, '1.236', null, 1.24, false],
    ['float with custom round', { float: true, round: 1 }, '1.26', null, 1.3, false],
    ['above max', { max: 10 }, '25', null, 10, false],
    ['below min', { min: 5 }, '2', null, 5, false],
    ['up', {}, '3', 'up', 4, false],
    ['up when empty', {}, '', 'up', 0, false],
    ['up when empty with min', { min: 5 }, '', 'up', 5, false],
    ['up with increment', { increment: 5 }, '3', 'up', 8, false],
    ['up at max', { max: 3 }, '3', 'up', 3, true],
    ['down', {}, '3', 'down', 2, false],
    ['down when empty', {}, '', 'down', 0, false],
    ['down when empty with min', { min: 5 }, '', 'down', 5, false],
    ['down with increment', { increment: 5 }, '3', 'down', -2, false],
    ['down at min', { min: 3 }, '3', 'down', 3, true],
    ['backspace', {}, '12', 'backspace', 1, false],
    ['backspace on a float', { float: true }, '1.25', 'backspace', 1.2, false],
    ['backspace on the last digit', {}, '5', 'backspace', '', false],
    ['backspace below min', { min: 5 }, '10', 'backspace', 5, false],
    ['backspace when empty', {}, '', 'backspace', '', true]
  ];
  t.plan(cases.length * 2);
  cases.forEach(([label, opts, text, key, expected, bell]) => {
    const { prompt, written, press } = setup(opts, text);
    if (key) press(key);
    t.equal(prompt.value, expected, `${label}: value is "${expected}"`);
    t.equal(written.includes(beep), bell, `${label}: ${bell ? 'rings' : 'does not ring'} the bell`);
  });
});

test('number typed text', (t) => {
  t.plan(7);
  const { prompt, written, press, type } = setup({ float: true }, '1');
  const count = written.length;
  type('.');
  t.equal(written.length, count, 'does not render a decimal point until a digit follows');
  type('2');
  t.equal(prompt.value, 1.2, 'appends within a second');
  prompt.lastHit -= 1001; // as if the last key was pressed over a second ago
  type('3');
  t.equal(prompt.value, 3, 'starts over after more than a second');
  [['up'], ['down'], ['g', true]].forEach(([name, ctrl]) => {
    press(name, ctrl);
    if (ctrl) t.equal(prompt.value, '', 'reset empties the value');
    type('5');
    t.equal(prompt.value, 5, `starts over after ${ctrl ? 'reset' : name}`);
  });
});

test('number validation', async (t) => {
  // [label, options, expected error]
  const cases = [
    ['default message', { validate: () => false }, 'Please Enter A Valid Value'],
    ['error option', { validate: () => false, error: 'Nope' }, 'Nope'],
    ['async returned message', { validate: async () => 'Too\nlow' }, 'Too\n  low']
  ];
  for (const [label, opts, expected] of cases) {
    const { prompt, events } = setup(opts);
    await prompt.submit();
    t.equal(strip(prompt.outputError), `\n${figures.pointerSmall} ${expected}`, `${label}: renders the error`);
    t.notOk(prompt.done || events.some(([name]) => name === 'submit'), `${label}: does not submit`);
  }

  const wasEnabled = color.enabled;
  const { prompt, written, type } = setup({ validate: (value) => value >= 18 }, '9');
  color.enabled = true;
  try {
    await prompt.submit();
    t.ok(prompt.outputText.endsWith(color.red().underline('9')), 'invalid value is red');
    const count = written.length;
    type('9');
    t.ok(written[count].endsWith(erase.lines(2)), 'erases as many lines as the previous error took');
    t.ok(prompt.outputText.endsWith(color.cyan().underline('99')), 'value is cyan again after typing');
    await prompt.submit();
    t.same([prompt.value, prompt.error, prompt.outputError], [99, false, ''], 'submits the corrected value');
  } finally {
    color.enabled = wasEnabled;
  }
  t.end();
});

[['return', false, 'submit', figures.tick], ['c', true, 'abort', figures.cross], ['escape', false, 'abort', figures.cross]]
  .forEach(([key, ctrl, event, symbol]) => [['42', 42], ['', 7]].forEach(([text, value]) => {
    test(`number ${event} on ${key} with ${text ? 'a typed' : 'the initial'} value`, async (t) => {
      const { prompt, written, events, press } = setup({ initial: 7 }, text);
      press(key, ctrl);
      await new Promise(setImmediate); // submit validates asynchronously
      t.same(events.slice(-2), [['state', { value, aborted: event === 'abort', exited: false }], [event, value]], `emits state and ${event}`);
      t.equal(strip(prompt.outputText), `${symbol} Age? ${figures.ellipsis} ${value}`, 'renders the final state');
      t.same(written.slice(-2), ['\n', cursor.show], 'ends the line and restores the cursor');
      const count = written.length;
      prompt.render();
      t.equal(written.length, count, 'does not render once closed');
      t.end();
    });
  }));

test('number submit with an empty value and no initial', async (t) => {
  const { prompt, events } = setup();
  await prompt.submit();
  t.same([events.slice(-1), prompt.aborted, prompt.placeholder], [[['submit', '']], false, true], 'submits an empty string');
  t.end();
});

test('number abort on ctrl+d', (t) => {
  const { prompt, events, press } = setup({ initial: 3 }, '8');
  press('d', true);
  t.same([events.slice(-1), prompt.done, prompt.aborted], [[['abort', 8]], true, true], 'aborts with the typed value');
  t.end();
});

test('number render style and float input', (t) => {
  t.plan(5);
  const password = setup({ style: 'password' }, '123').prompt;
  t.same([password.value, strip(password.rendered)], [123, '***'], 'render style transforms only the output');
  const invisible = setup({ style: 'invisible', initial: 4 }).prompt;
  t.equal(strip(invisible.rendered), '', 'render style also applies to the placeholder');
  const { prompt, type } = setup({ float: true }, '.');
  t.equal(prompt.value, '', 'a leading decimal point keeps the value empty');
  type('5');
  t.equal(prompt.value, 0.5, 'a digit after a leading decimal point parses as a float');
  const steps = setup({ min: 2, increment: 3 });
  steps.press('down');
  steps.press('up');
  t.equal(steps.prompt.value, 5, 'arrow keys step by the increment from min');
});
