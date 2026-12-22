// resources/js/dialog.js and lightbox.js against a stub DOM with just the parts they use. A native dialog's Escape is the browser's: the stub's
// pressEscape() does what a browser does, closes the dialog and fires `close`.
import { beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';

let page;

const element = (tagName, { attrs = {}, classes = [], found = {}, showModal = false } = {}) => {
  const names = new Set(classes);
  const listeners = {};
  const el = {
    tagName,
    dataset: {},
    textContent: '',
    listeners,
    getAttribute: (name) => attrs[name] ?? null,
    hasAttribute: (name) => name in attrs,
    setAttribute: (name, value) => { attrs[name] = value; },
    addEventListener: (type, fn) => { (listeners[type] ??= new Set()).add(fn); },
    fire: (type, event = {}) => [...(listeners[type] ?? [])].forEach((fn) => fn({ target: el, preventDefault() {}, ...event })),
    querySelector: (selector) => el.querySelectorAll(selector)[0] ?? null,
    querySelectorAll: (selector) => Object.entries(found).filter(([key]) => selector.includes(key)).map(([, child]) => child),
    contains: (other) => other === el || Object.values(found).includes(other),
    getClientRects: () => [{}],
    focus: () => { page.activeElement = el; },
    append() {},
    classList: { add: (name) => names.add(name), remove: (name) => names.delete(name), contains: (name) => names.has(name) },
    set className(value) { value.split(' ').forEach((name) => names.add(name)); },
  };

  if (showModal) {
    el.open = false;
    el.showModal = () => { el.open = true; };
    el.close = () => { el.open = false; };
    el.pressEscape = () => { el.close(); el.fire('close'); };
  }

  return el;
};

const press = (key, more = {}) => page.fire('keydown', { key, ...more });
const locked = () => page.body.classList.contains('overflow-hidden');

beforeEach(() => {
  page = element('#document');
  page.body = element('BODY');
  page.activeElement = page.body;
  page.getElementById = () => null;
  page.querySelectorAll = () => [];
  globalThis.document = page;
});

// A fresh copy of the module each time, so one test's dialogs are not on the next one's page.
let copy = 0;
const load = (file) => import(`../../resources/js/${file}?copy=${++copy}`);

const popup = async (tagName, options = {}, triggerCount = 1) => {
  const field = element('INPUT');
  const closeButton = element('BUTTON');
  const box = element(tagName, { ...options, found: { 'input:not': field, '[data-modal-close], ': closeButton, 'button:not(:disabled), input': closeButton } });
  const triggers = Array.from({ length: triggerCount }, () => Object.assign(element('BUTTON', { attrs: { 'data-modal-trigger': 'notify' } }), { textContent: ' Notify me ' }));

  page.getElementById = (id) => (id === 'notify' ? box : null);
  page.querySelectorAll = (selector) => (selector === '[data-modal-trigger]' ? triggers : []);
  await load('dialog.js');

  return { box, field, closeButton, trigger: triggers[0], triggers };
};

const cases = {
  'a native dialog': ['DIALOG', { showModal: true }],
  'the older div markup': ['DIV', { classes: ['hidden'] }],
  'a dialog in a browser without showModal': ['DIALOG', {}],
};
const isShown = (box) => box.open ?? !box.classList.contains('hidden');

for (const [name, [tagName, options]] of Object.entries(cases)) {
  test(`${name}: data-modal-trigger opens it with focus inside, and every way of closing returns focus and scrolling`, async () => {
    const { box, field, closeButton, trigger } = await popup(tagName, options);
    const ways = {
      'the close button': () => closeButton.fire('click'),
      'the backdrop': () => box.fire('click'),
      Escape: () => (box.pressEscape ? box.pressEscape() : press('Escape')),
    };

    assert.equal(isShown(box), false, 'closed to begin with');
    for (const [way, close] of Object.entries(ways)) {
      trigger.fire('click');
      assert.equal(isShown(box), true, 'opens');
      assert.equal(page.activeElement, field, 'focus goes inside');
      assert.equal(locked(), true, 'the page behind does not scroll');

      box.fire('click', { target: field });
      assert.equal(isShown(box), true, 'a click on the content does not close it');

      close();
      assert.equal(isShown(box), false, `${way} closes it`);
      assert.equal(page.activeElement, trigger, `${way} returns focus`);
      assert.equal(locked(), false, `${way} lets the page scroll`);
    }
  });
}

test('focus returns to the trigger that was used when two open the same pop-up', async () => {
  const { closeButton, triggers } = await popup('DIALOG', { showModal: true }, 2);

  triggers[0].fire('click');
  closeButton.fire('click');
  assert.equal(page.activeElement, triggers[0]);
});

test('a pop-up without a name takes its trigger\'s text, and a name it has is kept', async () => {
  const opened = async (...args) => {
    const { box, trigger } = await popup(...args);

    trigger.fire('click');
    return box;
  };

  assert.equal((await opened('DIALOG', { showModal: true })).getAttribute('aria-label'), 'Notify me');
  assert.equal((await opened('DIALOG', { showModal: true, attrs: { 'aria-labelledby': 'title' } })).getAttribute('aria-label'), null);
  const box = await opened('DIV', { classes: ['hidden'], attrs: { 'aria-label': 'Stock alert' } });

  assert.equal(box.getAttribute('aria-label'), 'Stock alert');
  assert.equal(box.getAttribute('role'), 'dialog');
});

test('a target that is visible in the page from the start is not a modal yet and does not keep the page locked', async () => {
  const { createDialog } = await load('dialog.js');
  const visible = element('DIV');
  const popupBox = element('DIALOG', { showModal: true });

  createDialog(visible);
  const dialog = createDialog(popupBox);
  dialog.open(element('BUTTON'));
  assert.equal(locked(), true);
  dialog.close();
  assert.equal(locked(), false);
  assert.equal(visible.getAttribute('aria-modal'), null);
});

test('Tab goes round inside the older markup and is left alone once a site script hides it', async () => {
  const { box, field, closeButton, trigger } = await popup('DIV', { classes: ['hidden'] });

  trigger.fire('click');
  closeButton.focus();
  press('Tab');
  assert.equal(page.activeElement, field, 'from the last control to the first');
  press('Tab', { shiftKey: true });
  assert.equal(page.activeElement, closeButton, 'and back');

  box.classList.add('hidden');
  press('Tab');
  assert.equal(page.activeElement, closeButton);
});

test('closing a dialog opened from another leaves the first open and the page locked', async () => {
  const { createDialog } = await load('dialog.js');
  const [outer, inner] = [0, 1].map(() => element('DIV', { classes: ['hidden'] }));
  const opener = element('BUTTON');

  // Created in the opposite order to opening: the top one is the last opened.
  const second = createDialog(inner);
  const first = createDialog(outer);
  first.open(opener);
  second.open(opener);
  press('Escape');
  assert.deepEqual([first.isOpen(), second.isOpen(), locked()], [true, false, true]);
  press('Escape');
  assert.deepEqual([first.isOpen(), locked()], [false, false]);
});

test('the lightbox is a named dialog that steps through its own group with the buttons and arrow keys', async () => {
  const [image, close, prev, next] = ['IMG', 'BUTTON', 'BUTTON', 'BUTTON'].map((tag) => element(tag));
  const overlay = element('DIALOG', { showModal: true, found: { 'lightbox-image': image, 'lightbox-close': close, 'lightbox-prev': prev, 'lightbox-next': next } });
  const triggers = [['a', 'one'], ['a', 'two'], ['b', 'three']].map(([lightboxGroup, lightboxSrc]) => Object.assign(element('BUTTON'), { dataset: { lightboxGroup, lightboxSrc } }));

  page.createElement = (tag) => (tag === 'dialog' ? overlay : assert.fail(`built a ${tag}`));
  page.querySelectorAll = (selector) => (selector === '[data-lightbox-trigger]' ? triggers : []);
  await load('lightbox.js');

  assert.ok(overlay.getAttribute('aria-label'));
  press('ArrowRight');
  assert.equal(image.src, undefined, 'arrow keys do nothing while it is closed');

  triggers[1].fire('click');
  assert.equal(overlay.open, true);
  assert.equal(page.activeElement, close);
  assert.equal(image.src, 'two');
  assert.equal(next.hidden, false);
  press('ArrowRight');
  assert.equal(image.src, 'one', 'wraps inside the group');
  press('ArrowLeft');
  assert.equal(image.src, 'two');
  prev.fire('click');
  assert.equal(image.src, 'one');

  overlay.pressEscape();
  assert.equal(page.activeElement, triggers[1]);
  assert.equal(overlay.classList.contains('hidden'), true);
  assert.equal(locked(), false);

  triggers[2].fire('click');
  assert.equal(next.hidden, true, 'one image has no Previous and Next');
});
