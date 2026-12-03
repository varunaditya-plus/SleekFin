import { isVisible } from '../../shared/dom.js';
import { prepareSelectSheet } from './selects.js';

export const MENU_CLASS = 'sleekfin-menu-ui';
const OPEN_ACTION_SHEET = '.dialog.actionSheet.opened:not([data-sleekfin-native-menu])';
const ACTION_SHEET_ROWS = 'button.actionSheetMenuItem, button.btnCloseActionSheet';
const OPEN_KEFIN_MENU = '#user-view-overflow-menu[data-kefin-custom-overflow-menu]:not(.MuiModal-hidden)';
const MENU_KEYS = { 9: 'Tab', 27: 'Escape', 32: ' ', 35: 'End', 36: 'Home', 37: 'ArrowLeft', 38: 'ArrowUp', 39: 'ArrowRight', 40: 'ArrowDown' };
const actionSheets = new WeakMap();
const kefinOpeners = new WeakMap();
const PLAYER_CLICK_GUARD = /\b(?:Firefox|Edge)[ /]/i.test(navigator.userAgent);
let kefinFocusFrame = 0;

function canFocus(control) {
  return isVisible(control) && !control.closest('[aria-hidden="true"], [inert], [data-sleekfin-header-source-anchor]');
}

function enabledControls(menu, selector) {
  return Array.from(menu.querySelectorAll(selector)).filter((control) => !control.matches(':disabled, [aria-disabled="true"]') && canFocus(control));
}

function focusMenuRow(event, key, rows) {
  if (!rows.length) return;
  event.preventDefault();
  const index = rows.indexOf(event.target);
  const backwards = key === 'ArrowUp' || (key === 'Tab' && event.shiftKey);
  if (key === 'Home') rows[0].focus();
  else if (key === 'End' || (backwards && index === -1)) rows[rows.length - 1].focus();
  else rows[(index + (backwards ? -1 : 1) + rows.length) % rows.length].focus();
}

function restoreMenuOpener(menu, opener) {
  const active = document.activeElement;
  if ((active === document.body || menu.contains(active)) && canFocus(opener)) opener.focus({ preventScroll: true });
}

function onActionSheetOpen({ target: sheet }) {
  if (!sheet.matches?.('.dialog.actionSheet') || !sheet.dialogContainer || sheet.dialogContainer !== sheet.parentElement) return;

  const opener = document.activeElement;
  const select = prepareSelectSheet(sheet);
  const style = select?.dataset.sleekfinSelectStyle;
  if (style ? style !== 'SleekFin' : opener?.closest('[data-sleekfin-details-preview]')) {
    sheet.setAttribute('data-sleekfin-native-menu', '');
  }
  if (sheet.hasAttribute('data-sleekfin-native-menu')) return;

  sheet.backdrop?.classList.add('sleekfin-action-sheet-backdrop');
  if (style === 'SleekFin') {
    sheet.dialogContainer.classList.add(MENU_CLASS);
    sheet.backdrop?.classList.add('sleekfin-select-backdrop');
  }
  const root = document.documentElement;
  if (root.classList.contains('layout-tv')) return;

  const state = { opener, closing: false };
  actionSheets.set(sheet, state);
  sheet.addEventListener('closing', () => { state.closing = true; }, { once: true });

  if (!sheet.closest(`.${MENU_CLASS}`) || sheet.getAttribute('data-autofocus') === 'true') return;

  // Jellyfin v12 autofocuses TV action sheets by default. Use the same dialog behavior on desktop and mobile.
  const checks = sheet.querySelectorAll('.actionSheetMenuItem:not(:disabled) .actionsheetMenuItemIcon.check');
  const selected = Array.from(checks).find((icon) => icon.style.visibility !== 'hidden');
  selected?.closest('.actionSheetMenuItem').setAttribute('autofocus', '');
  sheet.setAttribute('data-autofocus', 'true');
}

function closeActionSheetOnEscape(event, sheet) {
  const dialogs = document.querySelectorAll('.dialogContainer > .dialog.opened');
  const top = dialogs[dialogs.length - 1];
  const state = actionSheets.get(top);
  const target = event.target;
  const close = window.Dashboard?.dialogHelper?.close;
  if (!close || !top?.matches(OPEN_ACTION_SHEET) || top.dialogContainer !== top.parentElement || !top.closest(`.${MENU_CLASS}`)) return;
  if (sheet !== top && target !== state?.opener && target !== document.body && target !== document.documentElement) return;

  // Jellyfin v12 routes Escape to the native dialog helper only on TV.
  event.preventDefault();
  event.stopPropagation();
  if (state?.closing) return;
  const opener = state?.opener;
  if (opener && opener !== document.body && !top.contains(opener)) {
    top.addEventListener('close', () => restoreMenuOpener(top, opener), { once: true });
  }
  close(top);
}

function handleActionSheetKey(event, key) {
  const target = event.target;
  const sheet = target.closest?.(OPEN_ACTION_SHEET);
  if (key === 'Escape') {
    closeActionSheetOnEscape(event, sheet);
    return;
  }
  if (!sheet || sheet.dialogContainer !== sheet.parentElement || !sheet.closest(`.${MENU_CLASS}`) || actionSheets.get(sheet)?.closing) return;

  if (key === 'Tab') {
    const controls = enabledControls(sheet, 'button, input, select, textarea, a[href], [tabindex]').filter((control) => control.tabIndex >= 0);
    const first = controls[0];
    const last = controls[controls.length - 1];
    if (target !== (event.shiftKey ? first : last)) return;
    event.preventDefault();
    (event.shiftKey ? last : first).focus();
    return;
  }

  if (key === ' ') {
    if (Array.from(document.querySelectorAll('#videoOsdPage')).some(isVisible)) protectPlayerMenuSpace(event, target);
    return;
  }

  // The desktop player uses these keys for volume and seeking. Keep them inside its open menu.
  event.stopPropagation();
  if (target.matches('input, textarea, select, [contenteditable="true"]')) return;
  if (key === 'ArrowLeft' || key === 'ArrowRight') event.preventDefault();
  else focusMenuRow(event, key, enabledControls(sheet, ACTION_SHEET_ROWS));
}

function protectPlayerMenuSpace(event, target) {
  // Jellyfin v12's global Space shortcut pauses playback even when a menu button has focus.
  event.stopPropagation();
  if (!PLAYER_CLICK_GUARD || event.repeat || !target.matches(ACTION_SHEET_ROWS)) return;

  // The Firefox and legacy Edge click guard still needs the target before the button's native click.
  const Pointer = window.PointerEvent;
  target.dispatchEvent(Pointer ? new Pointer('pointerdown') : new MouseEvent('mousedown'));
  target.dispatchEvent(Pointer ? new Pointer('pointerup') : new MouseEvent('mouseup'));
}

function scheduleKefinFocus(callback) {
  window.cancelAnimationFrame(kefinFocusFrame);
  kefinFocusFrame = window.requestAnimationFrame(() => {
    kefinFocusFrame = 0;
    if (document.documentElement.classList.contains(MENU_CLASS)) callback();
  });
}

function onKefinMoreClick(event) {
  const trigger = event.target.closest?.('[data-kefin-custom-menu-more]');
  if (!trigger || !document.documentElement.classList.contains(MENU_CLASS)) return;
  const focused = document.activeElement;
  const opener = canFocus(trigger) ? trigger : focused;

  // Kefin's fallback More menu opens during the same click without focusing its rows.
  scheduleKefinFocus(() => {
    const menu = document.querySelector(OPEN_KEFIN_MENU);
    if (!menu || trigger.getAttribute('aria-expanded') !== 'true') return;
    kefinOpeners.set(menu, opener);
    const first = enabledControls(menu, '[role="menuitem"]')[0];
    (first || menu.querySelector('.MuiMenu-paper'))?.focus();
  });
}

function onMenuKeyDown(event) {
  const key = MENU_KEYS[event.keyCode || event.which] || (event.key === 'Escape' ? 'Escape' : '');
  if (!key || event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;
  const root = document.documentElement;
  if (root.classList.contains('layout-tv')) return;
  const kefinMenu = root.classList.contains(MENU_CLASS) && event.target.closest?.(OPEN_KEFIN_MENU);
  if (!kefinMenu) {
    handleActionSheetKey(event, key);
  } else if (key === 'Escape') {
    scheduleKefinFocus(() => {
      if (!kefinMenu.matches(OPEN_KEFIN_MENU)) restoreMenuOpener(kefinMenu, kefinOpeners.get(kefinMenu));
    });
  } else if (key === 'ArrowUp' || key === 'ArrowDown' || key === 'Home' || key === 'End' || key === 'Tab') {
    focusMenuRow(event, key, enabledControls(kefinMenu, '[role="menuitem"]'));
  }
}

export function startNativeMenus() {
  document.addEventListener('open', onActionSheetOpen, true);
  document.addEventListener('keydown', onMenuKeyDown, true);
  document.addEventListener('click', onKefinMoreClick, true);
}

export function stopNativeMenus() {
  document.removeEventListener('open', onActionSheetOpen, true);
  document.removeEventListener('keydown', onMenuKeyDown, true);
  document.removeEventListener('click', onKefinMoreClick, true);
  window.cancelAnimationFrame(kefinFocusFrame);
  kefinFocusFrame = 0;
}
