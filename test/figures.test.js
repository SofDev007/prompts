'use strict';

const test = require('tape');

const modulePath = require.resolve('../lib/util/figures');
const keys = [
  'arrowUp', 'arrowDown', 'arrowLeft', 'arrowRight', 'radioOn', 'radioOff',
  'tick', 'cross', 'ellipsis', 'pointerSmall', 'line', 'pointer'
];

function loadWithPlatform(platform) {
  const original = Object.getOwnPropertyDescriptor(process, 'platform');
  Object.defineProperty(process, 'platform', { value: platform, configurable: true });
  delete require.cache[modulePath];
  try {
    return require(modulePath);
  } finally {
    Object.defineProperty(process, 'platform', original);
    delete require.cache[modulePath];
  }
}

test('figures on non-windows platforms', (t) => {
  const figures = loadWithPlatform('linux');
  t.deepEqual(Object.keys(figures), keys, 'exposes all figure keys');
  t.equal(figures.arrowUp, '↑', 'arrowUp');
  t.equal(figures.arrowDown, '↓', 'arrowDown');
  t.equal(figures.arrowLeft, '←', 'arrowLeft');
  t.equal(figures.arrowRight, '→', 'arrowRight');
  t.equal(figures.radioOn, '◉', 'radioOn');
  t.equal(figures.radioOff, '◯', 'radioOff');
  t.equal(figures.tick, '✔', 'tick');
  t.equal(figures.cross, '✖', 'cross');
  t.equal(figures.ellipsis, '…', 'ellipsis');
  t.equal(figures.pointerSmall, '›', 'pointerSmall');
  t.equal(figures.line, '─', 'line');
  t.equal(figures.pointer, '❯', 'pointer');
  t.deepEqual(loadWithPlatform('darwin'), figures, 'darwin uses the same figures');
  t.end();
});

test('figures on windows', (t) => {
  const figures = loadWithPlatform('win32');
  t.deepEqual(Object.keys(figures), keys, 'exposes all figure keys');
  t.equal(figures.arrowUp, '↑', 'arrowUp shared with main');
  t.equal(figures.arrowDown, '↓', 'arrowDown shared with main');
  t.equal(figures.arrowLeft, '←', 'arrowLeft shared with main');
  t.equal(figures.arrowRight, '→', 'arrowRight shared with main');
  t.equal(figures.radioOn, '(*)', 'radioOn');
  t.equal(figures.radioOff, '( )', 'radioOff');
  t.equal(figures.tick, '√', 'tick');
  t.equal(figures.cross, '×', 'cross');
  t.equal(figures.ellipsis, '...', 'ellipsis');
  t.equal(figures.pointerSmall, '»', 'pointerSmall');
  t.equal(figures.line, '─', 'line');
  t.equal(figures.pointer, '>', 'pointer');
  t.end();
});

test('figures restores process.platform', (t) => {
  const before = process.platform;
  loadWithPlatform(before === 'win32' ? 'linux' : 'win32');
  t.equal(process.platform, before, 'platform is restored after loading');
  const figures = require('../lib/util/figures');
  t.equal(figures.pointer, before === 'win32' ? '>' : '❯', 'default export matches current platform');
  t.end();
});
