import { dom } from '../../shared/runtime.js';
import { HEADER_CONTROL_SELECTOR, isNativeMenu } from './inventory.js';
import { createHeaderProxy, needsProxyReplacement, refreshHeaderProxy, scheduleHeaderProxyLayout } from './proxy.js';
import { settingsSignature } from './settings.js';
import { applySettings, cleanup as cleanupShared, createMount, directChildren, layoutMode, mark, setStyle, updateScrolledState } from './shared.js';

function updateActiveControls(mount) {
  const items = mount.header.querySelectorAll('[data-sleekfin-header-segment] button, [data-sleekfin-header-segment] a:not([data-sleekfin-header-brand])');
  items.forEach((item) => {
    mark(mount, item, 'data-sleekfin-header-item', '');
    if (!item.matches('a[href]')) return;
    const href = item.getAttribute('href');
    mark(mount, item, 'data-sleekfin-current', href && window.location.href.includes(href) ? 'true' : 'false');
  });
  mount.header.querySelectorAll('button[id*="-link-"]').forEach((button) => {
    const tab = document.getElementById(button.id.replace('-link-', '-btn-'));
    mark(mount, button, 'data-sleekfin-current', tab?.classList.contains('emby-tab-button-active') ? 'true' : 'false');
  });
}

function findParts(toolbar, nativeHeader) {
  const children = directChildren(toolbar);
  const menu = children.find(isNativeMenu) || (nativeHeader && children.find((element) => element.hasAttribute('data-kefin-desktop-hamburger'))) || null;
  const nav = children.find((element) => element.classList.contains('MuiStack-root')) || null;
  const brand =
    nav &&
    Array.from(nav.querySelectorAll('a[href]')).find((link) => {
      const href = link.getAttribute('href') || '';
      return href === '#/' || /#\/$/.test(href);
    });
  const boxes = children.filter((element) => element.classList.contains('MuiBox-root'));
  const profile = boxes.find((box) => Boolean(box.querySelector('button[aria-controls="app-user-menu"]'))) || null;
  const actions = boxes.find((box) => box !== profile && Boolean(box.querySelector('button, a[href]'))) || boxes.find((box) => box !== profile) || null;
  return { actions, brand, menu, nav, profile };
}

function updateNativeCluster(mount) {
  mount.clusterItems = directChildren(mount.toolbar).filter((child) => child !== mount.menu && (child.matches('[data-sleekfin-header-native-item]') ? dom.isVisible(child) :
    Array.from(child.querySelectorAll('[data-sleekfin-header-native-item]')).some(dom.isVisible)));
}

function scheduleMeasurement(mount) {
  if (!mount.active || mount.animationFrame) return;

  mount.animationFrame = window.requestAnimationFrame(() => {
    mount.animationFrame = 0;
    if (!mount.active || !dom.isConnected(mount.toolbar)) return;
    if (mount.layoutMode === 'compact' && !mount.nativeHeader) {
      mark(mount, mount.toolbar, 'data-sleekfin-header-measured', 'false');
      return;
    }
    const candidates = mount.nativeHeader ? mount.clusterItems : mount.clusterItems.filter((element) => dom.isVisible(element) && element.getAttribute('data-sleekfin-header-all-proxied') !== 'true' && (element === mount.proxy || Array.from(element.querySelectorAll(HEADER_CONTROL_SELECTOR)).some((control) => control !== mount.brand && dom.isVisible(control))));
    if (!candidates.length) {
      mark(mount, mount.toolbar, 'data-sleekfin-header-measured', 'false');
      return;
    }

    const toolbarRect = mount.toolbar.getBoundingClientRect();
    const bounds = candidates.map((element) => element.getBoundingClientRect());
    const start = Math.min(...bounds.map((rect) => rect.left));
    const left = start - toolbarRect.left;
    const width = Math.max(...bounds.map((rect) => rect.right)) - start;
    if (!Number.isFinite(left) || !Number.isFinite(width)) {
      mark(mount, mount.toolbar, 'data-sleekfin-header-measured', 'false');
      return;
    }

    const nextLeft = `${Math.round(left)}px`;
    const nextWidth = `${Math.max(40, Math.round(width))}px`;
    if (mount.lastMeasurement?.left !== nextLeft) {
      mount.toolbar.style.setProperty('--sleekfin-header-pill-left', nextLeft);
    }
    if (mount.lastMeasurement?.width !== nextWidth) {
      mount.toolbar.style.setProperty('--sleekfin-header-pill-width', nextWidth);
    }
    mount.lastMeasurement = { left: nextLeft, width: nextWidth };
    mark(mount, mount.toolbar, 'data-sleekfin-header-measured', 'true');
  });
}

export function createModernAdapter(brand) {
  function mount(header, settings, nativeHeader) {
    const toolbar = header.querySelector('.MuiToolbar-root');
    const parts = findParts(toolbar, nativeHeader);
    const mode = layoutMode();
    const headerMount = createMount({
      actions: parts.actions,
      brand: parts.brand,
      clusterItems: [],
      dock: nativeHeader && mode === 'compact' ? toolbar : null,
      header,
      kind: 'modern',
      layoutMode: mode,
      menu: parts.menu,
      nativeHeader,
      nav: parts.nav,
      profile: parts.profile,
      settingsSignature: settingsSignature(settings),
      toolbar,
    });

    applySettings(headerMount, settings);
    mark(headerMount, header, 'data-sleekfin-header', 'modern');
    if (nativeHeader) {
      mark(headerMount, header, 'data-sleekfin-header-native');
      mark(headerMount, toolbar, 'data-sleekfin-header-bar', '');
      mark(headerMount, toolbar, 'data-sleekfin-header-item-list', '');
      mark(headerMount, parts.menu, 'data-sleekfin-header-drawer');
      if (headerMount.dock) mark(headerMount, toolbar, 'data-sleekfin-header-dock');
    }
    if (parts.brand) {
      brand.useNative(headerMount, parts.brand);
    } else {
      brand.ensureFallback();
    }
    if (parts.nav) {
      mark(headerMount, parts.nav, 'data-sleekfin-header-segment');
      mark(headerMount, parts.nav, 'data-sleekfin-header-nav');
      parts.nav.querySelectorAll('a[href]').forEach((link) => {
        if (link !== parts.brand) {
          mark(headerMount, link, 'data-sleekfin-header-link');
        }
      });
    }
    if (parts.actions) {
      mark(headerMount, parts.actions, 'data-sleekfin-header-segment');
      mark(headerMount, parts.actions, 'data-sleekfin-header-actions');
    }
    if (parts.profile) {
      mark(headerMount, parts.profile, 'data-sleekfin-header-segment');
      mark(headerMount, parts.profile, 'data-sleekfin-header-profile');
    }

    // Jellyfin Enhanced looks for its action host immediately before the native profile box.
    headerMount.proxy = createHeaderProxy(headerMount, toolbar, parts.actions, settings);
    // KefinTweaks applies an ID-specific wrapping rule when its breadcrumbs are mounted.
    if (headerMount.proxy || nativeHeader) setStyle(headerMount, toolbar, 'flex-wrap', 'nowrap', 'important');
    headerMount.updateBrandOverlap = (bounds) => brand.updateOverlap(headerMount, bounds);
    if (!nativeHeader) {
      headerMount.navLinkCount = parts.nav ? parts.nav.querySelectorAll('a[href]').length : 0;
      headerMount.clusterItems = headerMount.proxy
        ? [parts.nav, headerMount.proxy, parts.actions, parts.profile].filter(Boolean)
        : directChildren(toolbar).filter((child) => child === parts.actions || child === parts.profile || (child === parts.nav && mode === 'desktop'));
      mark(headerMount, headerMount.proxy || headerMount.clusterItems[0], 'data-sleekfin-header-first-cluster');
      mark(headerMount, headerMount.proxy || headerMount.clusterItems.at(-1), 'data-sleekfin-header-last-cluster');
    }
    if (typeof window.ResizeObserver === 'function') {
      headerMount.resizeObserver = new window.ResizeObserver(() => {
        scheduleHeaderProxyLayout(headerMount);
        scheduleMeasurement(headerMount);
      });
      headerMount.resizeObserver.observe(toolbar);
      if (headerMount.proxy) {
        headerMount.resizeObserver.observe(headerMount.proxy);
        headerMount.proxyEntries.forEach(({ element }) => headerMount.resizeObserver.observe(element));
      }
    }
    return headerMount;
  }

  function needsReplacement(mount, surface, settings) {
    if (mount.header !== surface.header || !dom.isConnected(mount.toolbar) || !mount.toolbar.hasAttribute('data-sleekfin-header-row')) return true;
    if (mount.layoutMode !== layoutMode()) return true;
    if (mount.settingsSignature !== settingsSignature(settings) || needsProxyReplacement(mount, settings)) return true;

    const parts = findParts(mount.toolbar, mount.nativeHeader);
    return (
      mount.actions !== parts.actions ||
      mount.brand !== parts.brand ||
      mount.menu !== parts.menu ||
      mount.nav !== parts.nav ||
      mount.profile !== parts.profile ||
      (!mount.nativeHeader && mount.navLinkCount !== (parts.nav ? parts.nav.querySelectorAll('a[href]').length : 0)) ||
      mount.clusterItems.some((element) => !dom.isConnected(element))
    );
  }

  function refresh(mount, sources) {
    updateScrolledState(mount);
    brand.updateOffset(mount);
    if (!mount.nativeHeader) updateActiveControls(mount);
    refreshHeaderProxy(mount, sources);
    if (mount.nativeHeader) updateNativeCluster(mount);
    scheduleMeasurement(mount);
  }

  function cleanup(mount) {
    cleanupShared(mount);
    mount.toolbar.style.removeProperty('--sleekfin-header-pill-left');
    mount.toolbar.style.removeProperty('--sleekfin-header-pill-width');
  }

  return { cleanup, mount, needsReplacement, refresh };
}
