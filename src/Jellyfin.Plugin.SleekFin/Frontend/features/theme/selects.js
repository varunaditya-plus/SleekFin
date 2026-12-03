import { isVisible } from '../../shared/dom.js';

const SELECT_SHEET = '.dialog.actionSheet[data-sleekfin-select-sheet]';
let openingSelect = null;
let clearOpening = 0;

export function upgradeNativeSelect(select) {
  if (!select || select.hasAttribute('is')) return;
  // Jellyfin v12's custom-element polyfill takes a string, while Preact creates `is` elements with an options object.
  select.setAttribute('is', 'emby-select');
  window.CustomElements?.upgradeAll?.(select);
}

function rememberSelect(event) {
  const select = event.target.closest?.('select[is="emby-select"]');
  if (!select || select.multiple || select.size > 1 || select.matches(':disabled') || !isVisible(select)) return;
  if (Array.from(document.querySelectorAll(SELECT_SHEET)).some((sheet) => sheet.sleekfinSelectSheet.select === select)) {
    event.preventDefault();
    event.stopPropagation();
    return;
  }
  openingSelect = select;
  window.clearTimeout(clearOpening);
  clearOpening = window.setTimeout(() => { openingSelect = null; }, 0);
  // Jellyfin opens the sheet from mousedown before the browser focuses the select.
  if (event.type === 'mousedown') select.focus({ preventScroll: true });
}

function onMouseDown(event) {
  if (!event.button) rememberSelect(event);
}

function onKeyDown(event) {
  if (event.keyCode === 13 || event.keyCode === 195) rememberSelect(event);
}

function dismissSelectSheet(sheet) {
  const state = sheet.sleekfinSelectSheet;
  state.invalidated = true;
  if (!state.closing) window.Dashboard?.dialogHelper?.close(sheet);
}

function canChooseOption(select, option) {
  return select.contains(option) && !select.matches(':disabled') && isVisible(select)
    && !option.matches(':disabled, [hidden]') && !option.closest('optgroup[hidden]');
}

function preserveNativeChoice(sheet, select, option) {
  const previous = select.selectedIndex;
  function onChange(event) {
    if (event.target !== select || event.isTrusted || event.bubbles) return;
    document.removeEventListener('change', onChange, true);
    if (sheet.sleekfinSelectSheet.invalidated || !canChooseOption(select, option)) {
      select.selectedIndex = previous;
      event.stopImmediatePropagation();
      return;
    }
    select.selectedIndex = option.index;
  }
  // Jellyfin resolves the sheet by value after close, which collapses options sharing a value.
  document.addEventListener('change', onChange, true);
  window.setTimeout(() => document.removeEventListener('change', onChange, true), 0);
}

export function prepareSelectSheet(sheet) {
  const select = openingSelect;
  if (!select || document.activeElement !== select) return null;
  const rows = Array.from(sheet.querySelectorAll('.actionSheetScroller > button.actionSheetMenuItem'));
  const options = Array.from(select.options);
  if (rows.length !== options.length || rows.some((row, index) => row.dataset.id !== (options[index].id || options[index].value)
    && row.querySelector('.actionSheetItemText')?.textContent !== (options[index].name || options[index].textContent || options[index].innerText || ''))) return null;
  openingSelect = null;

  const state = { select, owner: select.closest('.dialog'), closing: false, invalidated: false };
  sheet.sleekfinSelectSheet = state;
  sheet.setAttribute('data-sleekfin-select-sheet', '');
  let choice;
  const observer = new MutationObserver(() => dismissSelectSheet(sheet));
  observer.observe(select, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['disabled', 'hidden', 'label', 'selected', 'value'] });
  state.closed = new Promise((resolve) => sheet.addEventListener('close', () => {
    observer.disconnect();
    if (choice) preserveNativeChoice(sheet, select, choice);
    resolve();
  }, { once: true }));
  sheet.addEventListener('closing', () => { state.closing = true; }, { once: true });
  sheet.addEventListener('click', (event) => {
    const row = event.target.closest?.('button.actionSheetMenuItem');
    const option = options[rows.indexOf(row)];
    if (!option) return;
    if (state.closing || state.invalidated || row.dataset.id !== option.value || !canChooseOption(select, option)) {
      event.preventDefault();
      event.stopImmediatePropagation();
      if (!state.closing) dismissSelectSheet(sheet);
      return;
    }
    choice = option;
  }, true);

  // Jellyfin v12 forwards select.options but renders their IDs, visibility and disabled state as generic menu rows.
  let previousGroup = null;
  options.forEach((option, index) => {
    const row = rows[index];
    const group = option.parentElement?.tagName === 'OPTGROUP' ? option.parentElement : null;
    row.dataset.id = option.value;
    const label = row.querySelector('.actionSheetItemText');
    if (label && label.textContent !== option.label) label.textContent = option.label;
    row.hidden = option.hidden || Boolean(group?.hidden);
    row.disabled = option.disabled || Boolean(group?.disabled);
    if (row.disabled || row.hidden) row.removeAttribute('autofocus');
    if (!row.hidden && group !== previousGroup && group?.label) {
      const heading = document.createElement('div');
      heading.className = 'sleekfin-select-group';
      heading.textContent = group.label;
      row.before(heading);
    }
    if (!row.hidden) previousGroup = group;
  });
  return select;
}

export function closeSelectSheet(control) {
  if (!window.Dashboard?.dialogHelper?.close) return;
  const sheet = Array.from(document.querySelectorAll(SELECT_SHEET)).find(({ sleekfinSelectSheet }) => sleekfinSelectSheet.owner === control || sleekfinSelectSheet.select === control);
  if (!sheet) return;
  dismissSelectSheet(sheet);
  return sheet.sleekfinSelectSheet.closed;
}

export function startNativeSelects() {
  document.addEventListener('mousedown', onMouseDown, true);
  document.addEventListener('keydown', onKeyDown, true);
}

export function stopNativeSelects() {
  document.removeEventListener('mousedown', onMouseDown, true);
  document.removeEventListener('keydown', onKeyDown, true);
  window.clearTimeout(clearOpening);
  openingSelect = null;
}
