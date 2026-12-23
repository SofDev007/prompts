'use strict';

const test = require('tape');
const DatePart = require('../lib/dateparts/datepart');
const Minutes = require('../lib/dateparts/minutes');

test('datepart constructor', (t) => {
  t.plan(7);
  const date = new Date(2020, 0, 15, 10, 5, 0);
  const locales = { months: ['January'] };
  const parts = [];
  const part = new DatePart({ token: 'YYYY', date, parts, locales });
  t.equal(part.token, 'YYYY', 'keeps token');
  t.equal(part.date, date, 'keeps given date');
  t.equal(part.parts, parts, 'keeps given parts');
  t.equal(part.locales, locales, 'keeps given locales');

  const bare = new DatePart({});
  t.ok(bare.date instanceof Date, 'defaults to a new date');
  t.deepEqual(bare.parts, [bare], 'defaults parts to itself');
  t.deepEqual(bare.locales, {}, 'defaults locales to an empty object');
});

test('datepart constructor requires an options object', (t) => {
  t.plan(1);
  t.throws(() => new DatePart(), TypeError, 'throws without options');
});

test('datepart no-op methods', (t) => {
  t.plan(4);
  const date = new Date(2020, 0, 15, 10, 5, 0);
  const time = date.getTime();
  const part = new DatePart({ token: 'x', date });
  t.equal(part.up(), undefined, 'up returns undefined');
  t.equal(part.down(), undefined, 'down returns undefined');
  t.equal(part.setTo('5'), undefined, 'setTo returns undefined');
  t.equal(part.date.getTime(), time, 'date is unchanged');
});

test('datepart next', (t) => {
  t.plan(5);
  const parts = [];
  const a = new DatePart({ token: 'a', parts });
  const b = new DatePart({ token: 'b', parts });
  const c = new Minutes({ token: 'm', parts });
  parts.push(a, '/', b, '-', ':', c);
  t.equal(a.next(), b, 'skips literal strings to next part');
  t.equal(b.next(), c, 'finds subclass instances');
  t.equal(c.next(), undefined, 'last part has no next');

  const solo = new DatePart({ token: 'x' });
  t.equal(solo.next(), undefined, 'single default part has no next');

  const orphan = new DatePart({ token: 'o', parts: ['/', a] });
  t.equal(orphan.next(), a, 'part not in list starts from the beginning');
});

test('datepart prev', (t) => {
  t.plan(5);
  const parts = [];
  const a = new Minutes({ token: 'm', parts });
  const b = new DatePart({ token: 'b', parts });
  const c = new DatePart({ token: 'c', parts });
  parts.push(a, '/', b, '-', ':', c);
  t.equal(c.prev(), b, 'skips literal strings to previous part');
  t.equal(b.prev(), a, 'finds subclass instances');
  t.equal(a.prev(), undefined, 'first part has no prev');
  t.deepEqual(parts, [a, '/', b, '-', ':', c], 'does not mutate parts order');

  const solo = new DatePart({ token: 'x' });
  t.equal(solo.prev(), undefined, 'single default part has no prev');
});

test('datepart toString', (t) => {
  t.plan(2);
  const date = new Date(2020, 0, 15, 10, 5, 0);
  const part = new DatePart({ token: 'x', date });
  t.equal(part.toString(), String(date), 'returns stringified date');
  t.equal(typeof part.toString(), 'string', 'returns a string');
});
