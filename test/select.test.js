'use strict';

const test = require('tape');
const color = require('kleur');
const { PassThrough } = require('stream');
const { beep, cursor } = require('sisteransi');
const SelectPrompt = require('../lib/elements/select');
const { strip, figures } = require('../lib/util');

const setup = (opts) => {
  const stdin = new PassThrough();
  const written = [];
  const stdout = { columns: 80, write: (str) => written.push(str) };
  const prompt = new SelectPrompt({ message: 'Pick', choices: ['A', 'B', 'C'], stdin, stdout, ...opts });
  const events = [];
  ['state', 'submit', 'abort'].forEach((name) => prompt.on(name, (payload) => events.push([name, payload])));
  const press = (name, str, ctrl = false) => stdin.emit('keypress', str, { name, ctrl });
  // last rendered frame, without escape codes
  const frame = () => strip(written.filter((str) => str.includes('Pick')).pop());
  const rows = () => frame().split('\n').slice(1, -1);
  return { prompt, written, events, press, frame, rows };
};

const row = (title, highlighted = false, arrow = ' ') => `${highlighted ? figures.pointer : ' '} ${arrow} ${title}`;

test('select defaults and choices', (t) => {
  t.plan(6);

  const { prompt, written, frame } = setup();
  const header = `? Pick ${figures.pointerSmall} - Use arrow-keys. Return to submit.`;
  t.equal(prompt.value, 0, 'first choice is selected');
  t.equal(written[0], cursor.hide, 'cursor is hidden on first render');
  t.equal(frame(), [header, row('A', true), row('B'), row('C'), ''].join('\n'), 'renders message, hint and choices');

  const choices = ['A', { title: 'B' }, { value: 'C' }, { title: 'D', value: 0 }, null];
  const mixed = setup({ choices, initial: 2 }).prompt;
  t.same(mixed.choices.map((v) => [v.title, v.value]), [['A', 0], ['B', 1], ['C', 'C'], ['D', 0], [null, null]],
    'value falls back to the index and title to the value');
  t.equal(mixed.value, 'C', 'initial sets the value');
  const choice = { title: 'A', value: 'a', description: 'First', selected: true, disabled: true };
  t.same(setup({ choices: [choice] }).prompt.choices, [choice], 'keeps every choice property');
});

test('select cursor keys', (t) => {
  // [key name, ctrl, initial cursor, expected cursor]
  const cases = [
    ['down', false, 0, 1], ['down', false, 2, 0], ['up', false, 2, 1], ['up', false, 0, 2],
    ['j', false, 0, 1], ['k', false, 2, 1], ['tab', false, 1, 2], ['tab', false, 2, 0],
    ['a', true, 2, 0], ['e', true, 0, 2], ['g', true, 2, 0]
  ];
  t.plan(cases.length * 3);

  cases.forEach(([name, ctrl, initial, expected]) => {
    const { prompt, events, press, frame } = setup({ initial });
    const label = `${ctrl ? 'ctrl+' : ''}${name} from ${initial}`;
    press(name, undefined, ctrl);
    t.equal(prompt.cursor, expected, `${label} moves to ${expected}`);
    t.same(events[0], ['state', { value: expected, aborted: false, exited: false }], `${label} emits the new value`);
    t.ok(frame().includes(row('ABC'[expected], true)), `${label} renders the new highlight`);
  });
});

test('select hint and warning', (t) => {
  t.plan(4);

  const header = (opts) => setup(opts).frame().split('\n')[0].replace(`? Pick ${figures.pointerSmall} `, '');
  const choices = [{ title: 'A', disabled: true }];
  t.equal(header({ hint: 'Choose' }), 'Choose', 'custom hint');
  t.equal(header({ choices }), '- This option is disabled', 'default warning on a disabled choice');
  t.equal(header({ choices, warn: 'Nope' }), 'Nope', 'custom warning on a disabled choice');
  t.equal(header({ warn: 'Nope', hint: 'Choose' }), 'Choose', 'no warning on an enabled choice');
});

test('select descriptions and pagination', (t) => {
  t.plan(8);

  const lines = (description, initial) => setup({ choices: [{ title: 'A', description }, 'B'], initial })
    .rows().slice(0, -1).map((line) => line.trimEnd());
  const long = 'word '.repeat(20).trim();
  t.same(lines('short'), [`${row('A', true)} - short`], 'short description is inline');
  t.same(lines('short', 1), [row('A')], 'description is hidden when not highlighted');
  t.same(lines('one\ntwo'), [row('A', true), '    one', '    two'], 'multiline description is below the title');
  t.equal(lines(long).slice(1).map((line) => line.trim()).join(' '), long, 'long description is below the title');

  const { arrowUp, arrowDown } = figures;
  const page = (initial) => setup({ choices: ['1', '2', '3', '4', '5'], optionsPerPage: 3, initial }).rows();
  t.same(page(0), [row('1', true), row('2'), row('3', false, arrowDown)], 'first page');
  t.same(page(2), [row('2', false, arrowUp), row('3', true), row('4', false, arrowDown)], 'middle page');
  t.same(page(4), [row('3', false, arrowUp), row('4'), row('5', true)], 'last page');
  t.equal(setup({ choices: 'abcdefghijk'.split('') }).rows().length, 10, 'shows 10 choices by default');
});

test('select edge cases', (t) => {
  t.plan(8);

  t.throws(() => new SelectPrompt(), TypeError, 'choices are required');
  t.throws(() => setup({ initial: 5 }), TypeError, 'out of range initial has no selection to render');
  const bare = { description: 'D' };
  t.same(setup({ choices: [bare] }).prompt.choices.map((v) => [v.title, v.value]), [[bare, 0]],
    'title falls back to the choice itself');

  const disabled = setup({ choices: [{ title: 'A', description: 'D', disabled: true }, 'B'] }).rows();
  t.equal(disabled[0].trimEnd(), row('A', true), 'description is hidden on a disabled choice');

  const wasEnabled = color.enabled;
  color.enabled = false;
  try {
    // prefix (pointer, space, arrow column) + title + ' - short'
    const width = figures.pointer.length + 2 + 'A'.length + ' - short'.length;
    const { prompt, rows } = setup({ choices: [{ title: 'A', description: 'short' }, 'B'] });
    prompt.out.columns = width + 1;
    prompt.render();
    t.equal(rows()[0].trimEnd(), `${row('A', true)} - short`, 'description fitting the width is inline');
    prompt.out.columns = width;
    prompt.render();
    t.same(rows().slice(0, 2).map((line) => line.trimEnd()), [row('A', true), '    short'],
      'description reaching the width wraps below the title');
  } finally {
    color.enabled = wasEnabled;
  }

  const { prompt, events, press, frame } = setup({ initial: 2 });
  press('g', undefined, true);
  const state = ['state', { value: 0, aborted: false, exited: false }];
  t.same(events, [state, state], 'reset emits the state twice');
  t.ok(frame().includes(row('A', true)) && !prompt.done, 'reset renders the first choice and keeps the prompt open');
});

test('select choice styles', (t) => {
  t.plan(4);

  const wasEnabled = color.enabled;
  color.enabled = true;
  try {
    const lines = (initial) => setup({ choices: ['A', { title: 'B', disabled: true }], initial })
      .prompt.outputText.split('\n').map((line) => line.replace(color.gray(''), ''));
    const [, enabledOn, disabledOff] = lines(0);
    const [, enabledOff, disabledOn] = lines(1);
    t.equal(enabledOn, `${color.cyan(figures.pointer)}   ${color.cyan().underline('A')}`, 'enabled and highlighted');
    t.equal(disabledOff, `    ${color.strikethrough().gray('B')}`, 'disabled');
    t.equal(enabledOff, '    A', 'enabled');
    t.equal(disabledOn, `${color.bold().gray(figures.pointer)}   ${color.gray().underline('B')}`, 'disabled and highlighted');
  } finally {
    color.enabled = wasEnabled;
  }
});

test('select ignored keys', (t) => {
  t.plan(5);

  const disabled = setup({ choices: [{ title: 'A', disabled: true }, 'B'] });
  disabled.press('return');
  t.ok(disabled.written.includes(beep), 'submit on a disabled choice rings the bell');
  t.same(disabled.events, [], 'submit on a disabled choice does not emit');
  t.notOk(disabled.prompt.closed, 'submit on a disabled choice keeps the prompt open');
  const { written, events, press } = setup();
  const count = written.length;
  press('x', 'x');
  t.equal(written.length, count, 'other character writes nothing');
  t.same(events, [], 'other character does not emit');
});

[
  ['submit', 'return', undefined, false, 'submit', figures.tick],
  ['submit with space', 'space', ' ', false, 'submit', figures.tick],
  ['abort', 'c', undefined, true, 'abort', figures.cross],
  ['exit', 'escape', undefined, false, 'abort', figures.cross]
].forEach(([label, name, str, ctrl, event, symbol]) => {
  test(`select ${label}`, (t) => {
    t.plan(4);

    const { prompt, written, events, press, frame } = setup({ initial: 1 });
    press(name, str, ctrl);
    const state = { value: 1, aborted: event === 'abort', exited: false };
    t.same(events, [['state', state], [event, 1]], `emits state and ${event}`);
    t.equal(frame(), `${symbol} Pick ${figures.pointerSmall} B`, 'renders the selected title');
    t.same(written.slice(-2), ['\n', cursor.show], 'ends the line and restores the cursor');
    const count = written.length;
    prompt.render();
    t.equal(written.length, count, 'does not render once closed');
  });
});
