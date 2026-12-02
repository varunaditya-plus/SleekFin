export function kefinFeatureEnabled(name) {
  const config = window.KefinTweaksConfig;
  return Boolean(config && config.enabled !== false && (config.scripts?.[name] ?? true));
}

export function kefinHomeCategory(host = document.getElementById('kefin-home-category-rail')) {
  return host?.dataset.category || 'none';
}
