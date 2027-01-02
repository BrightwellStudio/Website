// Runs in the head so the saved colors apply before the first paint.
(() => {
  const key = 'brightwell.theme';
  const root = document.documentElement;
  const scheme = document.querySelector('meta[name="color-scheme"]');
  const tint = document.querySelector('meta[name="theme-color"]');
  let button;

  function apply(value) {
    const dark = value === 'midnight';
    root.dataset.theme = dark ? 'midnight' : 'light';
    scheme.content = dark ? 'dark' : 'light';
    tint.content = dark ? '#0F172A' : '#DFE5EC';
    window.dispatchEvent(new Event('brightwell-theme'));
    if (button) {
      button.setAttribute('aria-checked', String(dark));
      button.title = dark ? 'Switch to light mode' : 'Switch to dark mode';
    }
  }

  function restore() {
    try {
      apply(localStorage.getItem(key));
    } catch {
      apply(root.dataset.theme);
    }
  }

  restore();
  document.addEventListener('DOMContentLoaded', () => {
    button = document.querySelector('.palette');
    apply(root.dataset.theme);
    button.addEventListener('click', () => {
      apply(root.dataset.theme === 'midnight' ? 'light' : 'midnight');
      try {
        localStorage.setItem(key, root.dataset.theme);
      } catch {
        // The switch still works on this page when storage is blocked or full.
      }
    });
  });
  window.addEventListener('storage', event => {
    if (event.key === key || event.key === null) restore();
  });
  window.addEventListener('pageshow', event => {
    if (event.persisted) restore();
  });
})();
