import { dom, h, render } from '../../shared/runtime.js';
import { fitHeroPreview } from '../../shared/heroPreview.js';
import { Hero } from './Hero.jsx';
import { applyHeroControls, applyHeroStyles, normalizeSettings } from './settings.js';
import { loadEntries } from './source.js';

function mount(viewport) {
  const hero = dom.element('<div class="sleekfin-hero sleekfin-hero-preview-scene" data-state="ready"></div>');
  const message = dom.element('<div class="sleekfin-hero-preview-state"></div>');
  viewport.replaceChildren(hero, message);
  hero.addEventListener('click', (event) => {
    if (event.target.closest('.sleekfin-hero-actions button')) {
      event.preventDefault();
      event.stopPropagation();
    }
  });
  const frame = fitHeroPreview(viewport, hero);
  let scope;
  let includesTrailers = false;
  let entries;
  let settings;
  let active;
  let generation = 0;

  function draw() {
    render(active && entries?.length ? <Hero entries={entries} root={hero} settings={settings} /> : null, hero);
    hero.hidden = !entries?.length;
    message.hidden = !hero.hidden;
    if (hero.hidden) message.textContent = entries ? 'No items from the selected sources.' : 'Loading preview…';
    frame.fit();
  }

  return {
    update(configuration, styles, accent, shown, trailerSettings) {
      const client = window.ApiClient;
      active = shown;
      const currentSettings = Object.fromEntries(Object.entries(configuration).map(([key, value]) => [
        key[4].toLowerCase() + key.slice(5), value,
      ]));
      settings = normalizeSettings({ ...currentSettings, ...trailerSettings });
      hero.style.setProperty('--sleekfin-accent', accent);
      applyHeroControls(hero, settings);
      applyHeroStyles(viewport, active ? styles : []);
      const userId = client?.getCurrentUserId?.();
      const next = JSON.stringify([client?.serverId?.(), userId, settings.contentOrder, settings.randomized, settings.hideWatched, settings.slidesShown]);
      if (active && (next !== scope || settings.trailerBackgroundEnabled && !includesTrailers)) {
        scope = next;
        includesTrailers = settings.trailerBackgroundEnabled;
        entries = undefined;
        const request = ++generation;
        const load = userId ? loadEntries(client, settings) : Promise.resolve([]);
        load.then((result) => {
          if (request !== generation) return;
          entries = result;
          draw();
        }).catch(() => {
          if (request !== generation) return;
          scope = undefined;
          message.hidden = false;
          message.textContent = 'Preview could not load.';
        });
      }
      draw();
    },
    destroy() {
      generation += 1;
      frame.destroy();
      render(null, hero);
      viewport.replaceChildren();
    },
  };
}

window.SleekFin = window.SleekFin || {};
window.SleekFin.homeHeroBuilder = { mount };
