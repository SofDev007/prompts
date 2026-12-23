'use strict';

const test = require('tape');
const Year = require('../lib/dateparts/year');
const DatePart = require('../lib/dateparts/datepart');

const at = (y, m = 5, d = 15) => {
  const date = new Date(2000, m, d, 12, 0, 0);
  date.setFullYear(y);
  return date;
};

test('year constructor', (t) => {
  t.plan(4);
  const date = at(2020);
  const part = new Year({ token: 'YYYY', date });
  t.ok(part instanceof DatePart, 'extends DatePart');
  t.equal(part.date, date, 'keeps given date');
  t.equal(part.token, 'YYYY', 'keeps token');
  const bare = new Year();
  t.ok(bare.date instanceof Date, 'defaults to a new date without options');
});

test('year up and down', (t) => {
  t.plan(7);
  const part = new Year({ token: 'YYYY', date: at(2020) });
  part.up();
  t.equal(part.date.getFullYear(), 2021, 'up adds one year');
  part.down();
  part.down();
  t.equal(part.date.getFullYear(), 2019, 'down subtracts one year');
  t.equal(part.date.getMonth(), 5, 'month is unchanged');
  t.equal(part.date.getDate(), 15, 'day is unchanged');

  const leap = new Year({ token: 'YYYY', date: new Date(2020, 1, 29, 12) });
  leap.up();
  t.equal(leap.date.getFullYear(), 2021, 'up from leap day moves to next year');
  t.equal(leap.date.getMonth(), 2, 'leap day rolls over to March');
  t.equal(leap.date.getDate(), 1, 'leap day rolls over to the first');
});

test('year setTo', (t) => {
  t.plan(4);
  const part = new Year({ token: 'YYYY', date: at(2020) });
  part.setTo('1999');
  t.equal(part.date.getFullYear(), 1999, 'sets four digits');
  part.setTo('12345');
  t.equal(part.date.getFullYear(), 2345, 'uses only the last four characters');
  part.setTo('0042');
  t.equal(part.date.getFullYear(), 42, 'parses leading zeros without two-digit year mapping');
  part.setTo('7');
  t.equal(part.date.getFullYear(), 7, 'sets short value');
});

test('year toString', (t) => {
  t.plan(6);
  t.equal(new Year({ token: 'YYYY', date: at(2020) }).toString(), '2020', 'YYYY returns full year');
  t.equal(new Year({ token: 'YYYY', date: at(42) }).toString(), '0042', 'YYYY pads to four digits');
  t.equal(new Year({ token: 'YYYY', date: at(5) }).toString(), '0005', 'YYYY pads single digit year');
  t.equal(new Year({ token: 'YY', date: at(2020) }).toString(), '20', 'YY returns last two digits');
  t.equal(new Year({ token: 'YY', date: at(2005) }).toString(), '05', 'YY keeps leading zero');
  t.equal(new Year({ token: 'YY', date: at(7) }).toString(), '07', 'YY pads small year');
});
