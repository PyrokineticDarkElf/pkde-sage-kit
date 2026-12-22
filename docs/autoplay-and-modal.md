# Slider and carousel autoplay, and dialogs (pop-up and lightbox)

## Autoplay on the Hero Slider and Image Carousel blocks

Both blocks have an **Autoplay** panel: "Auto-advance slides" (off by default, so existing pages are unchanged) and a delay of 2-15 seconds (default 5). The behaviour lives in `resources/js/carousel.js` (Embla's `embla-carousel-autoplay`, pinned at 8.6.0) and follows WCAG 2.2.2 / 2.3.3:

* **Never moves for a visitor who prefers reduced motion** (`prefers-reduced-motion: reduce`): the autoplay plugin is not started and the Pause button is removed.
* **Pauses** while the pointer is over the slider or focus is inside it, and while the browser tab is hidden. Dragging or clicking a dot does not cancel it for good.
* **A Pause/Start button** (bottom left, `data-carousel-autoplay-toggle`, with `aria-pressed`) is rendered whenever autoplay is on, so a visitor can stop and restart the movement.
* Only sliders with at least two slides autoplay.

Markup contract (set by each block's `render.php`): `data-carousel-autoplay="true|false"` and `data-carousel-autoplay-delay="<ms>"` on the `[data-carousel]` root.

## Dialogs: the pop-up and the image lightbox

`resources/js/dialog.js` (imported by `kit.js`) opens and closes both. For a new pop-up, write a native `<dialog>`:

```html
<button type="button" data-modal-trigger="notify">Notify me</button>
<dialog id="notify" aria-labelledby="notify-title" class="m-auto w-full max-w-lg p-0 backdrop:bg-black/50">
  <div class="bg-white p-6">
    <h2 id="notify-title">Notify me</h2>
    <input type="email" aria-label="Email">
    <button type="button" data-modal-close>Close</button>
  </div>
</dialog>
```

* A `[data-modal-trigger="id"]` opens `#id`; several triggers may open the same one. A `[data-modal-close]` inside it, a click on the backdrop or **Escape** closes it.
* It opens with `showModal()`, so the browser makes the page behind inert and keeps focus inside. Opening moves focus to the first field, link or button and stops the page behind from scrolling; closing returns focus to the trigger that opened it.
* Give it a name (`aria-labelledby` or `aria-label`) and a visible `[data-modal-close]` button with a text or `aria-label`. Without a name it takes the first trigger's text.
* Put the padding on an inner element, not on the `<dialog>`: a click on the dialog's own padding counts as a click on the backdrop. Do not put `flex` or `grid` on the `<dialog>` either, or it shows while closed.
* There is no opening animation. One a site adds belongs inside `@media (prefers-reduced-motion: no-preference)`.
* Anything a script appends to `<body>` while a `<dialog>` is open is inert and behind it: the full-screen country list of the phone picker on a phone, a captcha challenge, a cookie banner. Test a pop-up with a form on a phone, and keep the older markup below if it needs one of these.

### Older pop-up markup still works

A `<div id="notify" role="dialog" aria-modal="true" aria-label="Notify me" class="hidden fixed inset-0 z-50 items-center justify-center bg-black/50">` with the same `data-modal-*` attributes needs no edit. The script still swaps `hidden` for `flex`, and now also keeps Tab inside it and adds `role="dialog"`, `aria-modal` and a name where they are missing. The page behind is not inert, only a `<dialog>` gives that. A `<dialog>` in a browser without `showModal()` is shown the same way.

### Lightbox

The Image Gallery and Image Carousel blocks print `[data-lightbox-trigger]` buttons (`data-lightbox-src`, `-alt`, `-group`), unchanged. `resources/js/lightbox.js` builds one `<dialog aria-label="Enlarged image">` for the page, with Close, Previous and Next buttons; the left and right arrow keys step through the images of the same block.

Checked in a real browser (Chrome via puppeteer, reduced motion emulated): autoplay advances after the delay, the Pause button stops and restarts it, reduced motion leaves the slider still and removes the button.

## Hero Slide heading level (one real `<h1>` per slider home page)

A page built from a Hero Slider has no page header of its own, so without help it has no `<h1>`. Each **Hero Slide** now has a **Heading level** setting (H1 to H4, default H2): set exactly one slide, usually the first, to H1 and leave the others on H2. The editor shows the chosen tag, and an invalid stored value falls back to H2 on the front end. Checked locally: a slide set to `h1` prints `<h1>`, the default prints `<h2>`, a bogus value prints `<h2>`.

## Menu call-to-action button (`.nav-cta`)

Give one menu item the CSS class `nav-cta` (Appearance > Menus; enable "CSS Classes" under Screen Options) and it renders as a solid brand-600 pill with white text in the desktop and the mobile menu (hover: brand-700). The rule is in `resources/css/app.css`, outside `@layer components` so it wins over the label span's own hover utility; it targets the two menu ids only. Checked in Chrome at desktop and mobile width: the item gets the button, the label stays white on hover, other items are unaffected.
