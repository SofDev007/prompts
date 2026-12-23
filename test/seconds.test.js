'use strict';

const test = require('tape');
const Seconds = require('../lib/dateparts/seconds');
const DatePart = require('../lib/dateparts/datepart');

const at = (m, s) => new Date(2020, 0, 15, 10, m, s);

test('seconds constructor', (t) => {
  t.plan(4);
  const date = at(5, 10);
  const part = new Seconds({ token: 'ss', date });
  t.ok(part instanceof DatePart, 'extends DatePart');
  t.equal(part.date, date, 'keeps given date');
  t.equal(part.token, 'ss', 'keeps token');
  const bare = new Seconds();
  t.ok(bare.date instanceof Date, 'defaults to a new date without options');
});

test('seconds up and down', (t) => {
  t.plan(8);
  const part = new Seconds({ token: 's', date: at(30, 30) });
  part.up();
  t.equal(part.date.getSeconds(), 31, 'up adds one second');
  part.down();
  part.down();
  t.equal(part.date.getSeconds(), 29, 'down subtracts one second');
  t.equal(part.date.getMinutes(), 30, 'minute unchanged within the minute');

  const late = new Seconds({ token: 's', date: at(30, 59) });
  late.up();
  t.equal(late.date.getSeconds(), 0, 'up wraps past 59');
  t.equal(late.date.getMinutes(), 31, 'up rolls over to next minute');

  const early = new Seconds({ token: 's', date: at(30, 0) });
  early.down();
  t.equal(early.date.getSeconds(), 59, 'down wraps before 0');
  t.equal(early.date.getMinutes(), 29, 'down rolls back to previous minute');

  const midnight = new Seconds({ token: 's', date: new Date(2020, 0, 15, 0, 0, 0) });
  midnight.down();
  t.equal(midnight.date.getDate(), 14, 'down rolls back to previous day');
});

test('seconds setTo', (t) => {
  t.plan(5);
  const part = new Seconds({ token: 'ss', date: at(20, 1) });
  part.setTo('7');
  t.equal(part.date.getSeconds(), 7, 'sets single digit');
  part.setTo('45');
  t.equal(part.date.getSeconds(), 45, 'sets two digits');
  part.setTo('123');
  t.equal(part.date.getSeconds(), 23, 'uses only the last two characters');
  part.setTo('05');
  t.equal(part.date.getSeconds(), 5, 'parses leading zero');
  t.equal(part.date.getMinutes(), 20, 'leaves minutes untouched');
});

test('seconds toString', (t) => {
  t.plan(6);
  t.equal(new Seconds({ token: 's', date: at(10, 7) }).toString(), 7, 's returns unpadded number');
  t.equal(new Seconds({ token: 's', date: at(10, 0) }).toString(), 0, 's shows zero as 0');
  t.equal(new Seconds({ token: 's', date: at(10, 42) }).toString(), 42, 's keeps two-digit second');
  t.equal(new Seconds({ token: 'ss', date: at(10, 7) }).toString(), '07', 'ss pads to two digits');
  t.equal(new Seconds({ token: 'ss', date: at(10, 0) }).toString(), '00', 'ss shows zero as 00');
  t.equal(new Seconds({ token: 'ss', date: at(10, 42) }).toString(), '42', 'ss keeps two-digit second');
});
