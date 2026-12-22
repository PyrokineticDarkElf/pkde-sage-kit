// resources/js/theme-color.js against a stub document: a <head> that is a list of meta tags, and a MutationObserver the test fires by changing a class.
import { test } from 'node:test';
import assert from 'node:assert/strict';

let copy = 0;

async function page({ classes = [], tags = [['light', '#ffffff'], ['dark', '#111827']] } = {}) {
  const head = [];
  const names = new Set(classes);
  const listeners = {};
  let changed = () => {};
  const meta = (attrs = {}) => ({
    attrs,
    getAttribute: (name) => attrs[name] ?? null,
    setAttribute: (name, value) => { attrs[name] = value; },
    before(other) { head.splice(head.indexOf(this), 0, other); },
  });

  head.push(...tags.map(([scheme, content]) => meta({ name: 'theme-color', content, ...(scheme && { 'data-pkde-scheme': scheme }) })));
  globalThis.document = {
    documentElement: { classList: { contains: (name) => names.has(name) } },
    createElement: () => meta(),
    addEventListener: (type, fn) => { listeners[type] = fn; },
    querySelector: (selector) => {
      const wanted = [...selector.matchAll(/\[([\w-]+)(?:="([^"]*)")?\]/g)];

      return head.find(({ attrs }) => wanted.every(([, name, value]) => name in attrs && (value === undefined || attrs[name] === value))) ?? null;
    },
  };
  globalThis.MutationObserver = class {
    constructor(fn) { this.fn = fn; }
    observe() { changed = this.fn; }
  };

  const module = await import(`../../resources/js/theme-color.js?copy=${++copy}`);

  return {
    ...module,
    head,
    toggle: (name, on) => { names[on ? 'add' : 'delete'](name); changed(); },
    dispatch: (type) => listeners[type]?.(),
    live: () => head.filter(({ attrs }) => 'data-pkde-live' in attrs),
  };
}

test('a page that follows the system keeps only the printed tags, whatever else changes on <html>', async () => {
  const { head, live, toggle } = await page();

  toggle('menu-open', true);
  assert.equal(live().length, 0);
  assert.equal(head.length, 2);
});

test('switching the mode puts one live tag first and keeps it on the mode shown', async () => {
  const { head, live, toggle } = await page();

  toggle('dark', true);
  assert.deepEqual(head[0].attrs, { name: 'theme-color', 'data-pkde-live': '', content: '#111827' });
  toggle('dark', false);
  assert.equal(head[0].attrs.content, '#ffffff');
  assert.equal(live().length, 1);
});

test('a page that loads dark shows the dark colour at once', async () => {
  const { head } = await page({ classes: ['dark'] });

  assert.equal(head[0].attrs.content, '#111827');
});

test('the pkde:themechange event and updateThemeColor() set the colour without a class change', async () => {
  const byEvent = await page();
  byEvent.dispatch('pkde:themechange');
  assert.equal(byEvent.live()[0].attrs.content, '#ffffff');

  const byCall = await page();
  byCall.updateThemeColor();
  assert.equal(byCall.live()[0].attrs.content, '#ffffff');
});

test('a single colour, or tags the site prints itself, are left alone', async () => {
  for (const tags of [[], [[null, '#ffffff']], [[null, '#ffffff'], [null, '#111827']]]) {
    const { head, toggle, updateThemeColor } = await page({ tags });

    toggle('dark', true);
    updateThemeColor();
    assert.equal(head.length, tags.length);
  }
});
