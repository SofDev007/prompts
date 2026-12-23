'use strict';

const test = require('tape');
const Meridiem = require('../lib/dateparts/meridiem');
const DatePart = require('../lib/dateparts/datepart');

const at = (h) => new Date(2020, 0, 15, h, 30, 0);

test('meridiem constructor', (t) => {
  t.plan(4);
  const date = at(5);
  const part = new Meridiem({ token: 'a', date });
  t.ok(part instanceof DatePart, 'extends DatePart');
  t.equal(part.date, date, 'keeps given date');
  t.equal(part.token, 'a', 'keeps token');
  const bare = new Meridiem();
  t.ok(bare.date instanceof Date, 'defaults to a new date without options');
});

test('meridiem up', (t) => {
  t.plan(6);
  const morning = new Meridiem({ token: 'a', date: at(9) });
  morning.up();
  t.equal(morning.date.getHours(), 21, 'up moves morning to evening');
  t.equal(morning.date.getDate(), 15, 'up keeps the same day');
  morning.up();
  t.equal(morning.date.getHours(), 9, 'up moves evening back to morning');
  t.equal(morning.date.getDate(), 15, 'up does not roll over the day');

  const midnight = new Meridiem({ token: 'a', date: at(0) });
  midnight.up();
  t.equal(midnight.date.getHours(), 12, 'up moves midnight to noon');
  t.equal(midnight.date.getMinutes(), 30, 'up keeps minutes');
});

test('meridiem down', (t) => {
  t.plan(4);
  const evening = new Meridiem({ token: 'A', date: at(23) });
  evening.down();
  t.equal(evening.date.getHours(), 11, 'down moves evening to morning');
  t.equal(evening.date.getDate(), 15, 'down keeps the same day');
  evening.down();
  t.equal(evening.date.getHours(), 23, 'down moves morning back to evening');
  t.equal(evening.date.getDate(), 15, 'down does not roll back the day');
});

test('meridiem toString lowercase token', (t) => {
  t.plan(4);
  t.equal(new Meridiem({ token: 'a', date: at(0) }).toString(), 'am', 'midnight is am');
  t.equal(new Meridiem({ token: 'a', date: at(11) }).toString(), 'am', 'morning is am');
  t.equal(new Meridiem({ token: 'a', date: at(13) }).toString(), 'pm', 'afternoon is pm');
  t.equal(new Meridiem({ token: 'a', date: at(23) }).toString(), 'pm', 'late evening is pm');
});

test('meridiem toString uppercase token', (t) => {
  t.plan(3);
  t.equal(new Meridiem({ token: 'A', date: at(8) }).toString(), 'AM', 'A uppercases am');
  t.equal(new Meridiem({ token: 'A', date: at(18) }).toString(), 'PM', 'A uppercases pm');
  const part = new Meridiem({ token: 'A', date: at(8) });
  part.up();
  t.equal(part.toString(), 'PM', 'reflects change after up');
});
