'use strict';

const test = require('tape');
const color = require('kleur');
const { PassThrough } = require('stream');
const { beep, cursor, erase } = require('sisteransi');
const DatePrompt = require('../lib/elements/date');
const { strip, figures } = require('../lib/util');

const PREFIX = `? When? ${figures.pointerSmall} `;

const setup = (opts) => {
  const stdin = new PassThrough();
  const written = [];
  const stdout = { columns: 80, write: (str) => written.push(str) };
  const initial = new Date(2020, 0, 2, 15, 4, 5, 6); // a Thursday
  const prompt = new DatePrompt({ message: 'When?', initial, mask: 'YYYY-MM-DD', stdin, stdout, ...opts });
  const events = [];
  ['state', 'submit', 'abort'].forEach((name) => prompt.on(name, (payload) => events.push([name, payload])));
  const press = (name, ctrl = false) => stdin.emit('keypress', undefined, { name, ctrl });
  const type = (char) => stdin.emit('keypress', char, { name: char });
  const rendered = () => strip(prompt.outputText);
  return { prompt, written, events, press, type, rendered };
};

test('date defaults and setter', (t) => {
  t.plan(5);
  const { prompt, written, rendered } = setup({ mask: undefined });
  t.equal(written[0], cursor.hide, 'cursor is hidden on first render');
  t.equal(rendered(), `${PREFIX}2020-01-02 15:04:05`, 'renders the default mask');
  const date = new Date(2021, 5, 7);
  prompt.date = date;
  t.equal(prompt.value.getTime(), date.getTime(), 'sets the value');
  prompt.date = undefined;
  t.equal(prompt.value.getTime(), date.getTime(), 'ignores an empty date');

  const originalWrite = process.stdout.write;
  const before = Date.now();
  let bare;
  process.stdout.write = () => true;
  try {
    bare = new DatePrompt();
    bare.abort();
  } finally {
    process.stdout.write = originalWrite;
  }
  t.ok(bare.value.getTime() >= before && bare.value.getTime() <= Date.now(), 'defaults to the current date');
});

test('date edge cases', async (t) => {
  t.plan(8);
  const initial = new Date(2020, 0, 2, 15, 4, 5, 6);
  const { prompt, press, rendered } = setup({ initial });
  t.equal(prompt.value, initial, 'value is the initial date object');
  press('up');
  t.equal(initial.getFullYear(), 2021, 'changes update the initial date in place');
  prompt.date = new Date(1999, 11, 31);
  prompt.render();
  t.equal(rendered(), `${PREFIX}1999-12-31`, 'parts render the date set through the setter');

  const text = setup({ mask: 'now Z' });
  t.equal(text.prompt.cursor, -1, 'a mask without date parts selects nothing');
  t.same(text.prompt.parts, ['now Z'], 'unmatched characters stay as literal text');
  t.equal(text.rendered(), `${PREFIX}now Z`, 'renders the literal text');
  await text.prompt.submit();
  t.same(text.events.pop(), ['submit', new Date(2020, 0, 2, 15, 4, 5, 6)], 'submits the unchanged date');

  const exited = setup();
  exited.prompt.exit();
  t.same(exited.events.slice(-1), [['abort', exited.prompt.value]], 'exit aborts the prompt');
});

test('date masks and locales', (t) => {
  // [label, mask, expected text]
  const cases = [
    ['day', 'D DD Do d ddd dddd', '2 02 2nd 5 Thu Thursday'],
    ['month and year', 'M MM MMM MMMM YY YYYY', '1 01 Jan January 20 2020'],
    ['hours and meridiem', 'H HH h hh a A', '15 15 3 03 pm PM'],
    ['minutes to milliseconds', 'm mm s ss SSSS', '4 04 5 05 0006'],
    ['escaped characters', '\\D\\a D', 'Da 2'],
    ['quoted text with escaped quotes', '"a \\"Day\\" "D', 'a "Day" 2']
  ];
  t.plan(cases.length + 2);
  cases.forEach(([label, mask, expected]) => t.equal(setup({ mask }).rendered(), PREFIX + expected, label));
  const { prompt } = setup({ mask: '\\D: "on" D' });
  t.same(prompt.parts.map((part) => typeof part), ['string', 'object'], 'merges adjacent text');

  const locale = (names) => ({ locales: { weekdaysShort: names.split(',') } });
  const custom = setup({ mask: 'ddd MMM', ...locale('dom,lun,mar,mie,jue,vie,sab') });
  setup(locale('Sun,Mon,Tue,Wed,Thu,Fri,Sat')); // locales carry over to later prompts, so put the default back
  t.equal(custom.rendered(), `${PREFIX}jue Jan`, 'custom locales are merged with the defaults');
});

test('date keys', (t) => {
  // [label, keys pressed in order, expected text, rings the bell, mask]
  const cases = [
    ['up', ['up'], '2021-01-02', false],
    ['down', ['down'], '2019-01-02', false],
    ['right', ['right', 'up'], '2020-02-02', false],
    ['right on the last part', ['right', 'right', 'right', 'up'], '2020-01-03', true],
    ['left', ['right', 'right', 'left', 'up'], '2020-02-02', false],
    ['left on the first part', ['left', 'up'], '2021-01-02', true],
    ['tab', ['tab', 'down'], '2019-12-02', false],
    ['tab on the last part skips leading text', ['tab', 'tab', 'up'], 'on 3/1', false, '"on" D/M']
  ];
  t.plan(cases.length * 2);
  cases.forEach(([label, keys, expected, bell, mask = 'YYYY-MM-DD']) => {
    const { written, press, rendered } = setup({ mask });
    keys.forEach((key) => press(key));
    t.equal(rendered(), PREFIX + expected, `${label}: renders ${expected}`);
    t.equal(written.includes(beep), bell, `${label}: ${bell ? 'rings' : 'does not ring'} the bell`);
  });
});

test('date typed digits', (t) => {
  // [key pressed first, ctrl, character typed, expected text]
  const steps = [
    [null, false, '1', '01/01'], [null, false, '5', '15/01'], [null, false, 'x', '15/01'],
    ['up', false, '3', '03/01'], ['down', false, '3', '03/01'], ['right', false, '3', '03/03'], ['g', true, '4', '04/03']
  ];
  t.plan(steps.length);
  const { press, type, rendered } = setup({ mask: 'DD/MM' });
  steps.forEach(([key, ctrl, char, expected]) => {
    if (key) press(key, ctrl);
    type(char);
    t.equal(rendered(), PREFIX + expected, `${key ? `${key} then ` : ''}${char} renders ${expected}`);
  });
});

test('date validation', async (t) => {
  // [label, options, expected error]
  const cases = [
    ['default message', { validate: () => false }, 'Please Enter A Valid Value'],
    ['error option', { validate: () => false, error: 'Nope' }, 'Nope'],
    ['async returned message', { validate: async () => 'Too\nearly' }, 'Too\n  early']
  ];
  for (const [label, opts, expected] of cases) {
    const { prompt, events, press, rendered } = setup(opts);
    await prompt.submit();
    t.equal(rendered(), `${PREFIX}2020-01-02\n${figures.pointerSmall} ${expected}`, `${label}: renders the error`);
    t.notOk(prompt.done || events.some(([name]) => name === 'submit'), `${label}: does not submit`);
    press('escape');
    t.equal(rendered(), `${figures.cross} When? ${figures.pointerSmall} 2020-01-02`, `${label}: abort removes the error`);
  }
  const { prompt, written, events, press } = setup({ validate: (date) => date.getFullYear() > 2020 });
  await prompt.submit();
  const count = written.length;
  press('up');
  t.ok(written[count].endsWith(erase.lines(2)), 'erases as many lines as the previous error took');
  await prompt.submit();
  t.same(events.pop(), ['submit', new Date(2021, 0, 2, 15, 4, 5, 6)], 'submits the corrected value');
  t.end();
});

[['return', false, 'submit', figures.tick], ['c', true, 'abort', figures.cross], ['escape', false, 'abort', figures.cross]]
  .forEach(([key, ctrl, event, symbol]) => test(`date ${event} on ${key}`, async (t) => {
    const wasEnabled = color.enabled;
    color.enabled = true;
    const { prompt, written, events, press, rendered } = setup();
    const value = new Date(2020, 0, 2, 15, 4, 5, 6);
    t.ok(prompt.outputText.endsWith(` ${color.cyan().underline('2020')}-01-02`), 'highlights the selected part');
    press(key, ctrl);
    await new Promise(setImmediate); // submit validates asynchronously
    color.enabled = wasEnabled;
    t.same(events, [['state', { value, aborted: event === 'abort', exited: false }], [event, value]], `emits state and ${event}`);
    t.equal(rendered(), `${symbol} When? ${figures.pointerSmall} 2020-01-02`, 'renders the final state');
    t.ok(prompt.outputText.endsWith(' 2020-01-02'), 'nothing is highlighted once done');
    t.same(written.slice(-2), ['\n', cursor.show], 'ends the line and restores the cursor');
    prompt.render();
    t.equal(written[written.length - 1], cursor.show, 'does not render once closed');
    t.end();
  }));
