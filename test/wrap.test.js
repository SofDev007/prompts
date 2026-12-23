'use strict';

const test = require('tape');
const wrap = require('../lib/util/wrap');

test('wrap empty and missing input', (t) => {
  t.plan(3);
  t.equal(wrap('', { width: 10 }), ' ', 'empty string yields a single space');
  t.equal(wrap(undefined, { width: 10 }), ' ', 'undefined treated as empty');
  t.equal(wrap(null, { width: 10 }), ' ', 'null treated as empty');
});

test('wrap without margin', (t) => {
  t.plan(3);
  t.equal(wrap('hello world foo bar', { width: 10 }), ' hello\nworld foo\nbar', 'words wrap at width');
  t.equal(wrap('a b\nc d', { width: 10 }), ' a b\n c d', 'LF lines wrapped separately');
  t.equal(wrap('a b\r\nc d', { width: 10 }), ' a b\n c d', 'CRLF normalized to LF');
});

test('wrap width boundary', (t) => {
  t.plan(3);
  t.equal(wrap('aaa bbb', { width: 9 }), ' aaa bbb', 'line shorter than width stays joined');
  t.equal(wrap('aaa bbb', { width: 8 }), ' aaa\nbbb', 'line reaching width wraps');
  t.equal(wrap('aaa bbbbb', { width: 9 }), ' aaa\nbbbbb', 'long-ish word moves to next line');
});

test('wrap words longer than width', (t) => {
  t.plan(3);
  t.equal(wrap('superlongword tiny', { width: 5 }), ' superlongword\ntiny', 'oversized word is appended to current line');
  t.equal(wrap('tiny superlongword', { width: 6 }), ' tiny superlongword', 'oversized word does not start a new line');
  t.equal(wrap('ab cd', { width: 4, margin: 2 }), '   ab cd', 'margin counts toward oversized check');
});

test('wrap with numeric margin', (t) => {
  t.plan(3);
  t.equal(wrap('hello world foo bar', { width: 10, margin: 2 }), '   hello\n  world\n  foo bar', 'number margin indents lines');
  t.equal(wrap('hello world foo bar', { width: 10, margin: '2' }), '   hello\n  world\n  foo bar', 'numeric string margin parsed');
  t.equal(wrap('aaaa bbbb cccc', { width: 10, margin: 0 }), ' aaaa\nbbbb cccc', 'zero margin adds no indent');
});

test('wrap with string margin', (t) => {
  t.plan(2);
  t.equal(wrap('hello world', { width: 10, margin: '> ' }), '>  hello\n> world', 'non-numeric string used verbatim');
  t.equal(wrap('a b', { width: 10, margin: 'abc' }), 'abc a b', 'string margin prefixes first line');
});

test('wrap without width', (t) => {
  t.plan(2);
  t.equal(wrap('a b c', {}), '\na\nb\nc', 'undefined width puts every word on its own line');
  t.equal(wrap('a b'), '\na\nb', 'default options object');
});
