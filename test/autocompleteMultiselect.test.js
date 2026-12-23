'use strict';

const test = require('tape');
const color = require('kleur');
const { PassThrough } = require('stream');
const { beep, cursor } = require('sisteransi');
const AutocompleteMultiselectPrompt = require('../lib/elements/autocompleteMultiselect');
const { strip, figures } = require('../lib/util');

const fruits = ['Apple', 'Banana', 'Cherry', 'Apricot'];

const setup = (opts) => {
  const stdin = new PassThrough();
  const written = [];
  const stdout = { columns: 80, write: (str) => written.push(str) };
  const prompt = new AutocompleteMultiselectPrompt({
    message: 'Pick', choices: fruits, instructions: false, stdin, stdout, ...opts
  });
  const events = [];
  ['state', 'submit', 'abort'].forEach((name) => prompt.on(name, () => events.push(name)));
  const press = (name, str, ctrl = false) => stdin.emit('keypress', str, { name, ctrl });
  const type = (text) => text.split('').forEach((char) => press(char, char));
  // last rendered frame, without escape codes
  const frame = () => strip(written.filter((str) => str.includes('Pick')).pop());
  const matches = () => prompt.filteredOptions.map((v) => v.title);
  const selected = () => prompt.selected().map((v) => v.title).join('');
  return { prompt, written, events, press, type, frame, matches, selected };
};

const choices = (selected, disabled = '') => ['A', 'B', 'C'].map((title) => ({
  title, value: title, selected: selected.includes(title), disabled: disabled.includes(title)
}));

test('autocompleteMultiselect cursor keys', (t) => {
  // [key name, ctrl, filter, initial cursor, expected title]
  const cases = [
    ['down', false, '', 0, 'Banana'], ['down', false, 'ap', 3, 'Apple'],
    ['up', false, '', 2, 'Banana'], ['up', false, 'ap', 0, 'Apricot'],
    ['tab', false, '', 1, 'Cherry'], ['tab', false, 'ap', 3, 'Apple'],
    ['a', true, '', 2, 'Apple'], ['e', true, 'an', 0, 'Banana']
  ];
  t.plan(cases.length);

  cases.forEach(([name, ctrl, filter, initial, expected]) => {
    const { prompt, press, type } = setup({ cursor: initial });
    type(filter);
    press(name, undefined, ctrl);
    t.equal(prompt.filteredOptions[prompt.cursor].title, expected, `${name} with filter "${filter}" moves to ${expected}`);
  });
});

test('autocompleteMultiselect selection keys', (t) => {
  // [label, key name, str, options, expected selection, rings the bell]
  const cases = [
    ['right', 'right', undefined, { choices: choices('') }, 'A', false],
    ['right at max', 'right', undefined, { choices: choices('B'), max: 1 }, 'B', true],
    ['left', 'left', undefined, { choices: choices('AB') }, 'B', false],
    ['space', 'space', ' ', { choices: choices('') }, 'A', false],
    ['space when selected', 'space', ' ', { choices: choices('AB') }, 'B', false],
    ['space when disabled', 'space', ' ', { choices: choices('', 'A') }, '', true],
    ['space at max', 'space', ' ', { choices: choices('B'), max: 1 }, 'B', true]
  ];
  t.plan(cases.length * 2);

  cases.forEach(([label, name, str, opts, expected, bell]) => {
    const { written, press, selected } = setup(opts);
    press(name, str);
    t.equal(selected(), expected, `${label}: selection is "${expected}"`);
    t.equal(written.includes(beep), bell, `${label}: ${bell ? 'rings' : 'does not ring'} the bell`);
  });
});

test('autocompleteMultiselect filter', (t) => {
  t.plan(6);

  const mixed = [{ title: 'One', value: 'first' }, { title: 2, value: 'second' }, { title: 3, value: 3 }];
  [['AP', fruits, ['Apple', 'Apricot']], ['FIRST', mixed, ['One']], ['sec', mixed, [2]], ['3', mixed, []]]
    .forEach(([input, list, expected]) => {
      const { type, matches } = setup({ choices: list });
      type(input);
      t.same(matches(), expected, `"${input}" matches ${expected.length} choices by title or value`);
    });
  const { type, frame } = setup();
  t.ok(frame().includes('Filtered results for: Enter something to filter'), 'shows a placeholder without input');
  type('apx');
  t.ok(frame().endsWith('Filtered results for: apx\nNo matches for this query.'), 'shows the input without matches');
});

test('autocompleteMultiselect delete and highlight', (t) => {
  t.plan(5);

  const { prompt, written, press, type, matches } = setup({ cursor: 3 });
  type('ap');
  t.equal(prompt.cursor, 1, 'highlight follows the choice to its new position');
  press('backspace');
  press('backspace');
  t.same(matches(), fruits, 'lists every choice once the input is empty');
  t.equal(prompt.cursor, 3, 'highlight follows the choice back');
  const count = written.length;
  press('backspace');
  t.equal(written.length, count, 'does nothing without input');
  type('an');
  t.equal(prompt.cursor, 0, 'highlights the first match when the choice is filtered out');
});

test('autocompleteMultiselect min', (t) => {
  t.plan(3);

  const error = 'You must select a minimum of 1 choices.';
  const { written, events, press, frame } = setup({ min: 1 });
  const count = written.length;
  press('return');
  const shown = written.slice(count).some((str) => strip(str).includes(error));
  t.ok(shown && !events.length, 'shows an error instead of submitting');
  press('space', ' ');
  t.notOk(frame().includes(error), 'error is cleared on the next render');
  press('return');
  t.same(events, ['state', 'submit'], 'submits once enough choices are selected');
});

test('autocompleteMultiselect keys act on the filtered choices', (t) => {
  t.plan(4);

  const { press, type, selected } = setup();
  type('ch');
  press('right');
  t.equal(selected(), 'Cherry', 'right selects the highlighted match');
  press('left');
  t.equal(selected(), '', 'left deselects the highlighted match');
  press('space', ' ');
  t.equal(selected(), 'Cherry', 'space selects the highlighted match');
  press('backspace');
  press('backspace');
  press('space', ' ');
  t.equal(selected(), '', 'space deselects the match once the filter is cleared');
});

test('autocompleteMultiselect instructions and warning', (t) => {
  t.plan(5);

  const render = (opts) => setup(opts).frame();
  t.ok(render({ instructions: undefined }).includes('[a,b,c]/delete: Filter choices'), 'default instructions');
  t.notOk(render().includes('Instructions:'), 'no instructions when false');
  t.ok(render({ instructions: 'Do this' }).includes('Do this'), 'custom instructions');
  t.notOk(render({ choices: choices('', 'B') }).includes('is disabled'), 'no warning on an enabled choice');
  t.ok(render({ choices: choices('', 'A') }).includes('is disabled'), 'warning on a disabled choice');
});

test('autocompleteMultiselect choice styles', (t) => {
  t.plan(5);

  const wasEnabled = color.enabled;
  color.enabled = true;
  try {
    const { prompt } = setup();
    const render = (v, highlighted) => prompt.renderOption(highlighted ? 0 : 1, { title: 'A', ...v }, 0, ' ');
    const off = `${figures.radioOff}   `;
    t.equal(render({}, false), `${off}A`, 'enabled');
    t.equal(render({}, true), off + color.cyan().underline('A'), 'enabled and highlighted');
    t.equal(render({ disabled: true }, false), off + color.strikethrough().gray('A'), 'disabled');
    t.equal(render({ disabled: true }, true), off + color.gray().underline('A'), 'disabled and highlighted');
    t.equal(render({ selected: true }, false), `${color.green(figures.radioOn)}   A`, 'selected');
  } finally {
    color.enabled = wasEnabled;
  }
});

[['return', false, 'submit', figures.tick], ['c', true, 'abort', figures.cross]].forEach(([name, ctrl, event, symbol]) => {
  test(`autocompleteMultiselect ${event}`, (t) => {
    t.plan(4);

    const { prompt, written, events, press, frame } = setup({ choices: choices('AC'), min: 2 });
    press(name, undefined, ctrl);
    t.same(events, ['state', event], `emits state and ${event}`);
    t.equal(frame(), `${symbol} Pick ${figures.pointerSmall} A, C`, 'renders the selected titles');
    t.same(written.slice(-2), ['\n', cursor.show], 'ends the line and restores the cursor');
    const count = written.length;
    prompt.render();
    t.equal(written.length, count, 'does not render once closed');
  });
});
