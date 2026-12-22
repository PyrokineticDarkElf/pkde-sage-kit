// resources/js/copy-text.js: the Clipboard API first, a hidden textarea when that is missing or refuses, a rejection when nothing works.
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { copyText } from '../../resources/js/copy-text.js';

let written;
let fields;

const setup = ({ clipboard, execCommand }) => {
  written = [];
  fields = [];
  Object.defineProperty(globalThis, 'navigator', { value: { clipboard }, configurable: true });
  globalThis.document = {
    body: { append: (field) => fields.push(field) },
    createElement: () => ({ style: {}, select() {}, remove() { this.removed = true; } }),
    execCommand,
  };
};

beforeEach(() => setup({ clipboard: undefined, execCommand: () => true }));

test('the Clipboard API gets the text when the browser has one', async () => {
  setup({ clipboard: { writeText: async (text) => { written.push(text); } }, execCommand: () => assert.fail('no textarea needed') });

  await copyText('https://site.test/#top');
  assert.deepEqual(written, ['https://site.test/#top']);
  assert.equal(fields.length, 0);
});

test('without a Clipboard API a hidden textarea copies, and is removed again', async () => {
  let copied = '';

  setup({ clipboard: undefined, execCommand: () => { copied = fields[0].value; return true; } });

  await copyText('https://site.test/#top');
  assert.equal(copied, 'https://site.test/#top');
  assert.equal(fields[0].removed, true);
});

test('a refused Clipboard API falls back to the textarea', async () => {
  setup({ clipboard: { writeText: async () => { throw new Error('denied'); } }, execCommand: () => true });

  await copyText('x');
  assert.equal(fields.length, 1);
});

test('it rejects when nothing could copy, and still removes the textarea', async () => {
  setup({ clipboard: undefined, execCommand: () => false });

  await assert.rejects(copyText('x'));
  assert.equal(fields[0].removed, true);
});
