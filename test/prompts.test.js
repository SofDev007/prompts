'use strict';

const test = require('tape');
const { PassThrough } = require('stream');
const prompts = require('../lib/prompts');

const io = () => {
  const stdin = new PassThrough();
  const stdout = { columns: 80, write: () => true };
  const press = (str, key = {}) => stdin.emit('keypress', str, key);
  const type = (text) => [...text].forEach((c) => press(c, { name: c }));
  return { stdin, stdout, press, type };
};

const tick = () => new Promise((res) => setTimeout(res, 10));
const enter = ['\r', { name: 'return' }];
const ctrlC = [undefined, { name: 'c', ctrl: true }];
const escape = [undefined, { name: 'escape' }];

// Starts a prompt, types `text`, then presses `key` and returns { args, settled }.
const run = async (name, opts, text, key) => {
  const { stdin, stdout, press, type } = io();
  const args = { message: 'Question?', stdin, stdout, ...opts };
  const p = prompts[name](args);
  const settled = p.then((value) => ({ resolved: value }), (value) => ({ rejected: value }));
  await tick();
  if (text) type(text);
  await tick();
  press(...key);
  return { args, settled: await settled, isPromise: p instanceof Promise };
};

test('prompts resolve on submit', async (t) => {
  const date = new Date(2020, 0, 1);
  const choices = [{ title: 'A', value: 'a' }, { title: 'B', value: 'b', selected: true }];
  // [prompt, options, typed text, expected value]
  const cases = [
    ['text', {}, 'bob', 'bob'],
    ['text', { initial: 'alice' }, '', 'alice'],
    ['number', {}, '42', 42],
    ['confirm', { initial: true }, '', true],
    ['toggle', { initial: true }, '', true],
    ['select', { choices, initial: 1 }, '', 'b'],
    ['list', {}, 'a, b ,c', ['a', 'b', 'c']],
    ['list', { separator: ';' }, 'a; b,c', ['a', 'b,c']],
    ['multiselect', { choices }, '', ['b']],
    ['multiselect', { choices: { title: 'A', value: 'a', selected: true } }, '', ['a']],
    ['autocompleteMultiselect', { choices }, '', ['b']],
    ['autocompleteMultiselect', { choices: { title: 'A', value: 'a', selected: true } }, '', ['a']]
  ];
  t.plan(cases.length * 2 + 1);

  for (const [name, opts, text, expected] of cases) {
    const { settled, isPromise } = await run(name, opts, text, enter);
    t.ok(isPromise, `${name} returns a promise`);
    t.same(settled, { resolved: expected }, `${name} resolves with ${JSON.stringify(expected)}`);
  }

  const { settled } = await run('date', { initial: date }, '', enter);
  t.equal(settled.resolved.getTime(), date.getTime(), 'date resolves with the initial date');
});

test('prompts reject on abort', async (t) => {
  const choices = [{ title: 'A', value: 'a', selected: true }, { title: 'B', value: 'b' }];
  // [prompt, options, typed text, expected value]
  const cases = [
    ['text', {}, 'x', 'x'],
    ['confirm', { initial: true }, '', true],
    ['multiselect', { choices }, '', ['a']],
    ['autocompleteMultiselect', { choices }, '', ['a']]
  ];
  t.plan(cases.length);

  for (const [name, opts, text, expected] of cases) {
    const { settled } = await run(name, opts, text, ctrlC);
    t.same(settled, { rejected: expected }, `${name} rejects with ${JSON.stringify(expected)}`);
  }
});

test('prompts.text reports state changes through onState', async (t) => {
  t.plan(2);
  const states = [];
  const { settled } = await run('text', { onState: (s) => states.push(s) }, 'hi', enter);
  t.same(settled, { resolved: 'hi' }, 'resolves with typed value');
  t.same(states[states.length - 1], { value: 'hi', aborted: false, exited: false }, 'onState gets the final state');
});

test('prompts.password and prompts.invisible set the render style', async (t) => {
  t.plan(4);
  for (const name of ['password', 'invisible']) {
    const { args, settled } = await run(name, {}, 'secret', enter);
    t.equal(args.style, name, `${name} sets style to ${name}`);
    t.same(settled, { resolved: 'secret' }, `${name} resolves with typed value`);
  }
});

test('prompts.multiselect and autocompleteMultiselect copy and default choices', (t) => {
  t.plan(4);
  const choices = [{ title: 'A', value: 'a' }];
  for (const name of ['multiselect', 'autocompleteMultiselect']) {
    const { stdin, stdout } = io();
    const withChoices = { message: 'Pick', choices, stdin, stdout };
    prompts[name](withChoices);
    t.notEqual(withChoices.choices, choices, `${name} copies the choices array`);

    const withoutChoices = { message: 'Pick', stdin: io().stdin, stdout };
    // the element cannot render without choices, so this promise rejects
    prompts[name](withoutChoices).catch(() => {});
    t.same(withoutChoices.choices, [], `${name} defaults choices to an empty array`);
  }
});

test('prompts.autocomplete uses byTitle by default', async (t) => {
  t.plan(3);
  const choices = [
    { title: 'Apple', value: 'apple' },
    { title: 'Banana', value: 'banana' },
    { title: 'blueberry', value: 'blueberry' }
  ];
  const { args, settled } = await run('autocomplete', { choices }, 'bl', enter);
  t.same(settled, { resolved: 'blueberry' }, 'resolves with the matching choice');
  const filtered = await args.suggest('B', choices);
  t.same(filtered.map((c) => c.value), ['banana', 'blueberry'], 'filters by title prefix, ignoring case');
  t.same(await args.suggest('', choices), choices, 'empty input matches every choice');
});

test('prompts.autocomplete keeps a custom suggest and defaults choices', async (t) => {
  t.plan(3);
  const suggest = (input, choices) => Promise.resolve(choices);
  const { args, settled } = await run('autocomplete', { suggest }, '', enter);
  t.equal(args.suggest, suggest, 'keeps the custom suggest');
  t.same(args.choices, [], 'defaults choices to an empty array');
  t.same(settled, { resolved: undefined }, 'resolves undefined without choices');
});

test('prompts.autocomplete resolves through onExit on escape', async (t) => {
  t.plan(1);
  const { settled } = await run('autocomplete', { choices: [{ title: 'Apple', value: 'apple' }] }, '', escape);
  t.same(settled, { resolved: 'apple' }, 'exit resolves with the current value');
});
