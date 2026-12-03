/* BLACKED Local theme selector.
   Original is the default; theme preference is stored only in this browser. */
(() => {
  'use strict';

  const STORAGE_KEY = 'blacked-local-theme';
  const THEMES = new Set(['original', 'inspired']);

  function applyTheme(theme) {
    const selected = THEMES.has(theme) ? theme : 'original';
    document.body.dataset.blTheme = selected;
    document.documentElement.dataset.blTheme = selected;
    try { localStorage.setItem(STORAGE_KEY, selected); } catch (_) {}
    const picker = document.getElementById('blThemeSelect');
    if (picker && picker.value !== selected) picker.value = selected;
    document.dispatchEvent(new CustomEvent('bl-theme-change', { detail: { theme: selected } }));
  }

  function init() {
    let saved = 'original';
    try {
      const candidate = localStorage.getItem(STORAGE_KEY);
      if (THEMES.has(candidate)) saved = candidate;
    } catch (_) {}

    const picker = document.getElementById('blThemeSelect');
    applyTheme(saved);
    if (picker) {
      picker.addEventListener('change', () => applyTheme(picker.value));
      picker.setAttribute('aria-label', 'Choose website appearance');
      picker.title = 'Switch between the original BLACKED Local theme and the new inspired theme';
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init, { once: true });
  } else {
    init();
  }
})();
