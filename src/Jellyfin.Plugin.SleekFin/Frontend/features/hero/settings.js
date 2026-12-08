const CONTENT_SOURCES = ['ContinueWatching', 'NextUp', 'LatestMovies', 'LatestShows', 'Favorites'];
const HERO_STYLE_MARKER = 'style[data-sleekfin-asset="hero-styles"]';

function number(value, minimum, maximum, fallback) {
  const parsed = Number(value ?? fallback);
  return Number.isFinite(parsed) ? Math.min(maximum, Math.max(minimum, Math.round(parsed))) : fallback;
}

function option(value, choices, fallback) {
  const candidate = String(value ?? '').trim().toLowerCase();
  return choices.find((choice) => choice.toLowerCase() === candidate) || fallback;
}

function contentOrder(value) {
  const values = Array.isArray(value) ? value : typeof value === 'string' ? value.split(',') : CONTENT_SOURCES;
  const seen = new Set();
  return values.reduce((result, entry) => {
    const source = CONTENT_SOURCES.find((candidate) => candidate.toLowerCase() === String(entry || '').trim().toLowerCase());
    if (source && !seen.has(source)) {
      seen.add(source);
      result.push(source);
    }
    return result;
  }, []);
}

export function normalizeSettings(value) {
  const source = value && typeof value === 'object' ? value : {};
  const trailerDelay = Number(source.trailerStartDelaySeconds ?? 2.5);
  return {
    autoRotateSeconds: number(source.autoRotateSeconds, 1, 120, 10),
    backdropFit: option(source.backdropFit, ['Cover', 'Contain'], 'Cover'),
    backdropFocusX: number(source.backdropFocusX, 0, 100, 50),
    backdropFocusY: number(source.backdropFocusY, 0, 100, 28),
    backdropOpacity: number(source.backdropOpacity, 0, 100, 100),
    contentAlignment: option(source.contentAlignment, ['Left', 'Center', 'Right'], 'Left'),
    contentMaxWidth: number(source.contentMaxWidth, 280, 1200, 560),
    contentOrder: contentOrder(source.contentOrder),
    descriptionLines: number(source.descriptionLines, 1, 8, 3),
    desktopHeight: number(source.desktopHeight, 40, 100, 85),
    enabled: source.enabled !== false,
    hideWatched: source.hideWatched === true,
    mobileHeight: number(source.mobileHeight, 40, 100, 70),
    randomized: source.randomized === true,
    slidesShown: Number(source.slidesShown) === -1 ? -1 : number(source.slidesShown, 1, 10, 5),
    swipeEnabled: source.swipeEnabled !== false,
    titleCase: option(source.titleCase, ['Original', 'Uppercase'], 'Uppercase'),
    titleTreatment: option(source.titleTreatment, ['Auto', 'Logo', 'Text'], 'Auto'),
    trailerBackgroundEnabled: source.trailerBackgroundEnabled === true,
    trailerStartDelaySeconds: Number.isFinite(trailerDelay) ? Math.min(60, Math.max(0, trailerDelay)) : 2.5,
    trailerAudio: source.trailerAudio === 'Sound' ? 'Sound' : 'Muted',
    trailerEndBehavior: source.trailerEndBehavior === 'Loop' ? 'Loop' : 'Artwork',
    transitionDurationMs: number(source.transitionDurationMs, 100, 2000, 380),
    transitionStyle: option(source.transitionStyle, ['SlideFade', 'Fade', 'Slide'], 'SlideFade'),
    verticalAlignment: option(source.verticalAlignment, ['Top', 'Center', 'Bottom'], 'Bottom'),
    vignetteStrength: number(source.vignetteStrength, 0, 100, 72),
    styles: Array.isArray(source.styles) ? source.styles.filter((css) => typeof css === 'string') : [],
  };
}

export function applyHeroControls(root, settings) {
  root.dataset.contentAlignment = settings.contentAlignment.toLowerCase();
  root.dataset.verticalAlignment = settings.verticalAlignment.toLowerCase();
  root.dataset.transitionStyle = settings.transitionStyle.toLowerCase();
  root.dataset.swipeEnabled = String(settings.swipeEnabled);
  const variables = {
    'backdrop-fit': settings.backdropFit.toLowerCase(),
    'backdrop-focus': `${settings.backdropFocusX}% ${settings.backdropFocusY}%`,
    'backdrop-opacity': settings.backdropOpacity / 100,
    'content-max-width': `${settings.contentMaxWidth}px`,
    'description-lines': settings.descriptionLines,
    'desktop-height': `calc(${settings.desktopHeight} * var(--sleekfin-preview-vh, 1vh))`,
    'mobile-height': `calc(${settings.mobileHeight} * var(--sleekfin-preview-vh, 1vh))`,
    'title-transform': settings.titleCase === 'Uppercase' ? 'uppercase' : 'none',
    'transition-duration': `${settings.transitionDurationMs}ms`,
    'vignette-opacity': settings.vignetteStrength / 100,
  };
  Object.entries(variables).forEach(([name, value]) => root.style.setProperty(`--sleekfin-hero-${name}`, value));
}

export function applyHeroStyles(container, styles) {
  const elements = container.querySelectorAll(`:scope > ${HERO_STYLE_MARKER}`);
  styles.forEach((css, index) => {
    const existing = elements[index];
    if (existing) {
      if (existing.textContent !== css) existing.textContent = css;
      return;
    }
    const style = document.createElement('style');
    style.dataset.sleekfinAsset = 'hero-styles';
    style.textContent = css;
    container.appendChild(style);
  });
  for (let index = styles.length; index < elements.length; index++) elements[index].remove();
}
