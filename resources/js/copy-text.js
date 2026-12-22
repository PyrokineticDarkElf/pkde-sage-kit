/**
 * Copies text to the clipboard: the Clipboard API where the browser offers it (it needs a secure page and a permission), else a hidden textarea and
 * execCommand. Rejects when neither works, so the caller can say so.
 */
export async function copyText(text) {
  if (navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);

      return;
    } catch {
      // refused (permission, or a frame without it): the textarea may still work
    }
  }

  const field = document.createElement('textarea');

  field.value = text;
  field.style.position = 'fixed';
  field.style.opacity = '0';
  document.body.append(field);
  field.select();

  const copied = document.execCommand('copy');

  field.remove();

  if (!copied) throw new Error('Clipboard copy failed');
}
