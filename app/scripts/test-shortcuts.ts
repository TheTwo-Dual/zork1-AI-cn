import assert from 'node:assert/strict';
import {
  DEFAULT_SHORTCUTS,
  formatShortcut,
  normalizeShortcut,
  shortcutFromKeyboardEvent,
  shortcutMatches,
} from '../shared/shortcuts';

assert.equal(normalizeShortcut('ctrl+shift+d'), 'Ctrl+Shift+D');
assert.equal(normalizeShortcut('Cmd+,') , 'Meta+,');
assert.equal(normalizeShortcut('mod+/'), 'Mod+/');
assert.equal(normalizeShortcut('Shift+F1'), 'Shift+F1');
assert.equal(normalizeShortcut(''), null);
assert.equal(normalizeShortcut('Ctrl+'), null);
assert.equal(normalizeShortcut('Hyper+M'), null);

assert.equal(formatShortcut('Mod+Shift+D', 'Win32'), 'Ctrl + Shift + D');
assert.equal(formatShortcut('Mod+Shift+D', 'MacIntel'), '⌘ + ⇧ + D');

const event = (key: string, ctrl = false, meta = false, alt = false, shift = false) => ({
  key,
  ctrlKey: ctrl,
  metaKey: meta,
  altKey: alt,
  shiftKey: shift,
});

assert.equal(shortcutMatches(event('d', true, false, false, true), 'Mod+Shift+D'), true);
assert.equal(shortcutMatches(event('d', false, true, false, true), 'Mod+Shift+D'), true);
assert.equal(shortcutMatches(event('d', true, false, false, false), 'Mod+Shift+D'), false);
assert.equal(shortcutMatches(event(',', true), 'Mod+,'), true);
assert.equal(shortcutMatches(event('/', false, true), 'Mod+/'), true);
assert.equal(shortcutMatches(event('F1'), 'F1'), true);
assert.equal(shortcutMatches(event('?', false, false, false, true), '?'), false);

assert.equal(shortcutFromKeyboardEvent(event('d', true, false, false, true)), 'Mod+Shift+D');
assert.equal(shortcutFromKeyboardEvent(event(',', true)), 'Mod+,');
assert.equal(shortcutFromKeyboardEvent(event('Control', true)), null);
assert.equal(shortcutFromKeyboardEvent(event('Escape')), 'Escape');

for (const [action, shortcut] of Object.entries(DEFAULT_SHORTCUTS)) {
  assert.equal(normalizeShortcut(shortcut), shortcut, `默认快捷键应可规范化：${action}`);
}

console.log('SHORTCUTS OK');
