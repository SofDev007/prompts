'use strict';

const test = require('tape');
const Hours = require('../lib/dateparts/hours');
const DatePart = require('../lib/dateparts/datepart');

const at = (h) => new Date(2020, 0, 15, h, 30, 0);

test('hours constructor', (t) => {
  t.plan(4);
  const date = at(5);
  const part = new Hours({ token: 'HH', date });
  t.ok(part instanceof DatePart, 'extends DatePart');
  t.equal(part.date, date, 'keeps given date');
  t.equal(part.token, 'HH', 'keeps token');
  const bare = new Hours();
  t.ok(bare.date instanceof Date, 'defaults to a new date without options');
});

test('hours up and down', (t) => {
  t.plan(6);
  const part = new Hours({ token: 'H', date: at(10) });
  part.up();
  t.equal(part.date.getHours(), 11, 'up adds one hour');
  part.down();
  part.down();
  t.equal(part.date.getHours(), 9, 'down subtracts one hour');

  const late = new Hours({ token: 'H', date: at(23) });
  late.up();
  t.equal(late.date.getHours(), 0, 'up wraps past midnight');
  t.equal(late.date.getDate(), 16, 'up rolls over to next day');

  const early = new Hours({ token: 'H', date: at(0) });
  early.down();
  t.equal(early.date.getHours(), 23, 'down wraps before midnight');
  t.equal(early.date.getDate(), 14, 'down rolls back to previous day');
});

test('hours setTo', (t) => {
  t.plan(4);
  const part = new Hours({ token: 'HH', date: at(1) });
  part.setTo('7');
  t.equal(part.date.getHours(), 7, 'sets single digit');
  part.setTo('18');
  t.equal(part.date.getHours(), 18, 'sets two digits');
  part.setTo('123');
  t.equal(part.date.getHours(), 23, 'uses only the last two characters');
  part.setTo('05');
  t.equal(part.date.getHours(), 5, 'parses leading zero');
});

test('hours toString 24-hour tokens', (t) => {
  t.plan(5);
  t.equal(new Hours({ token: 'H', date: at(7) }).toString(), 7, 'H returns unpadded number');
  t.equal(new Hours({ token: 'H', date: at(0) }).toString(), 0, 'H shows midnight as 0');
  t.equal(new Hours({ token: 'HH', date: at(7) }).toString(), '07', 'HH pads to two digits');
  t.equal(new Hours({ token: 'HH', date: at(0) }).toString(), '00', 'HH shows midnight as 00');
  t.equal(new Hours({ token: 'HH', date: at(19) }).toString(), '19', 'HH keeps two-digit hour');
});

test('hours toString 12-hour tokens', (t) => {
  t.plan(6);
  t.equal(new Hours({ token: 'h', date: at(0) }).toString(), 12, 'h shows midnight as 12');
  t.equal(new Hours({ token: 'h', date: at(12) }).toString(), 12, 'h shows noon as 12');
  t.equal(new Hours({ token: 'h', date: at(15) }).toString(), 3, 'h converts afternoon hours');
  t.equal(new Hours({ token: 'h', date: at(9) }).toString(), 9, 'h keeps morning hours');
  t.equal(new Hours({ token: 'hh', date: at(15) }).toString(), '03', 'hh pads converted hour');
  t.equal(new Hours({ token: 'hh', date: at(23) }).toString(), '11', 'hh keeps two-digit converted hour');
});
