/* SPDX-License-Identifier: MIT */
// Run before the stylesheet to avoid a flash of the wrong theme.
(() => {
  let saved;
  try { saved = localStorage.getItem('nc-viewer-theme'); } catch (_) { /* Storage may be blocked. */ }
  const manual = saved === 'light' || saved === 'dark';
  document.documentElement.dataset.themeSource = manual ? 'manual' : 'system';
  document.documentElement.dataset.theme = manual
    ? saved : window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
})();
