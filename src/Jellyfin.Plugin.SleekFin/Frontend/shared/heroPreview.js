export function fitHeroPreview(viewport, hero, canFit = () => true) {
  let resizeFrame = 0;

  function fit() {
    if (!canFit()) return;
    const width = viewport.clientWidth;
    if (!width) return;
    viewport.style.setProperty('--sleekfin-preview-frame-width', `${width}px`);
    let height = hero.offsetHeight;
    if (!height) return;
    const widthScale = width / hero.offsetWidth;
    const maxHeight = Number.parseFloat(getComputedStyle(viewport).maxHeight);
    const scale = Math.min(widthScale, Number.isNaN(maxHeight) ? Infinity : maxHeight / height);
    // Let the responsive scenes fill the frame even when its height limits the scale.
    if (scale > 0 && scale < widthScale) {
      viewport.style.setProperty('--sleekfin-preview-frame-width', `${width / scale}px`);
      height = hero.offsetHeight;
    }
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
  }
  window.addEventListener('resize', queueFit);
  return {
    fit,
    destroy() {
      window.cancelAnimationFrame(resizeFrame);
      observer?.disconnect();
      window.removeEventListener('resize', queueFit);
    },
  };
}
