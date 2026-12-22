// The previous / next buttons of a carousel that does not go round: dimmed and inert at either end (the same state as the product carousel's buttons).

/** True while a button is at its end of the row. */
export const isDisabled = (button) => button.getAttribute('aria-disabled') === 'true';

/** Puts both buttons in the state the carousel is in: Embla says whether there is anything to scroll to; a carousel that goes round always has. */
export function syncNav(prev, next, api) {
  [[prev, !api.canScrollPrev()], [next, !api.canScrollNext()]].forEach(([button, off]) => {
    if (!button) return;

    button.setAttribute('aria-disabled', String(off));
    button.toggleAttribute('data-disabled', off);
  });
}

/** A click handler that does nothing while the button is disabled. */
export const unlessDisabled = (button, action) => () => {
  if (!isDisabled(button)) action();
};
