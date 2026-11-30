export function fitHeroPreview(viewport, hero, canFit = () => true) {
  let resizeFrame = 0;

  function fit() {
    if (!canFit()) return;
    const width = viewport.clientWidth;
    if (!width) return;
    viewport.style.setProperty('--sleekfin-preview-frame-width', `${width}px`);
    const height = hero.offsetHeight;
    if (!height) return;
    const scale = width / hero.offsetWidth;
    hero.style.setProperty('--sleekfin-preview-scale', scale);
    viewport.style.setProperty('--sleekfin-preview-frame-height', `${height * scale}px`);
  }

  function queueFit() {
    if (resizeFrame) return;
    resizeFrame = window.requestAnimationFrame(() => {
      resizeFrame = 0;
      fit();
    });
  }

  const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(queueFit) : null;
  if (observer) {
    observer.observe(viewport);
    observer.observe(hero);
  } else window.addEventListener('resize', queueFit);
  return {
    fit,
    destroy() {
      window.cancelAnimationFrame(resizeFrame);
      if (observer) observer.disconnect();
      else window.removeEventListener('resize', queueFit);
    },
  };
}
