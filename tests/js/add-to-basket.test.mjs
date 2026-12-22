// The pure parts of resources/js/add-to-basket.js and resources/js/product-carousel.js: the module exports them and wires the page only when
// a document exists, so Node can import it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addedMessage, isBusy, productName, showAdded, simpleProductPayload } from '../../resources/js/add-to-basket.js';
import { navState, stepFor } from '../../resources/js/product-carousel.js';

const button = (attributes = {}, classes = []) => ({
  getAttribute: (name) => attributes[name] ?? null,
  classList: { contains: (name) => classes.includes(name) },
  closest: () => null,
});
const field = (name, value = '', type = 'text') => ({ name, value, type, disabled: false });
const form = ({ elements, classes = [], file = false, addButton = { value: '42' } }) => ({
  matches: (selector) => classes.some((name) => selector.includes(`.${name}`)),
  querySelector: (selector) => {
    if (selector.includes('type="file"')) return file ? {} : null;
    if (selector.includes('button[name="add-to-cart"]')) return addButton;
    if (selector.includes('input[name="add-to-cart"]')) return null;
    if (selector.includes('input[name="quantity"]')) return elements.find((el) => el.name === 'quantity') || null;
    return null;
  },
  elements,
});

test('a button is busy while aria-busy is set or WooCommerce has marked it loading', () => {
  assert.equal(isBusy(button({ 'aria-busy': 'true' })), true);
  assert.equal(isBusy(button({}, ['loading'])), true);
  assert.equal(isBusy(button()), false);
  assert.equal(isBusy(null), false);
});

test('the product name comes out of WooCommerce\'s label, and the message puts it in', () => {
  assert.equal(productName(button({ 'aria-label': 'Add “Large Grey Wall Clock” to your basket' })), 'Large Grey Wall Clock');
  assert.equal(addedMessage('%s added to basket.', 'Wall Clock'), 'Wall Clock added to basket.');
  assert.equal(addedMessage('', 'Clock'), 'Clock added to basket.');
  assert.equal(addedMessage('%s added.', "Clock $& $' $$"), "Clock $& $' $$ added.", 'a name is printed as it is, not as a replacement pattern');
});

test('only a plain quantity + button form is added without a reload', () => {
  const plain = form({ elements: [field('quantity', '2', 'number'), field('add-to-cart', '42', 'submit')] });

  assert.deepEqual(simpleProductPayload(plain), { id: '42', quantity: 2 });
  assert.equal(simpleProductPayload(form({ elements: [field('quantity', '1', 'number')], classes: ['variations_form'] })), null);
  assert.equal(simpleProductPayload(form({ elements: [field('quantity', '1', 'number'), field('engraving', 'x')] })), null, 'an add-on field means a normal submit');
  assert.equal(simpleProductPayload(form({ elements: [field('quantity', '1', 'number')], file: true })), null);
  assert.deepEqual(simpleProductPayload(form({ elements: [field('quantity', '-3', 'number')] })), { id: '42', quantity: 1 });
});

test('the carousel buttons know when everything fits and when a list is at either end', () => {
  assert.deepEqual(navState({ scrollLeft: 0, clientWidth: 1000, scrollWidth: 1000 }), { overflow: false, atStart: true, atEnd: true });
  assert.deepEqual(navState({ scrollLeft: 0, clientWidth: 1000, scrollWidth: 2400 }), { overflow: true, atStart: true, atEnd: false });
  assert.deepEqual(navState({ scrollLeft: 1400, clientWidth: 1000, scrollWidth: 2400 }), { overflow: true, atStart: false, atEnd: true });
  assert.equal(stepFor(1000), 900);
  assert.equal(stepFor(0), 1);
});

// A button and a clock that runs its timers by hand.
const addButton = ({ children = 0, text = 'Add to basket' } = {}) => {
  const attrs = new Set();

  return {
    attrs,
    children: { length: children },
    textContent: text,
    setAttribute: (name) => attrs.add(name),
    removeAttribute: (name) => attrs.delete(name),
  };
};
const clock = () => {
  const pending = new Map();
  let id = 0;

  return {
    setTimeout: (fn) => { pending.set(++id, fn); return id; },
    clearTimeout: (key) => pending.delete(key),
    run: () => { [...pending.values()].forEach((fn) => fn()); pending.clear(); },
    count: () => pending.size,
  };
};

test('a plain-text button says Added for a while and then has its words and its added mark back to normal', () => {
  const timers = clock();
  const plain = addButton();

  showAdded(plain, 'Added', timers);
  assert.equal(plain.textContent, 'Added');
  assert.equal(plain.attrs.has('data-pkde-added'), true);

  timers.run();
  assert.equal(plain.textContent, 'Add to basket');
  assert.equal(plain.attrs.has('data-pkde-added'), false);
});

test('an icon button keeps its icon, and its added mark still ends', () => {
  const timers = clock();
  const icon = addButton({ children: 1, text: '' });

  showAdded(icon, 'Added', timers);
  assert.equal(icon.textContent, '');
  assert.equal(icon.attrs.has('data-pkde-added'), true);

  timers.run();
  assert.equal(icon.attrs.has('data-pkde-added'), false, 'the check mark does not stay for ever');
});

test('adding again restarts the timer and the words still come back as the button first had them', () => {
  const timers = clock();
  const plain = addButton();

  showAdded(plain, 'Added', timers);
  showAdded(plain, 'Added', timers);
  assert.equal(timers.count(), 1, 'the first timer is cleared');

  timers.run();
  assert.equal(plain.textContent, 'Add to basket');
  assert.equal(plain.attrs.has('data-pkde-added'), false);
});
