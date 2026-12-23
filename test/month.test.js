'use strict';

const test = require('tape');
const Month = require('../lib/dateparts/month');
const DatePart = require('../lib/dateparts/datepart');

const on = (m, y = 2020) => new Date(y, m, 15, 12, 0, 0);

const locales = {
  months: ['January', 'February', 'March', 'April', 'May', 'June', 'July',
    'August', 'September', 'October', 'November', 'December'],
  monthsShort: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
};

test('month constructor', (t) => {
  t.plan(5);
  const date = on(4);
  const part = new Month({ token: 'MM', date, locales });
  t.ok(part instanceof DatePart, 'extends DatePart');
  t.equal(part.date, date, 'keeps given date');
  t.equal(part.token, 'MM', 'keeps token');
  t.equal(part.locales, locales, 'keeps locales');
  const bare = new Month();
  t.ok(bare.date instanceof Date, 'defaults to a new date without options');
});

test('month up and down', (t) => {
  t.plan(6);
  const part = new Month({ token: 'M', date: on(4) });
  part.up();
  t.equal(part.date.getMonth(), 5, 'up adds one month');
  part.down();
  part.down();
  t.equal(part.date.getMonth(), 3, 'down subtracts one month');

  const dec = new Month({ token: 'M', date: on(11) });
  dec.up();
  t.equal(dec.date.getMonth(), 0, 'up wraps from December to January');
  t.equal(dec.date.getFullYear(), 2021, 'up rolls over to next year');

  const jan = new Month({ token: 'M', date: on(0) });
  jan.down();
  t.equal(jan.date.getMonth(), 11, 'down wraps from January to December');
  t.equal(jan.date.getFullYear(), 2019, 'down rolls back to previous year');
});

test('month setTo', (t) => {
  t.plan(7);
  const part = new Month({ token: 'MM', date: on(0) });
  part.setTo('7');
  t.equal(part.date.getMonth(), 6, 'sets single digit (1-based)');
  part.setTo('12');
  t.equal(part.date.getMonth(), 11, 'sets two digits');
  part.setTo('103');
  t.equal(part.date.getMonth(), 2, 'uses only the last two characters');
  part.setTo('05');
  t.equal(part.date.getMonth(), 4, 'parses leading zero');
  part.setTo('1');
  t.equal(part.date.getMonth(), 0, 'sets January');

  const zero = new Month({ token: 'MM', date: on(6) });
  zero.setTo('0');
  t.equal(zero.date.getMonth(), 0, 'clamps month 0 to January');
  zero.setTo('00');
  t.equal(zero.date.getMonth(), 0, 'clamps month 00 to January');
});

test('month toString numeric tokens', (t) => {
  t.plan(5);
  t.equal(new Month({ token: 'MM', date: on(2) }).toString(), '03', 'MM pads to two digits');
  t.equal(new Month({ token: 'MM', date: on(10) }).toString(), '11', 'MM keeps two-digit month');
  t.equal(new Month({ token: 'M', date: on(2) }).toString(), '3', 'M returns unpadded month');
  t.equal(new Month({ token: 'M', date: on(11) }).toString(), '12', 'M returns two-digit month');
  t.equal(new Month({ token: 'MMMMM', date: on(0) }).toString(), '1', 'unknown token length falls back to number');
});

test('month toString name tokens', (t) => {
  t.plan(4);
  t.equal(new Month({ token: 'MMM', date: on(0), locales }).toString(), 'Jan', 'MMM returns short name');
  t.equal(new Month({ token: 'MMM', date: on(11), locales }).toString(), 'Dec', 'MMM returns short December');
  t.equal(new Month({ token: 'MMMM', date: on(0), locales }).toString(), 'January', 'MMMM returns full name');
  t.equal(new Month({ token: 'MMMM', date: on(8), locales }).toString(), 'September', 'MMMM returns full September');
});
