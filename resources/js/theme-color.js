/**
 * Keeps the browser bar right on a site whose own switch sets `.dark` on <html>. The printed tags follow the visitor's system setting, not the switch, so once the
 * class disagrees with it they would show the wrong colour. One extra tag without `media`, placed first (the browser takes the first match), carries the colour of
 * the mode that is really shown. Only for a site that prints both colours (app/theme-color.php, docs/theme-color.md).
 */
const root = document.documentElement;
const isDark = () => root.classList.contains('dark');
const printed = (scheme) => document.querySelector(`meta[name="theme-color"][data-pkde-scheme="${scheme}"]`);

/** Sets the bar to the colour of the mode shown now. */
export function updateThemeColor() {
  const light = printed('light');
  const dark = printed('dark');

  if (!light || !dark) return;

  let live = document.querySelector('meta[data-pkde-live]');

  if (!live) {
    live = document.createElement('meta');
    live.setAttribute('name', 'theme-color');
    live.setAttribute('data-pkde-live', '');
    document.querySelector('meta[name="theme-color"]').before(live);
  }

  live.setAttribute('content', (isDark() ? dark : light).getAttribute('content'));
}

if (printed('light') && printed('dark')) {
  let wasDark = isDark();

  // Dark from the start is a saved choice (nothing else sets the class). Light from the start may just be a site that follows the system, so it waits for a change.
  if (wasDark) updateThemeColor();

  // Other scripts put classes on <html> too; only a change of mode counts.
  new MutationObserver(() => {
    if (isDark() === wasDark) return;
    wasDark = !wasDark;
    updateThemeColor();
  }).observe(root, { attributes: true, attributeFilter: ['class'] });

  document.addEventListener('pkde:themechange', updateThemeColor);
}
