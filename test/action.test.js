'use strict';

const test = require('tape');
const action = require('../lib/util/action');

test('action ignores meta keys except escape', (t) => {
  t.plan(4);
  t.equal(action({ meta: true, name: 'a' }), undefined, 'meta + a is ignored');
  t.equal(action({ meta: true, name: 'return' }), undefined, 'meta + return is ignored');
  t.equal(action({ meta: true, ctrl: true, name: 'c' }), undefined, 'meta + ctrl + c is ignored');
  t.equal(action({ meta: true, name: 'escape' }), 'exit', 'meta + escape exits');
});

test('action ctrl shortcuts', (t) => {
  t.plan(7);
  t.equal(action({ ctrl: true, name: 'a' }), 'first', 'ctrl + a');
  t.equal(action({ ctrl: true, name: 'c' }), 'abort', 'ctrl + c');
  t.equal(action({ ctrl: true, name: 'd' }), 'abort', 'ctrl + d');
  t.equal(action({ ctrl: true, name: 'e' }), 'last', 'ctrl + e');
  t.equal(action({ ctrl: true, name: 'g' }), 'reset', 'ctrl + g');
  t.equal(action({ ctrl: true, name: 'return' }), 'submit', 'unmapped ctrl key falls through');
  t.equal(action({ ctrl: true, name: 'x' }), false, 'unknown ctrl key is false');
});

test('action without ctrl ignores ctrl letters', (t) => {
  t.plan(5);
  t.equal(action({ name: 'a' }), false, 'a');
  t.equal(action({ name: 'c' }), false, 'c');
  t.equal(action({ name: 'd' }), false, 'd');
  t.equal(action({ name: 'e' }), false, 'e');
  t.equal(action({ name: 'g' }), false, 'g');
});

test('action select navigation keys', (t) => {
  t.plan(5);
  t.equal(action({ name: 'j' }, true), 'down', 'j in select');
  t.equal(action({ name: 'k' }, true), 'up', 'k in select');
  t.equal(action({ name: 'j' }), false, 'j outside select');
  t.equal(action({ name: 'k' }, false), false, 'k outside select');
  t.equal(action({ name: 'return' }, true), 'submit', 'other keys fall through in select');
});

test('action named keys', (t) => {
  const cases = [
    ['return', 'submit'],
    ['enter', 'submit'],
    ['backspace', 'delete'],
    ['delete', 'deleteForward'],
    ['abort', 'abort'],
    ['escape', 'exit'],
    ['tab', 'next'],
    ['pagedown', 'nextPage'],
    ['pageup', 'prevPage'],
    ['home', 'home'],
    ['end', 'end'],
    ['up', 'up'],
    ['down', 'down'],
    ['right', 'right'],
    ['left', 'left']
  ];
  t.plan(cases.length);
  for (const [name, expected] of cases) {
    t.equal(action({ name }), expected, name);
  }
});

test('action unknown keys', (t) => {
  t.plan(3);
  t.equal(action({ name: 'z' }), false, 'unmapped letter');
  t.equal(action({}), false, 'key without name');
  t.equal(action({ meta: false, ctrl: false, name: undefined }, true), false, 'empty key in select');
});
