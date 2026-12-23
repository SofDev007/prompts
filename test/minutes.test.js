'use strict';

const test = require('tape');
const Minutes = require('../lib/dateparts/minutes');
const DatePart = require('../lib/dateparts/datepart');

const at = (h, m) => new Date(2020, 0, 15, h, m, 0);

test('minutes constructor', (t) => {
  t.plan(4);
  const date = at(10, 5);
  const part = new Minutes({ token: 'mm', date });
  t.ok(part instanceof DatePart, 'extends DatePart');
  t.equal(part.date, date, 'keeps given date');
  t.equal(part.token, 'mm', 'keeps token');
  const bare = new Minutes();
  t.ok(bare.date instanceof Date, 'defaults to a new date without options');
});

test('minutes up and down', (t) => {
  t.plan(8);
  const part = new Minutes({ token: 'm', date: at(10, 30) });
  part.up();
  t.equal(part.date.getMinutes(), 31, 'up adds one minute');
  part.down();
  part.down();
  t.equal(part.date.getMinutes(), 29, 'down subtracts one minute');
  t.equal(part.date.getHours(), 10, 'hour unchanged within the hour');

  const late = new Minutes({ token: 'm', date: at(10, 59) });
  late.up();
  t.equal(late.date.getMinutes(), 0, 'up wraps past 59');
  t.equal(late.date.getHours(), 11, 'up rolls over to next hour');

  const early = new Minutes({ token: 'm', date: at(10, 0) });
  early.down();
  t.equal(early.date.getMinutes(), 59, 'down wraps before 0');
  t.equal(early.date.getHours(), 9, 'down rolls back to previous hour');

  const midnight = new Minutes({ token: 'm', date: at(0, 0) });
  midnight.down();
  t.equal(midnight.date.getDate(), 14, 'down rolls back to previous day');
});

test('minutes setTo', (t) => {
  t.plan(5);
  const part = new Minutes({ token: 'mm', date: at(10, 1) });
  part.setTo('7');
  t.equal(part.date.getMinutes(), 7, 'sets single digit');
  part.setTo('45');
  t.equal(part.date.getMinutes(), 45, 'sets two digits');
  part.setTo('123');
  t.equal(part.date.getMinutes(), 23, 'uses only the last two characters');
  part.setTo('05');
  t.equal(part.date.getMinutes(), 5, 'parses leading zero');
  t.equal(part.date.getHours(), 10, 'leaves hours untouched');
});

test('minutes toString', (t) => {
  t.plan(6);
  t.equal(new Minutes({ token: 'm', date: at(10, 7) }).toString(), 7, 'm returns unpadded number');
  t.equal(new Minutes({ token: 'm', date: at(10, 0) }).toString(), 0, 'm shows zero as 0');
  t.equal(new Minutes({ token: 'm', date: at(10, 42) }).toString(), 42, 'm keeps two-digit minute');
  t.equal(new Minutes({ token: 'mm', date: at(10, 7) }).toString(), '07', 'mm pads to two digits');
  t.equal(new Minutes({ token: 'mm', date: at(10, 0) }).toString(), '00', 'mm shows zero as 00');
  t.equal(new Minutes({ token: 'mm', date: at(10, 42) }).toString(), '42', 'mm keeps two-digit minute');
});
