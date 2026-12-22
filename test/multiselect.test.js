'use strict';

const test = require('tape');
const { PassThrough } = require('stream');
const { beep, cursor } = require('sisteransi');
const MultiselectPrompt = require('../lib/elements/multiselect');
const { strip, figures } = require('../lib/util');

const setup = (opts) => {
  const stdin = new PassThrough();
  const written = [];
  const stdout = { columns: 80, write: (str) => written.push(str) };
  const prompt = new MultiselectPrompt({
    message: 'Pick', choices: ['A', 'B', 'C'], instructions: false, stdin, stdout, ...opts
  });
  const events = [];
  ['state', 'submit', 'abort'].forEach((name) => {
    prompt.on(name, (payload) => events.push([name, payload]));
  });
  const press = (name, str, ctrl = false) => stdin.emit('keypress', str, { name, ctrl });
  // last rendered frame, without escape codes
  const frame = () => strip(written.filter((str) => str.includes('Pick')).pop());
  return { prompt, written, events, press, frame };
};

const choices = (selected, disabled = '') => ['A', 'B', 'C'].map((title) => ({
  title, value: title, selected: selected.includes(title), disabled: disabled.includes(title)
}));

const row = (title, on = false, arrow = ' ') => `${on ? figures.radioOn : figures.radioOff} ${arrow} ${title}`;

test('multiselect choices', (t) => {
  t.plan(2);

  const { prompt } = setup({ choices: ['A', { title: 'B' }, { value: 'C' }, { title: 'D', value: 0 }] });
  t.same(prompt.value.map((v) => [v.title, v.value]), [['A', 0], ['B', 1], ['C', 'C'], ['D', 0]],
    'value falls back to the index and title to the value');
  t.same(setup({ overrideRender: true }).written, [], 'overrideRender skips the first render');
});

test('multiselect cursor keys', (t) => {
  // [key name, ctrl, initial cursor, expected cursor]
  const cases = [
    ['down', false, 0, 1], ['down', false, 2, 0],
    ['up', false, 2, 1], ['up', false, 0, 2],
    ['tab', false, 1, 2], ['tab', false, 2, 0],
    ['a', true, 2, 0], ['e', true, 0, 2], ['g', true, 2, 0]
  ];
  t.plan(cases.length);

  cases.forEach(([name, ctrl, initial, expected]) => {
    const { prompt, press } = setup({ cursor: initial });
    press(name, undefined, ctrl);
    t.equal(prompt.cursor, expected, `${ctrl ? 'ctrl+' : ''}${name} moves from ${initial} to ${expected}`);
  });
});

test('multiselect selection keys', (t) => {
  // [label, key name, str, options, expected selection, rings the bell]
  const cases = [
    ['right', 'right', undefined, {}, 'A', false],
    ['right at max', 'right', undefined, { choices: choices('B'), max: 1 }, 'B', true],
    ['left', 'left', undefined, { choices: choices('AB') }, 'B', false],
    ['space', 'space', ' ', {}, 'A', false],
    ['space when selected', 'space', ' ', { choices: choices('AB') }, 'B', false],
    ['space when disabled', 'space', ' ', { choices: choices('', 'A') }, '', true],
    ['space at max', 'space', ' ', { choices: choices('B'), max: 1 }, 'B', true],
    ['a skips disabled choices', 'a', 'a', { choices: choices('', 'B') }, 'AC', false],
    ['a when selected', 'a', 'a', { choices: choices('AB') }, '', false],
    ['a when disabled', 'a', 'a', { choices: choices('', 'A') }, '', true],
    ['a with max', 'a', 'a', { max: 3 }, '', true],
    ['other character', 'x', 'x', { choices: choices('B') }, 'B', true]
  ];
  t.plan(cases.length * 2);

  cases.forEach(([label, name, str, opts, expected, bell]) => {
    const { prompt, written, press } = setup(opts);
    press(name, str);
    t.equal(prompt.selected().map((v) => v.title).join(''), expected, `${label}: selection is "${expected}"`);
    t.equal(written.includes(beep), bell, `${label}: ${bell ? 'rings' : 'does not ring'} the bell`);
  });
});

test('multiselect min', (t) => {
  t.plan(3);

  const error = 'You must select a minimum of 1 choices.';
  const { events, press, frame } = setup({ min: 1 });
  press('return');
  t.ok(frame().includes(error) && !events.length, 'shows an error instead of submitting');
  press('space', ' ');
  t.notOk(frame().includes(error), 'error is cleared on the next render');
  press('return');
  t.same(events.map(([name]) => name), ['state', 'submit'], 'submits once enough choices are selected');
});

test('multiselect instructions and warning', (t) => {
  t.plan(5);

  const render = (opts) => setup(opts).frame();
  t.ok(render({ instructions: undefined }).includes('a: Toggle all'), 'default instructions');
  t.notOk(render({ instructions: undefined, max: 2 }).includes('a: Toggle all'), 'no toggle all with max');
  t.ok(render({ instructions: 'Do this' }).includes('Do this'), 'custom instructions');
  t.notOk(render().includes('This option is disabled'), 'no warning on an enabled choice');
  t.ok(render({ choices: choices('', 'A') }).includes('This option is disabled'), 'warning on a disabled choice');
});

test('multiselect descriptions', (t) => {
  t.plan(3);

  const lines = (description) => setup({ choices: [{ title: 'A', description }] }).frame()
    .split('\n').slice(1).map((line) => line.trim());
  const long = 'word '.repeat(20).trim();
  t.same(lines('short'), [`${row('A')} - short`], 'short description is inline');
  t.same(lines('one\ntwo'), [row('A'), 'one', 'two'], 'multiline description is below the title');
  t.equal(lines(long).slice(1).join(' '), long, 'long description is below the title');
});

test('multiselect pagination', (t) => {
  t.plan(3);

  const { arrowUp, arrowDown } = figures;
  const page = (initial) => setup({ choices: ['1', '2', '3', '4', '5'], optionsPerPage: 3, cursor: initial })
    .frame().split('\n').slice(1);
  t.same(page(0), [row('1'), row('2'), row('3', false, arrowDown)], 'first page');
  t.same(page(2), [row('2', false, arrowUp), row('3'), row('4', false, arrowDown)], 'middle page');
  t.equal(strip(setup().prompt.paginateOptions([])), 'No matches for this query.', 'no options');
});

[
  ['submit', 'return', false, 'submit', figures.tick],
  ['abort', 'c', true, 'abort', figures.cross],
  ['exit', 'escape', false, 'abort', figures.cross]
].forEach(([label, name, ctrl, event, symbol]) => {
  test(`multiselect ${label}`, (t) => {
    t.plan(4);

    const { prompt, written, events, press, frame } = setup({ choices: choices('AC') });
    press(name, undefined, ctrl);
    t.same(events.map(([type]) => type), ['state', event], `emits state and ${event}`);
    t.equal(frame(), `${symbol} Pick ${figures.pointerSmall} A, C`, 'renders the selected titles');
    t.same(written.slice(-2), ['\n', cursor.show], 'ends the line and restores the cursor');
    const count = written.length;
    prompt.render();
    t.equal(written.length, count, 'does not render once closed');
  });
});
