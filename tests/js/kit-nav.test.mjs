// The mobile menu toggle in resources/js/kit.js shows and hides its own panel only. kit.js wires the page as soon as it runs and imports
// browser libraries the kit does not install, so the test runs its own code (the imports cut off) against a stub document.
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';

const element = (attrs = {}) => {
  const classes = new Set(['hidden']);
  const listeners = {};
  return {
    attrs,
    listeners,
    getAttribute: (name) => attrs[name] ?? null,
    setAttribute: (name, value) => { attrs[name] = value; },
    addEventListener: (type, fn) => { listeners[type] = fn; },
    classList: {
      toggle: (name, force) => { (force ?? !classes.has(name)) ? classes.add(name) : classes.delete(name); },
      add: (name) => classes.add(name),
      remove: (name) => classes.delete(name),
      contains: (name) => classes.has(name),
    },
  };
};

test('opening the mobile menu moves the menu panel and nothing else', async () => {
  const toggle = element({ 'aria-controls': 'menu', 'aria-expanded': 'false' });
  const panel = element();
  const recent = element();
  const queried = [];

  globalThis.window = { location: { href: 'https://shop.test/shop/' }, matchMedia: () => ({ matches: false, addEventListener() {} }), addEventListener() {}, setTimeout };
  globalThis.document = {
    readyState: 'complete',
    body: element(),
    documentElement: element(),
    addEventListener() {},
    querySelector: (selector) => (selector === '[data-nav-toggle]' ? toggle : null),
    getElementById: (id) => (id === 'menu' ? panel : null),
    querySelectorAll: (selector) => { queried.push(selector); return selector === '[data-filter-follow]' ? [recent] : []; },
  };
  globalThis.IntersectionObserver = class { observe() {} disconnect() {} };

  const source = readFileSync(new URL('../../resources/js/kit.js', import.meta.url), 'utf8').replace(/^import .*$/gm, '');
  await import(`data:text/javascript;base64,${Buffer.from(source).toString('base64')}`);
  assert.equal(typeof toggle.listeners.click, 'function', 'the nav toggle is wired');

  toggle.listeners.click();
  assert.equal(toggle.attrs['aria-expanded'], 'true');
  assert.equal(panel.classList.contains('hidden'), false, 'the menu panel opens');
  assert.equal(recent.classList.contains('hidden'), true, 'the recently viewed box is untouched');
  assert.equal(queried.includes('[data-filter-follow]'), false, 'the menu handler never looks the box up');
});
