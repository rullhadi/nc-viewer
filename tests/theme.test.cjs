// SPDX-License-Identifier: MIT
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const script = fs.readFileSync(require('node:path').join(__dirname, '../theme.js'), 'utf8');
function loadState(saved, systemLight, blocked = false) {
  const document = { documentElement: { dataset: {} } };
  const context = {
    document,
    localStorage: { getItem() { if (blocked) throw new Error('blocked'); return saved; } },
    window: { matchMedia: () => ({ matches: systemLight }) }
  };
  vm.runInNewContext(script, context);
  return document.documentElement.dataset;
}
const load = (...args) => loadState(...args).theme;
assert.equal(load(null, true), 'light');
assert.equal(load(null, false), 'dark');
assert.equal(load('dark', true), 'dark');
assert.equal(load('light', false), 'light');
assert.equal(load('invalid', true), 'light');
assert.equal(load('light', false, true), 'dark');
assert.equal(loadState(null, true).themeSource, 'system');
assert.equal(loadState('invalid', false).themeSource, 'system');
assert.equal(loadState('light', false).themeSource, 'manual');
assert.equal(loadState('dark', true).themeSource, 'manual');
console.log('Theme tests passed: system defaults, saved preference, invalid value, and blocked storage.');
