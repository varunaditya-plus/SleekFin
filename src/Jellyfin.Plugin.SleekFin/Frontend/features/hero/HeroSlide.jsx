import { Button, dom, Facts, h, item, useEffect, useRef, useState } from '../../shared/runtime.js';
import { createTrailerPreview } from '../../shared/trailer.js';

export function HeroSlide({ entry, active, settings, canPlayTrailer }) {
  const [backdropLoaded, setBackdropLoaded] = useState(false);
  const [logoFailed, setLogoFailed] = useState(false);
  const [logoLoaded, setLogoLoaded] = useState(false);
  const description = useRef(null);
  const slide = useRef(null);
  const trailerLayer = useRef(null);
  const trailer = useRef(null);
  const displayItem = entry.display;
  const playAction = item.actionAttributes(entry.play, 'play');
  const infoAction = item.actionAttributes(displayItem, 'link');
  const showTrailer = active && settings.trailerBackgroundEnabled
    && (Number(displayItem.LocalTrailerCount) > 0 || Boolean(displayItem.RemoteTrailers?.length));
  const logoUrl = item.imageUrl(displayItem, 'Logo');
  const backdropUrl = item.imageUrl(displayItem, 'Backdrop');
  const showLogo = settings.titleTreatment !== 'Text' && logoUrl && !logoFailed;
  const showText = settings.titleTreatment !== 'Logo' && !showLogo;
  const rating = Number(displayItem.CommunityRating || 0);
  const facts = [];

  if (rating > 0) {
    facts.push({ className: 'sleekfin-hero-score', icon: 'star', text: rating.toFixed(1) });
  }
  facts.push({ text: item.year(displayItem) });
  facts.push({ text: item.typeLabel(displayItem.Type) });
  (displayItem.Genres || []).slice(0, 2).forEach((genre) => facts.push({ text: genre }));
  useEffect(() => (description.current ? dom.expandableText(description.current) : undefined), []);
  useEffect(() => {
    if (!showTrailer) return undefined;
    const preview = createTrailerPreview(slide.current, trailerLayer.current, {
      className: 'sleekfin-hero-backdrop sleekfin-hero-trailer',
      canPlay: canPlayTrailer,
      stopOnAction: (target) => target.closest('.sleekfin-hero-play-button'),
    });
    trailer.current = preview;
    return () => {
      trailer.current = null;
      preview.destroy();
    };
  }, [showTrailer, canPlayTrailer]);
  useEffect(() => {
    const preview = trailer.current;
    if (!preview) return undefined;

    function updateTrailer() {
      preview.update(displayItem, { ...settings, trailerBackgroundEnabled: canPlayTrailer?.() !== false });
    }

    updateTrailer();
    if (!canPlayTrailer) return undefined;
    // TV can retain the Home DOM while navigating to details to restore focus on return.
    window.addEventListener('hashchange', updateTrailer);
    window.addEventListener('popstate', updateTrailer);
    return () => {
      window.removeEventListener('hashchange', updateTrailer);
      window.removeEventListener('popstate', updateTrailer);
    };
  }, [showTrailer, displayItem, settings, canPlayTrailer]);

  return (
    <section ref={slide} class="sleekfin-hero-slide" data-active={active ? 'true' : 'false'}>
      {backdropUrl && <img class="sleekfin-hero-backdrop" src={backdropUrl} data-loaded={backdropLoaded ? 'true' : 'false'} onLoad={() => setBackdropLoaded(true)} />}
      {showTrailer && <div ref={trailerLayer} class="sleekfin-hero-trailer-layer" />}
      <div class="sleekfin-hero-vignette" />
      <div class="sleekfin-hero-seam" />
      <div class="sleekfin-hero-content">
        <div class="sleekfin-hero-stack">
          <div class="sleekfin-hero-title-box">
            {showLogo && <img class="sleekfin-hero-title-logo" src={logoUrl} data-loaded={logoLoaded ? 'true' : 'false'} onLoad={() => setLogoLoaded(true)} onError={() => setLogoFailed(true)} />}
            {showText && <span class="sleekfin-hero-title">{displayItem.Name || ''}</span>}
          </div>
          <div class="sleekfin-hero-facts">
            <Facts values={facts} />
          </div>
          {displayItem.Overview && <p class="sleekfin-hero-description" ref={description}>{displayItem.Overview}</p>}
          <div class="sleekfin-hero-actions">
            <Button {...playAction} class={`${playAction.class} sleekfin-hero-button sleekfin-hero-play-button`} variant="primary" icon="play" label="Play" />
            <Button {...infoAction} class={`${infoAction.class} sleekfin-hero-button sleekfin-hero-info-button`} variant="control" icon="info" label="More info" />
          </div>
        </div>
      </div>
    </section>
  );
}
