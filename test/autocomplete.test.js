'use strict';

const test = require('tape');
const { PassThrough } = require('stream');
const { beep, cursor } = require('sisteransi');
const AutocompletePrompt = require('../lib/elements/autocomplete');
const { strip, figures } = require('../lib/util');

const toChoices = (titles) => titles.map((title) => ({ title, value: title.toLowerCase() }));
const fruits = toChoices(['Apple', 'Banana', 'Cherry', 'Apricot']);
const startsWith = async (input, choices) => choices.filter((v) => v.title.toLowerCase().startsWith(input));
// lets pending suggestions resolve and render
const settle = () => new Promise((resolve) => setImmediate(resolve));

const setup = async (opts) => {
  const stdin = new PassThrough();
  const written = [];
  const stdout = { columns: 80, write: (str) => written.push(str) };
  const prompt = new AutocompletePrompt({ message: 'Pick', choices: fruits, suggest: startsWith, stdin, stdout, ...opts });
  await settle();
  const events = [];
  ['state', 'submit', 'abort', 'exit'].forEach((name) => prompt.on(name, (payload) => events.push([name, payload])));
  const press = (name, str, ctrl = false) => stdin.emit('keypress', str, { name, ctrl });
  const type = (text) => text.split('').forEach((char) => press(char, char));
  // last rendered frame, without escape codes
  const frame = () => strip(written.filter((str) => str.includes('Pick')).pop());
  const rows = () => frame().split('\n').slice(1).map((line) => line.trimEnd());
  return { prompt, written, events, press, type, frame, rows };
};

const row = (title, highlighted = false, arrow = ' ') => `${highlighted ? figures.pointer : ' '} ${arrow} ${title}`;

test('autocomplete initial value and fallback', async (t) => {
  const other = { title: 'Other', value: 'other' };
  // [options, input, expected line, expected value]
  const cases = [
    [{}, '', row('Apple', true), 'apple'], [{ initial: 2 }, '', row('Cherry', true), 'cherry'],
    [{ initial: 'Banana' }, '', row('Banana', true), 'banana'], [{ initial: 'cherry' }, '', row('Cherry', true), 'cherry'],
    [{ initial: 'Mango' }, '', row('Apple', true), 'apple'], [{ cursor: 3 }, '', row('Apricot', true), 'apricot'],
    [{ initial: 3 }, 'ap', row('Apricot', true), 'apricot'], [{ initial: 3 }, 'x', 'Apricot', 'apricot'],
    [{}, 'x', 'no matches found', undefined], [{ noMatches: 'Nothing' }, 'x', 'Nothing', undefined],
    [{ fallback: 'Other' }, 'x', 'Other', undefined], [{ fallback: '2' }, 'x', 'Cherry', 'cherry'],
    [{ fallback: other }, 'x', 'Other', 'other']
  ];
  t.plan(cases.length + 1);

  for (const [opts, input, line, value] of cases) {
    const { prompt, type, rows } = await setup(opts);
    type(input);
    await settle();
    t.same([rows().includes(line), prompt.value], [true, value], `${JSON.stringify(opts)} with "${input}" shows "${line}"`);
  }
  const { prompt } = await setup({ suggest: () => [other, { title: 'B' }, { value: 'c' }, 'D', ''] });
  t.same(prompt.suggestions.map((v) => [v.title, v.value]),
    [['Other', 'other'], ['B', 'B'], ['c', 'c'], ['D', 'D'], ['', '']], 'title and value fall back to each other');
});

test('autocomplete cursor keys', async (t) => {
  // [key name, ctrl, initial index, expected index]
  const cases = [
    ['down', false, 0, 1], ['down', false, 3, 0], ['up', false, 2, 1], ['up', false, 0, 3],
    ['tab', false, 1, 2], ['tab', false, 3, 0], ['a', true, 2, 0], ['e', true, 0, 3],
    ['pagedown', false, 0, 2], ['pagedown', false, 3, 3], ['pageup', false, 3, 1], ['pageup', false, 1, 0]
  ];
  t.plan(cases.length * 2);

  for (const [name, ctrl, initial, expected] of cases) {
    const { events, press, rows } = await setup({ initial, limit: 2 });
    const { title, value } = fruits[expected];
    press(name, undefined, ctrl);
    t.same(events, [['state', { value, aborted: false, exited: false }]], `${name} from ${initial} emits ${value}`);
    t.ok(rows().find((line) => line.startsWith(figures.pointer)).endsWith(` ${title}`), `highlights ${title}`);
  }
});

test('autocomplete input editing', async (t) => {
  // [key name, str, expected input, expected cursor, rings the bell]
  const steps = [
    ['left', undefined, '', 0, true], ['backspace', undefined, '', 0, true], ['b', 'b', 'b', 1, false],
    ['n', 'n', 'bn', 2, false], ['left', undefined, 'bn', 1, false], ['a', 'a', 'ban', 2, false],
    ['right', undefined, 'ban', 3, false], ['right', undefined, 'ban', 3, true], ['delete', undefined, 'ban', 3, true],
    ['left', undefined, 'ban', 2, false], ['backspace', undefined, 'bn', 1, false], ['delete', undefined, 'b', 1, false]
  ];
  t.plan(steps.length + 2);

  const { prompt, written, press, rows } = await setup({ initial: 2 });
  steps.forEach(([name, str, input, position, bell], i) => {
    written.length = 0;
    press(name, str);
    t.same([prompt.input, prompt.cursor, written.includes(beep)], [input, position, bell], `step ${i + 1}: ${name}`);
  });
  await settle();
  t.same(rows(), [row('Banana', true)], 'lists the matches for the edited input');
  press('g', undefined, true);
  await settle();
  t.same([prompt.input, prompt.value], ['', 'cherry'], 'reset clears the input and selects the initial choice');
});

test('autocomplete pending suggestions and clearFirst', async (t) => {
  t.plan(5);

  const pending = {};
  const suggest = (input) => new Promise((resolve) => { pending[input] = resolve; });
  const { prompt, written, press, type, frame, rows } = await setup({ suggest, clearFirst: true });
  type('ap');
  t.ok(frame().startsWith(`? Pick ${figures.ellipsis} ap`), 'shows an ellipsis while completing');
  pending.ap([fruits[3]]);
  pending.a(fruits);
  await settle();
  t.same(rows(), [row('Apricot', true)], 'ignores suggestions for an outdated input');
  written.length = 0;
  const completed = prompt.complete();
  pending.ap([fruits[0]]);
  await completed;
  t.same([prompt.value, written], ['apple', []], 'completes without rendering when there is no callback');
  press('escape');
  pending['']([fruits[1]]);
  await settle();
  t.same([prompt.input, prompt.value, !!prompt.closed], ['', 'banana', false], 'first escape only clears the input');
  press('escape');
  t.ok(prompt.closed && prompt.exited, 'second escape exits');
});

test('autocomplete descriptions and pagination', async (t) => {
  t.plan(5);

  const describe = async (description) => (await setup({ choices: [{ title: 'A', description }] })).rows();
  t.same(await describe('short'), [`${row('A', true)} - short`], 'short description is inline');
  t.same(await describe('one\ntwo'), [row('A', true), '    one', '    two'], 'multiline description is below the title');
  t.equal((await describe('word '.repeat(20)))[0], row('A', true), 'long description is below the title');
  const page = async (initial) => (await setup({ choices: toChoices([...'12345']), limit: 3, initial })).rows();
  t.same(await page(0), [row('1', true), row('2'), row('3', false, figures.arrowDown)], 'first page');
  t.same(await page(4), [row('3', false, figures.arrowUp), row('4'), row('5', true)], 'last page');
});

[['submit', 'return', false, figures.tick], ['abort', 'c', true, figures.cross], ['exit', 'escape', false, figures.cross]]
  .forEach(([event, name, ctrl, symbol]) => test(`autocomplete ${event}`, async (t) => {
    t.plan(3);

    const { prompt, written, events, press, frame } = await setup({ initial: 1 });
    press(name, undefined, ctrl);
    prompt.render();
    const state = { value: 'banana', aborted: event === 'abort', exited: event === 'exit' };
    t.same(events, [['state', state], [event, 'banana']], `emits state and ${event}`);
    t.equal(frame(), `${symbol} Pick ${figures.pointerSmall} Banana`, 'renders the selected title');
    t.same(written.slice(-2), ['\n', cursor.show], 'restores the cursor and does not render once closed');
  }));
