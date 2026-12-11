import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';

// Under node the picker's dynamic import cannot load (no bundler, a CSS import), the same as a failed download in a browser.
test('a picker that fails to load warns once and does not raise an unhandled rejection', async () => {
  const warnings = [];
  const rejections = [];
  const originalWarn = console.warn;
  const onRejection = (reason) => rejections.push(reason);

  console.warn = (...args) => warnings.push(args);
  process.on('unhandledRejection', onRejection);
  globalThis.window = { pkdePhone: { region: 'gb', preferred: ['gb'], lead: true } };
  globalThis.document = { querySelectorAll: () => [{ dataset: {}, name: 'tel', form: {} }], addEventListener() {} };

  try {
    await import(pathToFileURL(new URL('../../resources/js/phone.js', import.meta.url).pathname).href);
    await new Promise((resolve) => setTimeout(resolve, 200));
  } finally {
    console.warn = originalWarn;
    process.off('unhandledRejection', onRejection);
    delete globalThis.window;
    delete globalThis.document;
  }

  assert.equal(rejections.length, 0);
  assert.equal(warnings.length, 1);
});
