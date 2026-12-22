// resources/js/carousel-nav.js: the arrows of a carousel that does not go round, at either end.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { syncNav, unlessDisabled } from '../../resources/js/carousel-nav.js';

const arrow = () => {
  const attrs = new Map();

  return {
    attrs,
    getAttribute: (name) => attrs.get(name) ?? null,
    setAttribute: (name, value) => attrs.set(name, value),
    toggleAttribute: (name, force) => (force ? attrs.set(name, '') : attrs.delete(name)),
  };
};
const api = (prev, next) => ({ canScrollPrev: () => prev, canScrollNext: () => next });

test('the first slide of a row that does not go round has a disabled previous arrow only', () => {
  const [prev, next] = [arrow(), arrow()];

  syncNav(prev, next, api(false, true));
  assert.equal(prev.getAttribute('aria-disabled'), 'true');
  assert.equal(prev.attrs.has('data-disabled'), true);
  assert.equal(next.getAttribute('aria-disabled'), 'false');
  assert.equal(next.attrs.has('data-disabled'), false);
});

test('the arrows come back to life when the row moves away from the end', () => {
  const [prev, next] = [arrow(), arrow()];

  syncNav(prev, next, api(false, false));
  assert.equal(next.attrs.has('data-disabled'), true);

  syncNav(prev, next, api(true, true));
  assert.equal(prev.attrs.has('data-disabled'), false);
  assert.equal(next.attrs.has('data-disabled'), false);
});

test('a block with one arrow or none does not break', () => {
  assert.doesNotThrow(() => syncNav(undefined, arrow(), api(false, false)));
});

test('a click on a disabled arrow does nothing', () => {
  const button = arrow();
  let moves = 0;
  const click = unlessDisabled(button, () => { moves += 1; });

  syncNav(button, undefined, api(false, true));
  click();
  assert.equal(moves, 0);

  syncNav(button, undefined, api(true, true));
  click();
  assert.equal(moves, 1);
});
