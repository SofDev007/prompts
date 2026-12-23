'use strict';

const test = require('tape');
const Day = require('../lib/dateparts/day');
const DatePart = require('../lib/dateparts/datepart');

// 2020-01-15 is a Wednesday (getDay() === 3)
const on = (d, m = 0) => new Date(2020, m, d, 12, 0, 0);

const locales = {
  weekdays: ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
  weekdaysShort: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
};

test('day constructor', (t) => {
  t.plan(5);
  const date = on(15);
  const part = new Day({ token: 'DD', date, locales });
  t.ok(part instanceof DatePart, 'extends DatePart');
  t.equal(part.date, date, 'keeps given date');
  t.equal(part.token, 'DD', 'keeps token');
  t.equal(part.locales, locales, 'keeps locales');
  const bare = new Day();
  t.ok(bare.date instanceof Date, 'defaults to a new date without options');
});

test('day up and down', (t) => {
  t.plan(6);
  const part = new Day({ token: 'D', date: on(15) });
  part.up();
  t.equal(part.date.getDate(), 16, 'up adds one day');
  part.down();
  part.down();
  t.equal(part.date.getDate(), 14, 'down subtracts one day');

  const last = new Day({ token: 'D', date: on(31) });
  last.up();
  t.equal(last.date.getDate(), 1, 'up wraps past end of month');
  t.equal(last.date.getMonth(), 1, 'up rolls over to next month');

  const first = new Day({ token: 'D', date: on(1, 2) });
  first.down();
  t.equal(first.date.getDate(), 29, 'down wraps to last day of previous month (leap year)');
  t.equal(first.date.getMonth(), 1, 'down rolls back to previous month');
});

test('day setTo', (t) => {
  t.plan(4);
  const part = new Day({ token: 'DD', date: on(1) });
  part.setTo('7');
  t.equal(part.date.getDate(), 7, 'sets single digit');
  part.setTo('28');
  t.equal(part.date.getDate(), 28, 'sets two digits');
  part.setTo('312');
  t.equal(part.date.getDate(), 12, 'uses only the last two characters');
  part.setTo('05');
  t.equal(part.date.getDate(), 5, 'parses leading zero');
});

test('day toString DD and default token', (t) => {
  t.plan(4);
  t.equal(new Day({ token: 'DD', date: on(5) }).toString(), '05', 'DD pads to two digits');
  t.equal(new Day({ token: 'DD', date: on(25) }).toString(), '25', 'DD keeps two-digit day');
  t.equal(new Day({ token: 'D', date: on(5) }).toString(), 5, 'D returns unpadded number');
  t.equal(new Day({ date: on(25) }).toString(), 25, 'unknown token returns day of month');
});

test('day toString Do ordinal suffixes', (t) => {
  t.plan(8);
  const ord = (d) => new Day({ token: 'Do', date: on(d) }).toString();
  t.equal(ord(1), '1st', 'st suffix for 1');
  t.equal(ord(2), '2nd', 'nd suffix for 2');
  t.equal(ord(3), '3rd', 'rd suffix for 3');
  t.equal(ord(4), '4th', 'th suffix for 4');
  t.equal(ord(10), '10th', 'th suffix for 10');
  t.equal(ord(21), '21st', 'st suffix for 21');
  t.equal(ord(22), '22nd', 'nd suffix for 22');
  t.equal(ord(23), '23rd', 'rd suffix for 23');
});

test('day toString weekday tokens', (t) => {
  t.plan(6);
  const wed = on(15);
  const sun = on(19);
  t.equal(new Day({ token: 'd', date: wed }).toString(), 4, 'd returns weekday index plus one');
  t.equal(new Day({ token: 'd', date: sun }).toString(), 1, 'd returns 1 for Sunday');
  t.equal(new Day({ token: 'ddd', date: wed, locales }).toString(), 'Wed', 'ddd returns short weekday');
  t.equal(new Day({ token: 'ddd', date: sun, locales }).toString(), 'Sun', 'ddd returns short Sunday');
  t.equal(new Day({ token: 'dddd', date: wed, locales }).toString(), 'Wednesday', 'dddd returns full weekday');
  t.equal(new Day({ token: 'dddd', date: sun, locales }).toString(), 'Sunday', 'dddd returns full Sunday');
});
