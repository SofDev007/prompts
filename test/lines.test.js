'use strict';

const test = require('tape');
const lines = require('../lib/util/lines');

test('lines without perLine', (t) => {
  t.plan(9);
  t.equal(lines(''), 1, 'empty string counts as one line');
  t.equal(lines(undefined), 1, 'undefined counts as one line');
  t.equal(lines(null), 1, 'null counts as one line');
  t.equal(lines('hello'), 1, 'single line');
  t.equal(lines('a\nb\nc'), 3, 'multiple lines with LF');
  t.equal(lines('a\r\nb\r\nc'), 3, 'multiple lines with CRLF');
  t.equal(lines('a\nb\r\nc'), 3, 'mixed line endings');
  t.equal(lines('a\n'), 2, 'trailing newline adds an empty line');
  t.equal(lines('a\rb'), 1, 'lone CR is not a line break');
});

test('lines with perLine', (t) => {
  t.plan(9);
  t.equal(lines('', 10), 0, 'empty string wraps to zero rows');
  t.equal(lines(undefined, 10), 0, 'undefined wraps to zero rows');
  t.equal(lines('hello', 10), 1, 'short line fits in one row');
  t.equal(lines('hello', 5), 1, 'line exactly perLine long fits in one row');
  t.equal(lines('hello!', 5), 2, 'line longer than perLine wraps');
  t.equal(lines('abcdefghijk', 5), 3, 'long line wraps across rows');
  t.equal(lines('abcdef\nab', 3), 3, 'rows summed across LF lines');
  t.equal(lines('abcdef\r\nab', 3), 3, 'rows summed across CRLF lines');
  t.equal(lines('a\n\nb', 4), 2, 'empty middle line takes no rows');
});

test('lines with falsy perLine', (t) => {
  t.plan(2);
  t.equal(lines('abcdef\nab', 0), 2, 'zero perLine returns line count');
  t.equal(lines('abcdef\nab', null), 2, 'null perLine returns line count');
});

test('lines strips ansi escapes', (t) => {
  t.plan(3);
  const colored = '\u001b[31mhello\u001b[39m';
  t.equal(lines(colored, 5), 1, 'escape codes do not count toward width');
  t.equal(lines(`${colored}\n${colored}`), 2, 'colored multiline count');
  t.equal(lines('\u001b[2K', 5), 0, 'escape-only input is empty');
});
