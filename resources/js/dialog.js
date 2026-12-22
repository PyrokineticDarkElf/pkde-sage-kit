/**
 * The one dialog behind the image lightbox (lightbox.js) and the generic pop-up (`data-modal-*`).
 *
 * A `<dialog>` element is opened with showModal(), so the browser makes the page behind inert, keeps focus inside and closes on Escape.
 * Anything else (the `<div id="..." class="hidden ...">` pop-ups sites already have, or a browser without showModal) is shown by swapping
 * `hidden` for `flex`, with the focus trap and Escape done here: moving a site's own markup into a new element would break its scripts and styles.
 */
const FOCUSABLE = 'a[href], button:not(:disabled), input:not([type="hidden"]):not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])';
const FIRST_FIELD = '[autofocus], input:not([type="hidden"]):not(:disabled), select:not(:disabled), textarea:not(:disabled), a[href], button:not([data-modal-close]):not(:disabled)';

// Every dialog on the page, the most recently opened last: only the top one answers the keyboard.
const dialogs = [];
const topDialog = () => dialogs.filter((dialog) => dialog.isOpen()).at(-1);

function onKeydown(event) {
  const top = topDialog();

  if (!top || top.native) return;
  if (event.key === 'Escape') top.close();
  if (event.key === 'Tab') top.trapTab(event);
}

export function createDialog(element, { label, initialFocus = () => element.querySelector(FIRST_FIELD) ?? element.querySelector('[data-modal-close]') } = {}) {
  const native = element.tagName === 'DIALOG' && typeof element.showModal === 'function';

  // A browser that does not know <dialog> would show its content in the page.
  if (!native && element.tagName === 'DIALOG') element.classList.add('hidden');
  const swapsClasses = !native || element.classList.contains('hidden');
  let opener = null;

  // Set on opening, not on load: a target that shows in the page some other way must not be announced as a modal before it is one.
  const describe = () => {
    if (!native) {
      if (!element.hasAttribute('role')) element.setAttribute('role', 'dialog');
      element.setAttribute('aria-modal', 'true');
    }
    if (label && !element.hasAttribute('aria-label') && !element.hasAttribute('aria-labelledby')) element.setAttribute('aria-label', label);
  };

  const settle = () => {
    const returnTo = opener;

    opener = null;
    if (swapsClasses) {
      element.classList.add('hidden');
      element.classList.remove('flex');
    }
    if (!dialogs.some((other) => other.locksPage())) document.body.classList.remove('overflow-hidden');
    returnTo?.focus();
  };

  const dialog = {
    native,
    // Read from the page, not remembered: a site's script may show or hide its own pop-up by changing the class.
    isOpen: () => (native ? element.open : !element.classList.contains('hidden')),
    locksPage: () => opener !== null && dialog.isOpen(),
    open(from) {
      if (native && element.open) return;
      opener = from;
      describe();
      dialogs.push(...dialogs.splice(dialogs.indexOf(dialog), 1));
      if (swapsClasses) {
        element.classList.remove('hidden');
        element.classList.add('flex');
      }
      if (native) element.showModal();
      document.body.classList.add('overflow-hidden');

      const target = initialFocus() ?? element;

      if (target === element) element.setAttribute('tabindex', '-1');
      target.focus();
    },
    close() {
      if (!dialog.isOpen()) return;
      if (native) element.close();
      settle();
    },
    trapTab(event) {
      if (!dialog.locksPage()) return;
      const items = [...element.querySelectorAll(FOCUSABLE)].filter((item) => item.getClientRects().length);
      const edge = event.shiftKey ? items[0] : items.at(-1);
      const active = document.activeElement;

      if (items.length && element.contains(active) && active !== edge && active !== element) return;
      event.preventDefault();
      (event.shiftKey ? items.at(-1) : items[0])?.focus();
    },
  };

  dialogs.push(dialog);
  element.querySelectorAll('[data-modal-close], [data-lightbox-close]').forEach((button) => button.addEventListener('click', dialog.close));
  // A click on a <dialog>'s ::backdrop is reported on the dialog element itself.
  element.addEventListener('click', (event) => {
    if (event.target === element) dialog.close();
  });
  // Escape, <form method="dialog"> and a site's own close() call end here. The event comes late, so the dialog may be open again by then.
  element.addEventListener('close', (event) => {
    if (native && event.target === element && !element.open) settle();
  });
  document.addEventListener('keydown', onKeydown);

  return dialog;
}

export function wireModals() {
  const byElement = new Map();

  document.querySelectorAll('[data-modal-trigger]').forEach((trigger) => {
    const element = document.getElementById(trigger.getAttribute('data-modal-trigger'));

    if (!element) return;
    if (!byElement.has(element)) {
      byElement.set(element, createDialog(element, { label: trigger.getAttribute('aria-label') || trigger.textContent.trim() }));
    }
    trigger.addEventListener('click', () => byElement.get(element).open(trigger));
  });
}

if (typeof document !== 'undefined') wireModals();
