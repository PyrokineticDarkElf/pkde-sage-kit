// resources/js/quote-scroll.js: the state of a review's text box, which the scroll cue, the fade and the keyboard access follow.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sync } from '../../resources/js/quote-scroll.js';

const box = (scrollHeight, clientHeight = 180) => {
  const attrs = new Map();

  return {
    scrollHeight,
    clientHeight,
    scrollTop: 0,
    dataset: { pkdeLabel: 'Review by Ann' },
    attrs,
    set tabIndex(value) { attrs.set('tabindex', String(value)); },
    setAttribute: (name, value) => attrs.set(name, value),
    removeAttribute: (name) => attrs.delete(name),
    toggleAttribute: (name, on) => (on ? attrs.set(name, '') : attrs.delete(name)),
  };
};

test('a long review says there is more until its end, and again when scrolled back', () => {
  const long = box(400);

  sync(long);
  assert.equal(long.attrs.has('data-pkde-more'), true);
  assert.equal(long.attrs.get('tabindex'), '0');
  assert.equal(long.attrs.get('aria-label'), 'Review by Ann');

  long.scrollTop = 220;
  sync(long);
  assert.equal(long.attrs.has('data-pkde-more'), false);
  assert.equal(long.attrs.has('data-pkde-scrolls'), true, 'the cue keeps its place, so the card does not jump');

  long.scrollTop = 100;
  sync(long);
  assert.equal(long.attrs.has('data-pkde-more'), true);
});

test('a review that fits is left alone, also after a resize made it fit', () => {
  const short = box(180);

  sync(short);
  assert.equal(short.attrs.size, 0);

  const resized = box(400);
  sync(resized);
  resized.clientHeight = 400;
  sync(resized);
  assert.equal(resized.attrs.size, 0);
});
