'use strict';

const test = require('tape');
const color = require('kleur');
const { PassThrough } = require('stream');
const { beep, cursor } = require('sisteransi');
const TextPrompt = require('../lib/elements/text');
const { strip, figures } = require('../lib/util');

const setup = (opts, text = '') => {
  const stdin = new PassThrough();
  const written = [];
  const stdout = { columns: 80, write: (str) => written.push(str) };
  const prompt = new TextPrompt({ message: 'Name?', stdin, stdout, ...opts });
  const events = [];
  ['state', 'submit', 'abort'].forEach((name) => prompt.on(name, (payload) => events.push([name, payload])));
  const press = (name, ctrl = false) => stdin.emit('keypress', undefined, { name, ctrl });
  const type = (str) => str.split('').forEach((char) => stdin.emit('keypress', char, { name: char }));
  type(text);
  return { prompt, written, events, press, type };
};

test('text initial value and render styles', (t) => {
  t.plan(8);
  const empty = setup().prompt;
  t.same([empty.value, empty.cursor], ['', 0], 'empty value and cursor at 0 by default');
  t.equal(strip(empty.outputText), `? Name? ${figures.pointerSmall} `, 'renders no value by default');
  const { prompt } = setup({ initial: 'Bob' });
  t.same([prompt.value, prompt.placeholder, prompt.cursor], ['', true, 1], 'initial is only a placeholder');
  t.equal(strip(prompt.outputText), `? Name? ${figures.pointerSmall} Bob`, 'renders initial as placeholder');
  const password = setup({ style: 'password' }, 'abc').prompt;
  t.same([password.value, password.rendered], ['abc', '***'], 'render style transforms only the output');
  prompt._('', {});
  t.equal(prompt.cursor, 0, 'cursor is 0 while the placeholder is shown');
  prompt._('x', {});
  t.same([prompt.value, prompt.placeholder], ['x', false], 'typing replaces the placeholder');
  const typed = setup({}, 'ac');
  typed.press('left');
  typed.type('b');
  t.same([typed.prompt.value, typed.prompt.cursor], ['abc', 2], 'typing inserts at the cursor');
});

test('text keys', (t) => {
  // [label, options, typed text, keys ([name, ctrl]), expected [value, cursor, cursorOffset], rings the bell on the last key]
  const cases = [
    ['right at the end', {}, 'abc', [['right']], ['abc', 3, 0], true],
    ['left', {}, 'abc', [['left']], ['abc', 2, -1], false],
    ['ctrl+a then left', {}, 'abc', [['a', true], ['left']], ['abc', 0, 0], true],
    ['ctrl+a then right', {}, 'abc', [['a', true], ['right']], ['abc', 1, 1], false],
    ['ctrl+e', {}, 'abc', [['a', true], ['e', true]], ['abc', 3, 0], false],
    ['left on a placeholder', { initial: 'Bob' }, '', [['left']], ['', 1, 0], true],
    ['right on a placeholder', { initial: 'Bob' }, '', [['right']], ['', 1, 0], true],
    ['right on a scaled style', { style: 'emoji' }, 'ab', [['a', true], ['right'], ['right']], ['ab', 2, 2], false],
    ['backspace', {}, 'ab', [['backspace']], ['a', 1, 0], false],
    ['backspace in the middle', {}, 'abc', [['left'], ['backspace']], ['ac', 1, -1], false],
    ['backspace to empty', {}, 'a', [['backspace']], ['', 0, 0], false],
    ['backspace at the start', {}, '', [['backspace']], ['', 0, 0], true],
    ['backspace to the placeholder', { initial: 'Bob' }, 'x', [['backspace']], ['', 1, 0], false],
    ['backspace on a placeholder', { initial: 'Bob' }, '', [['backspace']], ['', 1, 0], true],
    ['delete at the end', {}, 'abc', [['delete']], ['abc', 3, 0], true],
    ['delete at the start', {}, 'abc', [['a', true], ['delete']], ['bc', 0, 1], false],
    ['delete the last character', {}, 'ab', [['left'], ['delete']], ['a', 1, 0], false],
    ['delete on a placeholder', { initial: 'Bob' }, '', [['delete']], ['', 1, 0], true],
    ['delete to the placeholder', { initial: 'Bob' }, 'x', [['a', true], ['delete']], ['', 0, 1], false],
    ['tab accepts the placeholder', { initial: 'Bob' }, '', [['tab']], ['Bob', 3, 0], false],
    ['tab without a placeholder', { initial: 'Bob' }, 'x', [['tab']], ['x', 1, 0], true],
    ['tab without an initial value', {}, '', [['tab']], ['', 0, 0], true],
    ['ctrl+g resets', {}, 'abc', [['left'], ['g', true]], ['', 0, 0], false],
    ['ctrl+g restores the placeholder', { initial: 'Bob' }, 'abc', [['left'], ['g', true]], ['', 1, 0], false]
  ];
  t.plan(cases.length * 2);
  cases.forEach(([label, opts, text, keys, expected, bell]) => {
    const { prompt, written, press } = setup(opts, text);
    keys.slice(0, -1).forEach(([name, ctrl]) => press(name, ctrl));
    const count = written.length;
    press(...keys[keys.length - 1]);
    t.same([prompt.value, prompt.cursor, prompt.cursorOffset], expected, `${label}: value, cursor and offset`);
    t.equal(written.slice(count).includes(beep), bell, `${label}: ${bell ? 'rings' : 'does not ring'} the bell`);
  });
});

test('text moveCursor is ignored on a placeholder', (t) => {
  const { prompt } = setup({ initial: 'Bob' });
  prompt.moveCursor(1);
  t.same([prompt.cursor, prompt.cursorOffset], [1, 0], 'cursor does not move');
  t.end();
});

test('text validation', async (t) => {
  // [label, options, expected error]
  const cases = [
    ['default message', { validate: () => false }, 'Please Enter A Valid Value'],
    ['error option', { validate: () => false, error: 'Nope' }, 'Nope'],
    ['async returned message', { validate: async () => 'Too\nshort' }, 'Too\n  short']
  ];
  for (const [label, opts, expected] of cases) {
    const { prompt, events } = setup(opts);
    await prompt.submit();
    t.equal(strip(prompt.outputError), `\n${figures.pointerSmall} ${expected}`, `${label}: renders the error`);
    t.notOk(prompt.done || events.some(([name]) => name === 'submit'), `${label}: does not submit`);
  }

  const wasEnabled = color.enabled;
  const { prompt, written, type } = setup({ validate: (value) => value.length > 1 || 'Too short' }, 'a');
  color.enabled = true;
  try {
    await prompt.submit();
    t.ok(prompt.red && prompt.outputText.endsWith(color.red('a')), 'invalid value is red');
    const count = written.length;
    type('b');
    t.ok(written[count].startsWith(cursor.down(0)), 'clears the previous error before re-rendering');
    t.equal(prompt.red, false, 'value is no longer red after typing');
    t.equal(strip(prompt.outputError), `\n${figures.pointerSmall} Too short`, 'error stays visible until the next submit');
    await prompt.submit();
    t.same([prompt.value, prompt.error, prompt.done], ['ab', false, true], 'submits the corrected value');
  } finally {
    color.enabled = wasEnabled;
  }
  t.end();
});

[['return', false, 'submit', figures.tick], ['c', true, 'abort', figures.cross], ['escape', false, 'abort', figures.cross]]
  .forEach(([key, ctrl, event, symbol]) => [['Alice', 'Alice'], ['', 'Bob']].forEach(([text, value]) => {
    test(`text ${event} on ${key} with ${text ? 'a typed' : 'the initial'} value`, async (t) => {
      const { prompt, written, events, press } = setup({ initial: 'Bob' }, text);
      press(key, ctrl);
      await new Promise(setImmediate); // submit validates asynchronously
      t.same(events.slice(-2), [['state', { value, aborted: event === 'abort', exited: false }], [event, value]], `emits state and ${event}`);
      t.equal(strip(prompt.outputText), `${symbol} Name? ${figures.ellipsis} ${value}`, 'renders the final state');
      t.same(written.slice(-2), ['\n', cursor.show], 'ends the line and restores the cursor');
      const count = written.length;
      prompt.render();
      t.equal(written.length, count, 'does not render once closed');
      t.end();
    });
  }));

test('text submit with an empty value and no initial', async (t) => {
  const { prompt, events } = setup();
  await prompt.submit();
  t.same([events.slice(-1), prompt.aborted], [[['submit', '']], false], 'submits an empty string');
  t.end();
});
