'use strict';

const test = require('tape');
const color = require('kleur');
const { PassThrough } = require('stream');
const { beep, cursor, erase } = require('sisteransi');
const ConfirmPrompt = require('../lib/elements/confirm');
const { strip, figures, clear } = require('../lib/util');

const setup = (opts) => {
  const stdin = new PassThrough();
  const written = [];
  const stdout = { columns: 80, write: (str) => written.push(str) };
  const prompt = new ConfirmPrompt({ message: 'Sure?', stdin, stdout, ...opts });
  const events = [];
  ['state', 'submit', 'abort'].forEach((name) => {
    prompt.on(name, (payload) => events.push([name, payload]));
  });
  const press = (str, key = {}) => stdin.emit('keypress', str, key);
  return { prompt, written, events, press };
};

test('confirm defaults', (t) => {
  t.plan(3);

  const { prompt, written } = setup();
  t.equal(prompt.value, undefined, 'value is undefined until answered');
  t.equal(prompt.initialValue, false, 'initial value is cast to false');
  t.same(written, [cursor.hide, erase.line + cursor.to(0) + prompt.outputText], 'hides the cursor and renders once');
  prompt.submit();
});

test('confirm without options', (t) => {
  t.plan(1);

  const originalWrite = process.stdout.write;
  let prompt;
  process.stdout.write = () => true;
  try {
    prompt = new ConfirmPrompt();
    prompt.submit();
  } finally {
    process.stdout.write = originalWrite;
  }
  t.equal(prompt.value, false, 'can be constructed without options');
});

test('confirm option labels', (t) => {
  // [label, options, expected option]
  const custom = { yesOption: '(J/n)', noOption: '(j/N)' };
  const cases = [
    ['no option without initial', {}, '(y/N)'],
    ['default yes option', { initial: true }, '(Y/n)'],
    ['default no option', { initial: false }, '(y/N)'],
    ['custom yes option', { initial: true, ...custom }, '(J/n)'],
    ['custom no option', { initial: false, ...custom }, '(j/N)']
  ];
  t.plan(cases.length);

  cases.forEach(([label, opts, expected]) => {
    const { prompt } = setup(opts);
    t.equal(strip(prompt.outputText), `? Sure? ${figures.pointerSmall} ${expected}`, `renders the ${label}`);
    prompt.submit();
  });
});

test('confirm styles', (t) => {
  t.plan(1);

  const wasEnabled = color.enabled;
  color.enabled = true;
  try {
    const { prompt } = setup();
    const expected = [color.bold('Sure?'), color.gray(figures.pointerSmall), color.gray('(y/N)')].join(' ');
    t.ok(prompt.outputText.endsWith(expected), 'message is bold and option is gray');
    prompt.submit();
  } finally {
    color.enabled = wasEnabled;
  }
});

test('confirm answers', (t) => {
  // [label, str, key name, options, expected value, expected answer]
  const custom = { yes: 'ja', no: 'nein' };
  const cases = [
    ['y', 'y', 'y', { initial: false }, true, 'yes'],
    ['Y', 'Y', 'y', { initial: false }, true, 'yes'],
    ['n', 'n', 'n', { initial: true }, false, 'no'],
    ['N', 'N', 'n', { initial: true }, false, 'no'],
    ['y with custom label', 'y', 'y', custom, true, 'ja'],
    ['n with custom label', 'n', 'n', custom, false, 'nein'],
    ['return without initial', '\r', 'return', {}, false, 'no'],
    ['return with initial true', '\r', 'return', { initial: true }, true, 'yes'],
    ['return with initial false', '\r', 'return', { initial: false }, false, 'no']
  ];
  t.plan(cases.length * 3);

  cases.forEach(([label, str, name, opts, value, answer]) => {
    const { prompt, written, events, press } = setup(opts);
    press(str, { name });
    t.same(events, [['state', { value, aborted: false, exited: false }], ['submit', value]], `${label} submits ${value}`);
    t.equal(strip(prompt.outputText), `${figures.tick} Sure? ${figures.ellipsis} ${answer}`, `${label} renders ${answer}`);
    t.same(written.slice(-2), ['\n', cursor.show], `${label} ends the line and restores the cursor`);
  });
});

test('confirm other character and reset', (t) => {
  t.plan(5);

  const { prompt, written, events, press } = setup({ initial: true });
  press('x', { name: 'x' });
  t.equal(written[written.length - 1], beep, 'other character rings the bell');
  t.equal(prompt.value, true, 'other character keeps the value');
  t.same(events, [], 'other character does not submit');

  const previous = prompt.outputText;
  prompt.value = false;
  written.length = 0;
  press(undefined, { name: 'g', ctrl: true });
  t.same(events, [['state', { value: true, aborted: false, exited: false }]], 'reset restores the initial value');
  t.same(written, [clear(previous, 80), erase.line + cursor.to(0) + prompt.outputText], 'reset clears and renders again');
  prompt.submit();
});

[
  ['abort', { name: 'c', ctrl: true }],
  ['exit', { name: 'escape' }]
].forEach(([name, key]) => {
  test(`confirm ${name}`, (t) => {
    t.plan(4);

    const { prompt, written, events, press } = setup({ initial: true });
    press(undefined, key);
    t.same(events, [['state', { value: true, aborted: true, exited: false }], ['abort', true]], 'emits state and abort');
    t.equal(strip(prompt.outputText), `${figures.cross} Sure? ${figures.ellipsis} yes`, 'renders the final state');
    t.same(written.slice(-2), ['\n', cursor.show], 'ends the line and restores the cursor');

    const count = written.length;
    prompt.render();
    t.equal(written.length, count, 'does not render once closed');
  });
});
