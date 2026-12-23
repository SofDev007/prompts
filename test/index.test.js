'use strict';

const test = require('tape');
const prompt = require('../lib/index');
const prompts = require('../lib/prompts');

const reset = () => {
  delete prompt._injected;
  delete prompt._override;
};
const q = (name, extra = {}) => ({ type: 'text', name, message: name, ...extra });

test('index exports and defaults', async (t) => {
  reset();
  t.equal(prompt.prompt, prompt, 'exports prompt as a named export');
  t.equal(prompt.prompts, prompts, 'exports the prompt types');
  t.same(await prompt(), {}, 'resolves an empty object by default');
  t.same(await prompt([]), {}, 'resolves an empty object for an empty array');
  t.end();
});

test('index inject', async (t) => {
  reset();
  prompt.inject(['a']);
  prompt.inject([undefined, undefined]);
  t.same(prompt._injected, ['a', undefined, undefined], 'concatenates injected answers');
  t.same(await prompt(q('single')), { single: 'a' }, 'accepts a single question object');
  t.same(await prompt([q('b', { initial: 'fallback' }), q('c')]), { b: 'fallback', c: undefined }, 'undefined answers fall back to initial');
  reset();
  t.end();
});

test('index type function', async (t) => {
  reset();
  prompt.inject(['first', 'third']);
  const calls = [];
  const skipped = { type: (prev, values, question) => { calls.push([prev, values, question.name]); return null; }, name: 'second', message: 'second' };
  const typed = { type: () => 'text', name: 'third', message: 'third' };
  t.same(await prompt([q('first'), skipped, typed]), { first: 'first', third: 'third' }, 'skips questions with a falsy type');
  t.same(calls, [['first', { first: 'first' }, 'second']], 'type receives previous answer, answers and question');
  t.equal(skipped.type, null, 'stores the evaluated falsy type');
  t.equal(typed.type, 'text', 'stores the evaluated truthy type');
  reset();
  t.end();
});

test('index dynamic properties', async (t) => {
  reset();
  prompt.inject(['one', 'two']);
  const calls = [];
  const format = (val) => val;
  const validate = () => true;
  const first = q('one');
  const second = {
    type: 'text',
    name: (prev, values, last) => { calls.push([prev, values, last]); return 'renamed'; },
    message: () => 'dynamic message',
    initial: async () => 'async initial',
    format,
    validate
  };
  t.same(await prompt([first, second]), { one: 'one', renamed: 'two' }, 'uses the evaluated name');
  t.same(calls, [['one', { one: 'one' }, first]], 'property functions receive answer, answers and last prompt');
  t.equal(second.message, 'dynamic message', 'evaluates function messages');
  t.equal(second.initial, 'async initial', 'awaits async property functions');
  t.equal(second.format, format, 'does not invoke format');
  t.equal(second.validate, validate, 'does not invoke validate');
  reset();
  t.end();
});

test('index errors', async (t) => {
  reset();
  t.plan(2);
  await prompt({ type: 'text', name: 'a' })
    .catch((err) => t.equal(err.message, 'prompt message is required', 'requires a string message'));
  await prompt(q('a', { type: 'unknown' }))
    .catch((err) => t.equal(err.message, 'prompt type (unknown) is not defined', 'rejects unknown types'));
});

test('index format', async (t) => {
  reset();
  prompt.inject(['a', 'b']);
  const seen = [];
  const answers = await prompt([
    q('a', { format: (val) => val.toUpperCase() }),
    q('b', { validate: () => 'invalid', format: async (val, values) => { seen.push({ ...values }); return `${val}!`; } })
  ]);
  t.same(answers, { a: 'A', b: 'b!' }, 'formats injected answers without validating them');
  t.same(seen, [{ a: 'A' }], 'format receives the answers so far');
  reset();
  t.end();
});

test('index override', async (t) => {
  reset();
  const values = { a: 'overridden', b: 'bad', c: 'x', e: 'drop' };
  prompt.override(values);
  t.notEqual(prompt._override, values, 'copies the override answers');
  t.same(prompt._override, values, 'stores the override answers');
  prompt.inject(['injected b', 'injected d', 'injected e']);
  const answers = await prompt([
    q('a'),
    q('b', { validate: (val) => val !== 'bad' }),
    q('c', { validate: () => true, format: (val) => `${val}${val}` }),
    q('d'),
    q('e', { format: (val) => (val === 'drop' ? undefined : val) })
  ]);
  t.same(answers, { a: 'overridden', b: 'injected b', c: 'xx', d: 'injected d', e: 'injected e' },
    'uses valid overrides and prompts for invalid, undefined or missing ones');
  t.same(prompt._injected, [], 'only consumes injected answers when needed');
  reset();
  t.end();
});

test('index onSubmit', async (t) => {
  reset();
  prompt.inject(['a', 'b', 'c']);
  const calls = [];
  const onSubmit = (question, answer, values) => {
    calls.push([question.name, answer, { ...values }]);
    return answer === 'b';
  };
  t.same(await prompt([q('a'), q('b'), q('c')], { onSubmit }), { a: 'a', b: 'b' }, 'stops when onSubmit returns true');
  t.same(calls, [['a', 'a', { a: 'a' }], ['b', 'b', { a: 'a', b: 'b' }]], 'onSubmit receives question, answer and answers');
  t.same(prompt._injected, ['c'], 'does not ask the remaining questions');
  reset();
  t.end();
});

test('index onCancel', async (t) => {
  reset();
  const calls = [];
  const onCancel = (question, values) => { calls.push([question.name, { ...values }]); return true; };
  prompt.inject([new Error('cancel'), 'b']);
  t.same(await prompt([q('a'), q('b')], { onCancel }), { b: 'b' }, 'continues when onCancel returns true');
  t.same(calls, [['a', {}]], 'onCancel receives question and answers');
  prompt.inject([new Error('cancel'), 'b']);
  t.same(await prompt([q('a'), q('b')]), {}, 'stops by default when a prompt is cancelled');
  t.same(prompt._injected, ['b'], 'does not ask the remaining questions');
  reset();
  prompt.inject(['a']);
  const onSubmit = () => { throw new Error('fail'); };
  t.same(await prompt(q('a'), { onSubmit, onCancel: async () => false }), { a: 'a' }, 'treats onSubmit errors as a cancel');
  reset();
  t.end();
});
