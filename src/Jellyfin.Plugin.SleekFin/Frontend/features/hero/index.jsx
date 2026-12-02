import { dom, h, render } from '../../shared/runtime.js';
import { kefinHomeCategory } from '../../shared/kefin.js';
import { Hero } from './Hero.jsx';
import { applyHeroControls, applyHeroStyles } from './settings.js';
import { loadEntries, loadSettings } from './source.js';

const WINDOW_EVENTS = ['hashchange', 'popstate', 'pageshow'];
const SETTINGS_EVENT = 'sleekfin:hero-settings-changed';
const ROOT_BOOT_LOADING_CLASS = 'sleekfin-hero-boot-loading';
const ROOT_LOADING_CLASS = 'sleekfin-hero-loading';
const ROOT_MOUNTED_CLASS = 'sleekfin-hero-mounted';
const features = (window.SleekFinFeatures = window.SleekFinFeatures || {});

features.hero?.stop?.();

const state = {
  enabled: document.documentElement.dataset.sleekfinHeroEnabled === 'true',
  failedHost: null,
  generation: 0,
  loadingTimer: 0,
  mount: null,
  observedHost: null,
  readyFrame: 0,
  reconcileTimer: 0,
  scope: '',
  started: false,
  stopWatching: null,
};

const hostObserver = new MutationObserver((changes) => {
  if (changes.some(({ oldValue, target }) => oldValue !== target.getAttribute('data-category'))) scheduleReconcile();
});

function finishLoading() {
  window.clearTimeout(state.loadingTimer);
  state.loadingTimer = 0;
  const classes = document.documentElement.classList;
  if (classes.contains(ROOT_BOOT_LOADING_CLASS) || classes.contains(ROOT_LOADING_CLASS)) classes.remove(ROOT_BOOT_LOADING_CLASS, ROOT_LOADING_CLASS);
}

function prepareLoading() {
  const root = document.documentElement;
  if (root.classList.contains(ROOT_BOOT_LOADING_CLASS) || (state.loadingTimer && root.classList.contains(ROOT_LOADING_CLASS))) return;
  root.classList.add(ROOT_LOADING_CLASS);
  state.loadingTimer = window.setTimeout(finishLoading, 4000);
}

function currentScope() {
  const client = window.ApiClient;
  const userId = client?.getCurrentUserId?.();
  return userId ? `${client.serverId?.() || ''}:${userId}` : '';
}

function isHomeRoute() {
  const match = window.location.hash.match(/^#\/(?:home)?(?:\?([^#]*))?$/);
  if (!match) return false;

  const query = new URLSearchParams(match[1] || '');
  const tab = query.get('tab');
  return !query.get('seerrfinTab') && (!tab || tab === '0');
}

function findHost() {
  if (!isHomeRoute()) return null;
  return Array.from(document.querySelectorAll('#indexPage #homeTab.is-active .sections')).find(dom.isVisible) || null;
}

function kefinOwnsHero(host) {
  if (!host?.matches('.homeSectionsContainer')) return false;
  if (kefinHomeCategory(host) !== 'none') return true;
  
  const fullSpotlight = '.spotlight-section[data-size="full"]';
  if (!host.querySelector(`:scope > ${fullSpotlight}`)) return false;
  let leadingSection = null;
  for (const section of host.children) {
    if (section.hasAttribute('data-section-id') && (!leadingSection || Number(section.style.order) < Number(leadingSection.style.order)) && dom.isVisible(section)) leadingSection = section;
  }
  return Boolean(leadingSection?.matches(fullSpotlight));
}

function watchHost(host) {
  if (state.observedHost === host) return;
  hostObserver.disconnect();
  state.observedHost = host;
  if (host) hostObserver.observe(host, { attributes: true, attributeFilter: ['data-category'], attributeOldValue: true });
}

function canShowHero(host) {
  return isHomeRoute() && !kefinOwnsHero(host);
}

function removeMount() {
  if (!state.mount) return;
  window.cancelAnimationFrame(state.readyFrame);
  state.readyFrame = 0;
  render(null, state.mount);
  state.mount.remove();
  state.mount = null;
  document.documentElement.classList.remove(ROOT_MOUNTED_CLASS);
}

function unmount() {
  state.generation += 1;
  state.failedHost = null;
  removeMount();
}

function createRoot(host) {
  // Jellyfin's customized items container is upgraded only when its `is` attribute is parsed.
  const root = dom.element('<div is="emby-itemscontainer" class="sleekfin-hero itemsContainer" data-contextmenu="false" data-multiselect="false" data-state="loading"></div>');
  host.parentNode.insertBefore(root, host);
  state.mount = root;
  document.documentElement.classList.add(ROOT_MOUNTED_CLASS);
  finishLoading();
  if (window.CustomElements && typeof window.CustomElements.upgradeSubtree === 'function') {
    window.CustomElements.upgradeSubtree(root);
  }
  return root;
}

function renderHero(root, host, entries, settings) {
  if (state.mount !== root || !dom.isConnected(root) || !canShowHero(host)) return;

  render(h(Hero, { entries, root, settings, canPlayTrailer: () => canShowHero(host) }), root);
  state.readyFrame = window.requestAnimationFrame(() => {
    state.readyFrame = 0;
    if (state.mount === root && dom.isConnected(root)) root.dataset.state = 'ready';
  });
}

function mount(host) {
  const client = window.ApiClient;
  const generation = ++state.generation;
  const scope = state.scope;
  const root = createRoot(host);
  loadSettings(client)
    .then((settings) => {
      if (generation !== state.generation || scope !== currentScope() || state.mount !== root || !dom.isConnected(root) || !canShowHero(host)) return null;
      state.enabled = settings.enabled;
      if (!settings.enabled) {
        applyHeroStyles(document.head, []);
        removeMount();
        return null;
      }
      applyHeroControls(root, settings);
      applyHeroStyles(document.head, settings.styles);
      return loadEntries(client, settings).then((entries) => ({ entries, settings }));
    })
    .then((result) => {
      if (!result || generation !== state.generation || scope !== currentScope()) return;
      if (result.entries.length) {
        renderHero(root, host, result.entries, result.settings);
      } else {
        state.failedHost = host;
        applyHeroStyles(document.head, []);
        removeMount();
      }
    })
    .catch(() => {
      if (generation === state.generation && scope === currentScope()) {
        state.failedHost = host;
        applyHeroStyles(document.head, []);
        removeMount();
      }
    });
}

function reconcile() {
  if (!state.started || !window.ApiClient) return;

  const scope = currentScope();
  if (scope !== state.scope) {
    state.scope = scope;
    state.enabled = null;
    unmount();
  }

  const host = findHost();
  watchHost(host);
  const blocked = kefinOwnsHero(host);
  if (!host || blocked) {
    document.documentElement.classList.remove(ROOT_MOUNTED_CLASS);
    // Jellyfin 12 restores the exact focused node from its cached Home page.
    if (!blocked && document.documentElement.classList.contains('layout-tv') && state.mount?.dataset.state === 'ready'
      && dom.isConnected(state.mount.closest('#indexPage[data-dom-cache="true"]'))
      && (isHomeRoute() || /^#\/details(?:[?&]|$)/.test(window.location.hash))) return;
    if (blocked || !isHomeRoute()) applyHeroStyles(document.head, []);
    unmount();
    return;
  }
  if (state.enabled === false) {
    finishLoading();
    removeMount();
    return;
  }
  if (state.mount && dom.isConnected(state.mount) && state.mount.nextElementSibling === host) {
    document.documentElement.classList.add(ROOT_MOUNTED_CLASS);
    return;
  }
  if (state.failedHost === host) return;

  unmount();
  mount(host);
}

function scheduleReconcile() {
  if (state.reconcileTimer) return;
  const host = findHost();
  const loading = canShowHero(host) && state.enabled !== false && !dom.isConnected(state.mount) && (!state.failedHost || state.failedHost !== host);
  if (!loading) finishLoading();
  else prepareLoading();
  state.reconcileTimer = window.setTimeout(() => {
    state.reconcileTimer = 0;
    reconcile();
  }, 0);
}

function reloadSettings() {
  if (!state.started) return;
  state.enabled = null;
  unmount();
  scheduleReconcile();
}

function start() {
  if (state.started) return;

  state.started = true;
  state.stopWatching = dom.watchSpa(scheduleReconcile, {
    events: WINDOW_EVENTS,
    viewshow: true,
  });
  window.addEventListener(SETTINGS_EVENT, reloadSettings);
  scheduleReconcile();
}

function stop() {
  state.started = false;
  window.clearTimeout(state.reconcileTimer);
  state.reconcileTimer = 0;
  state.stopWatching?.();
  state.stopWatching = null;
  watchHost(null);
  window.removeEventListener(SETTINGS_EVENT, reloadSettings);
  applyHeroStyles(document.head, []);
  unmount();
  finishLoading();
}

features.hero = { start, stop };

start();
