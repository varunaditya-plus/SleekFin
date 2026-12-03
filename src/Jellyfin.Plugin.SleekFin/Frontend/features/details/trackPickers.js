import { dom } from '../../shared/runtime.js';
import { closeSelectSheet } from '../theme/selects.js';

const FIELDS = { selectSource: 'showVersionPicker', selectVideo: 'showVideoDetails', selectAudio: 'showAudioPicker', selectSubtitles: 'showSubtitlePicker' };

export function createTrackPickers(page, actions, initialSettings, loadSettings, onSourceChange) {
  const form = page.querySelector('form.trackSelections');
  const metadataNodes = Array.from(page.querySelectorAll('.detailSectionContent, .itemDetailsGroup'));
  if (!form && !metadataNodes.length) return { reconcile() {}, update() {}, open() {}, close() {}, destroy() {} };
  const button = dom.element('<button is="emby-button" type="button" class="button-flat detailButton sleekfin-details-track-settings" title="Info"><span class="material-icons info_outline"></span></button>');
  actions.appendChild(button);
  window.CustomElements?.upgradeSubtree(actions);
  let dialog = null;
  let closing = false;
  let restoreDialogContent = null;
  let metadata = [];
  let sourceId = '';
  let destroyed = false;
  let timer = 0;
  let settings = initialSettings;

  function restoreMetadata(dlg) {
    metadata.reverse().forEach(({ element, parent, next }) => {
      if (!dlg.contains(element)) return;
      if (page.contains(parent)) parent.insertBefore(element, next?.parentNode === parent ? next : null);
      else element.remove();
    });
    metadata = [];
  }

  function close() {
    const dlg = dialog;
    if (!dlg || closing) return;
    closing = true;
    const childClosed = closeSelectSheet(dlg);
    if (childClosed) {
      childClosed.then(() => {
        if (dialog === dlg) window.Dashboard.dialogHelper.close(dlg);
      });
    } else {
      window.Dashboard.dialogHelper.close(dlg);
    }
  }

  async function open(trigger = button) {
    const helper = window.Dashboard?.dialogHelper;
    if (destroyed || dialog || button.disabled || button.hidden || !helper || !dom.isVisible(trigger)) return;
    button.disabled = true;
    const previousSettings = settings;
    const loadedSettings = await loadSettings();
    if (settings === previousSettings) settings = loadedSettings;
    button.disabled = false;
    if (destroyed || button.hidden || !dom.isVisible(trigger) || page.querySelector('.sleekfin-details-track-dialog.opened')) return;
    const tv = document.documentElement.classList.contains('layout-tv');
    // Jellyfin's TV select handles webOS and Xbox menus through its remote navigation.
    const style = settings.dropdownStyle === 'Native' && tv ? 'Jellyfin' : settings.dropdownStyle;
    // No modal history entry: navigation already destroys this page's Info dialog.
    // A hidden or detached owning page cannot emit the exit animation's completion event.
    const dlg = helper.createDialog({ removeOnClose: true, scrollY: false, enableHistory: false, exitAnimation: 'none' });
    dialog = dlg;
    dlg.classList.add('sleekfin-details-track-dialog', 'sleekfin-control-3d');
    dlg.dataset.sleekfinTrackStyle = style;
    dlg.innerHTML = '<div class="sleekfin-details-track-header"><h3>Info</h3><button type="button" class="sleekfin-details-track-close sleekfin-icon-button" title="Close"><span class="material-icons close"></span></button></div><div class="sleekfin-details-track-content smoothScrollY"><hr class="sleekfin-details-info-divider"><div class="sleekfin-details-info-metadata"></div></div>';
    dlg.querySelector('.sleekfin-details-track-close').addEventListener('click', close);
    const formParent = form?.parentNode;
    const formNext = form?.nextSibling;
    restoreDialogContent = () => {
      restoreDialogContent = null;
      restoreMetadata(dlg);
      if (formParent && dlg.contains(form)) {
        form.removeAttribute('data-sleekfin-track-hidden');
        form.querySelectorAll('[data-sleekfin-track-hidden]').forEach((field) => field.removeAttribute('data-sleekfin-track-hidden'));
        form.querySelectorAll('[data-sleekfin-select-style]').forEach((select) => select.removeAttribute('data-sleekfin-select-style'));
        if (page.contains(formParent)) formParent.insertBefore(form, formNext?.parentNode === formParent ? formNext : null);
      }
    };
    dlg.addEventListener('closing', () => restoreDialogContent?.(), { once: true });
    dlg.addEventListener('close', () => {
      if (dialog !== dlg) return;
      dialog = null;
      closing = false;
    });
    if (tv) trigger.focus();
    helper.open(dlg);
    dlg.backdrop.classList.add('sleekfin-details-info-backdrop');
    dlg.dialogContainer.classList.add('sleekfin-details-info-container');

    // Jellyfin and JE resolve track controls and metadata through the owning page.
    page.appendChild(dlg.backdrop);
    page.appendChild(dlg.dialogContainer);
    const content = dlg.querySelector('.sleekfin-details-track-content');
    const divider = content.querySelector('.sleekfin-details-info-divider');
    if (formParent) content.insertBefore(form, divider);
    const metadataRoot = content.querySelector('.sleekfin-details-info-metadata');
    // Keep native and JE link handlers, metadata render roots, and late streaming results.
    metadata = metadataNodes.filter((element) => page.contains(element)).map((element) => {
      const record = { element, parent: element.parentNode, next: element.nextSibling };
      metadataRoot.appendChild(element);
      return record;
    });
    sync();
    // Moving a TV dialog after Jellyfin's synchronous autofocus drops its focused descendant.
    if (tv) dlg.querySelector('.sleekfin-details-track-close').focus();
  }

  function sync() {
    if (destroyed || !dom.isConnected(page)) return;
    page.querySelectorAll('.streaming-lookup-container #streaming-result-container').forEach((result) => {
      result.parentElement.classList.toggle('sleekfin-details-availability-updated', result.childElementCount > 0);
    });
    const hasMetadata = settings.showItemMetadata && metadataNodes.some((element) => element.matches('.itemDetailsGroup') ? element.textContent.trim() : Array.from(element.children).some((child) => !child.matches('.itemExternalLinks, .hide') && child.textContent.trim()));
    const hasExternalLinks = settings.showExternalLinks && metadataNodes.some((element) => element.querySelector('.itemExternalLinks:not(.hide)')?.textContent.trim());
    let hasTracks = false;
    if (form) {
      Object.entries(FIELDS).forEach(([className, setting]) => {
        const select = form.querySelector(`.${className}`);
        const field = select?.closest('.selectContainer');
        if (!field) return;
        if (dialog) {
          field.toggleAttribute('data-sleekfin-track-hidden', !settings[setting]);
          if (select.dataset.sleekfinSelectStyle !== dialog.dataset.sleekfinTrackStyle) select.dataset.sleekfinSelectStyle = dialog.dataset.sleekfinTrackStyle;
        }
        if (settings[setting] && !field.classList.contains('hide')) hasTracks = true;
      });
      hasTracks = hasTracks && !form.classList.contains('hide');
      if (dialog) form.toggleAttribute('data-sleekfin-track-hidden', !hasTracks);
    }
    button.hidden = !hasMetadata && !hasExternalLinks && !hasTracks;
    dialog?.querySelector('.sleekfin-details-info-divider')?.classList.toggle('hide', !(hasMetadata || hasExternalLinks) || !hasTracks);
    if (button.hidden) close();
    const selectedSource = form?.querySelector('.selectSource')?.value || '';
    if (selectedSource !== sourceId) {
      sourceId = selectedSource;
      if (sourceId) onSourceChange?.(sourceId);
    }
  }

  const observer = new MutationObserver(() => {
    window.clearTimeout(timer);
    timer = window.setTimeout(sync, 60);
  });
  if (form) observer.observe(form, { attributes: true, attributeFilter: ['class', 'disabled'], childList: true, subtree: true });
  metadataNodes.forEach((element) => observer.observe(element, { childList: true, subtree: true }));
  function refreshAvailability(event) {
    if (!event.target.closest?.('#streaming-settings-modal #save-settings') || destroyed || !dom.isVisible(page)) return;
    // JE's target handler updates its private search options before this bubbling listener.
    page.querySelector('.streaming-lookup-container .elsewhere-search-button')?.click();
  }
  function onTrackChange(event) {
    const select = event.target;
    if (!dialog || !select.matches('.detailTrackSelect')) return;
    // A version change can replace Details content. Restore the original form before Jellyfin refreshes it.
    if (select.classList.contains('selectSource')) {
      if (!event.bubbles && select.value === sourceId && dialog.dataset.sleekfinTrackStyle === 'SleekFin') {
        event.stopPropagation();
        return;
      }
      if (event.isTrusted || !event.bubbles) close();
      else closeSelectSheet(dialog);
    }
    if (event.bubbles) return;
    // Jellyfin's TV select emits a non-bubbling change. Keep delegated Details listeners on the same event path.
    event.stopPropagation();
    select.dispatchEvent(new Event('change', { bubbles: true, cancelable: event.cancelable }));
  }
  document.addEventListener('click', refreshAvailability);
  form?.addEventListener('change', onTrackChange, true);
  form?.addEventListener('change', sync);
  const onClick = () => open();
  button.addEventListener('click', onClick);
  sync();

  return {
    reconcile: sync,
    open,
    close,
    update(nextSettings) {
      if (settings.dropdownStyle !== nextSettings.dropdownStyle) close();
      settings = nextSettings;
      sync();
    },
    destroy() {
      if (destroyed) return;
      destroyed = true;
      observer.disconnect();
      window.clearTimeout(timer);
      form?.removeEventListener('change', onTrackChange, true);
      form?.removeEventListener('change', sync);
      document.removeEventListener('click', refreshAvailability);
      button.removeEventListener('click', onClick);
      button.remove();
      restoreDialogContent?.();
      close();
    },
  };
}
