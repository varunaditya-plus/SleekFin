import { Fragment, h, Icon, IconButton, item, dom, render, SectionHeading, useEffect, useMemo, useRef, useState } from '../../shared/runtime.js';
import { kefinFeatureEnabled } from '../../shared/kefin.js';
import { closeSelectSheet } from '../theme/selects.js';
import { createNativeEpisodeRows } from './nativeEpisodes.js';

function downloadEpisode(client, episode) {
  const link = document.createElement('a');
  link.href = client.getItemDownloadUrl(episode.Id);
  link.download = '';
  document.body.appendChild(link);
  link.click();
  link.remove();
}

function EpisodeCard({ client, episode, expanded, moreLabel, nextUpLabel }) {
  const tv = document.documentElement.classList.contains('layout-tv');
  const score = Number(episode.CommunityRating || 0);
  const userData = episode.UserData || {};
  const progress = Math.max(0, Math.min(100, Number(userData.PlayedPercentage || 0)));
  const imageUrl = item.imageUrl(episode, 'Primary', { maxWidth: 840, quality: 90 });
  const action = item.actionAttributes(episode);
  const playbackAction = action['data-action'];
  const userControls = useRef(null);
  const overview = useRef(null);
  delete action.class;
  delete action['data-action'];

  useEffect(() => {
    const holder = userControls.current;
    if (!holder || !episode.UserData) return undefined;
    // Jellyfin's legacy custom-element polyfill expects native markup
    const controls = dom.element('<span class="sleekfin-details-episode-user-actions"><button is="emby-playstatebutton" type="button" class="sleekfin-icon-button sleekfin-control-3d"><span class="material-icons check"></span></button><button is="emby-ratingbutton" type="button" class="sleekfin-icon-button sleekfin-control-3d"><span class="material-icons favorite"></span></button></span>');
    const [played, favorite] = controls.children;
    Array.from(controls.children).forEach((button) => {
      button.dataset.id = episode.Id;
      button.dataset.serverid = action['data-serverid'];
      button.dataset.type = episode.Type;
    });
    played.dataset.played = String(Boolean(userData.Played));
    favorite.dataset.likes = userData.Likes ?? '';
    favorite.dataset.isfavorite = String(Boolean(userData.IsFavorite));
    holder.appendChild(controls);
    window.CustomElements?.upgradeSubtree?.(controls);
    return () => controls.remove();
  }, [episode]);

  // Compact and list cards overlay the description on artwork, which leaves no room to expand it.
  useEffect(() => (expanded && !tv && overview.current ? dom.expandableText(overview.current) : undefined), [expanded, tv]);

  const number = episode.IndexNumber != null && (
    <span class="sleekfin-details-episode-number sleekfin-control-3d">E{episode.IndexNumber}</span>
  );
  const copy = (
    <span class="sleekfin-details-episode-copy">
      <span class="sleekfin-details-episode-title cardText">{episode.Name || ''}</span>
      {nextUpLabel && <span class="sleekfin-details-next-up">{nextUpLabel}</span>}
      <span class="sleekfin-details-episode-overview" ref={overview}>{episode.Overview || ''}</span>
      <span class="sleekfin-details-episode-footer">
        <span>
          <Icon name="play" />
          {item.formatRuntime(episode.RunTimeTicks)}
        </span>
        {score > 0 && (
          <span class="sleekfin-details-episode-score">
            <Icon name="star" />
            {score.toFixed(1)}
          </span>
        )}
      </span>
    </span>
  );

  return (
    <article {...action} class={`sleekfin-details-episode card card-withuserdata${expanded ? ' sleekfin-details-episode-expanded' : ''}`}>
      <div class="cardBox cardScalable">
        <button data-action={playbackAction} type="button" class="sleekfin-details-episode-action cardImageContainer itemAction">
          {imageUrl && <img src={imageUrl} />}
          {!expanded && <span class="sleekfin-details-episode-shade" />}
          <span class="innerCardFooter">
            {progress > 0 && progress < 100 && <span class="itemProgressBar"><span class="itemProgressBarForeground" style={{ width: `${progress}%` }} /></span>}
          </span>
          {number}
          {!expanded && copy}
        </button>
        <div class="sleekfin-details-episode-actions">
          {episode.UserData && <span ref={userControls} />}
          {episode.CanDownload && typeof client.getItemDownloadUrl === 'function' && (
            <IconButton class="sleekfin-details-episode-download" icon="download" label="Download" raised strokeWidth={1.75} onClick={() => downloadEpisode(client, episode)} />
          )}
          <button type="button" class="sleekfin-icon-button sleekfin-control-3d itemAction" data-action="link" title="Episode details"><span class="material-icons info_outline" aria-hidden="true" /></button>
          <button type="button" class="sleekfin-icon-button sleekfin-control-3d itemAction" data-action="menu" title={moreLabel}><span class="material-icons more_vert" /></button>
        </div>
      </div>
      {expanded && <button data-action={playbackAction} type="button" tabIndex={tv ? -1 : undefined} class="sleekfin-details-episode-text itemAction">{copy}</button>}
    </article>
  );
}

function seasonLabel(season) {
  return season.Name || `Season ${season.IndexNumber || ''}`;
}

function episodeCount(count) {
  return `${count} ${count === 1 ? 'episode' : 'episodes'}`;
}

function EpisodeControls({ query, setQuery, descending, reverse, view, setView, children }) {
  const searchInput = useRef(null);
  const focusOnOpen = useRef(false);
  const [searchOpen, setSearchOpen] = useState(Boolean(query));
  useEffect(() => {
    const input = searchInput.current;
    if (!searchOpen || !input) return undefined;
    if (focusOnOpen.current) input.focus();
    focusOnOpen.current = false;
    function closeOnBack(event) {
      if (!document.documentElement.classList.contains('layout-tv') || (event.type === 'command' ? event.detail?.command !== 'back' : event.key !== 'Escape')) return;
      event.preventDefault();
      event.stopPropagation();
      setQuery('');
      setSearchOpen(false);
      input.previousElementSibling?.focus();
    }
    input.addEventListener('keydown', closeOnBack);
    input.addEventListener('command', closeOnBack);
    return () => {
      input.removeEventListener('keydown', closeOnBack);
      input.removeEventListener('command', closeOnBack);
    };
  }, [searchOpen]);

  function toggleSearch() {
    if (searchOpen) {
      setQuery('');
      searchInput.current?.previousElementSibling?.focus();
    }
    focusOnOpen.current = !searchOpen;
    setSearchOpen(!searchOpen);
  }

  return (
    <div class="sleekfin-details-episode-controls">
      <div class={`sleekfin-details-search sleekfin-control-3d${searchOpen ? ' sleekfin-details-search-open' : ''}`}>
        <IconButton icon="search" label="Search episodes" onClick={toggleSearch} />
        <input ref={searchInput} type="search" placeholder="Search episodes" value={query} disabled={!searchOpen} onInput={(event) => setQuery(event.currentTarget.value)} />
      </div>
      <IconButton class="sleekfin-details-control" icon={descending ? 'arrowUpAz' : 'arrowDownAz'} label="Reverse episode order" raised data-active={descending ? 'true' : 'false'} onClick={reverse} />
      {setView && <span class="sleekfin-details-view-controls sleekfin-control-3d">
        <IconButton class="sleekfin-details-control" icon="grid" label="Grid view" data-view="grid" data-active={view === 'grid' ? 'true' : 'false'} onClick={() => setView('grid')} />
        <IconButton class="sleekfin-details-control" icon="list" label="List view" data-view="list" data-active={view === 'list' ? 'true' : 'false'} onClick={() => setView('list')} />
      </span>}
      {children}
    </div>
  );
}

function EpisodeScrollButtons({ list, count, scroller = list, provider, query }) {
  const [rowScroll, setRowScroll] = useState({ overflow: false, previous: false, next: false });
  const tv = document.documentElement.classList.contains('layout-tv');
  const scrollButtonClass = `emby-scrollbuttons-button paper-icon-button-light${tv ? ' show-focus' : ''}`;
  const maxPosition = () => Math.max(0, (provider ? list.scrollWidth : scroller.scrollWidth) - scroller.clientWidth);
  const currentPosition = () => Math.abs(provider ? provider.getScrollerPosition(scroller) : scroller.getScrollPosition?.() ?? scroller.scrollLeft);

  function updateScrollButtons() {
    const limit = maxPosition();
    const position = currentPosition();
    const next = { overflow: limit > 1, previous: position > 1, next: position < limit - 1 };
    setRowScroll((current) => current.overflow === next.overflow && current.previous === next.previous && current.next === next.next ? current : next);
  }

  useEffect(() => {
    let frame = 0;
    function scheduleScroll() {
      if (!frame) frame = window.requestAnimationFrame(() => { frame = 0; updateScrollButtons(); });
    }
    function finishProviderScroll(event) {
      if (event.target === list && event.propertyName === 'transform') scheduleScroll();
    }

    scheduleScroll();
    const scrollEvent = scroller.getScrollEventName?.() || 'scroll';
    scroller.addEventListener(scrollEvent, scheduleScroll, { passive: true });
    if (provider) list.addEventListener('transitionend', finishProviderScroll);
    const resizeObserver = typeof window.ResizeObserver === 'function' ? new window.ResizeObserver(scheduleScroll) : null;
    resizeObserver?.observe(scroller);
    if (!resizeObserver) window.addEventListener('resize', scheduleScroll);
    return () => {
      window.cancelAnimationFrame(frame);
      scroller.removeEventListener(scrollEvent, scheduleScroll);
      if (provider) list.removeEventListener('transitionend', finishProviderScroll);
      resizeObserver?.disconnect();
      if (!resizeObserver) window.removeEventListener('resize', scheduleScroll);
    };
  }, [scroller, list, count, provider, query]);

  function scrollEpisodes(direction) {
    const first = Array.from(list.children).find((row) => row.hasAttribute('data-id') && dom.isVisible(row));
    const stride = first && first.offsetWidth + (parseFloat(getComputedStyle(list).columnGap) || 0);
    if (!stride) return;
    const step = Math.max(1, Math.floor(scroller.clientWidth / stride));
    const index = Math.round(currentPosition() / stride) + direction * step;
    const position = Math.max(0, Math.min(index * stride, maxPosition()));
    if (provider) {
      provider.setScrollerPosition(scroller, position, true);
      updateScrollButtons();
      return;
    }
    const left = window.getComputedStyle(list).direction === 'rtl' ? -position : position;
    if (scroller.scrollToPosition) scroller.scrollToPosition(tv ? position : left);
    else if (typeof scroller.scrollTo === 'function') scroller.scrollTo({ left, behavior: 'smooth' });
    else scroller.scrollLeft = left;
  }

  if (!rowScroll.overflow) return null;
  return (
    <span class="sleekfin-details-episode-scroll-buttons">
      <button type="button" class={scrollButtonClass} title="Previous episodes" disabled={!rowScroll.previous} onClick={() => scrollEpisodes(-1)}>
        <span class="material-icons chevron_left" aria-hidden="true" />
      </button>
      <button type="button" class={scrollButtonClass} title="Next episodes" disabled={!rowScroll.next} onClick={() => scrollEpisodes(1)}>
        <span class="material-icons chevron_right" aria-hidden="true" />
      </button>
    </span>
  );
}

function InlineEpisodes({ client, compactEpisodeGridCardsEnabled, dropdownStyle: configuredDropdownStyle, list, mediaItem, moreLabel, page, nextUpLabel, seasons }) {
  const dropdownStyle = configuredDropdownStyle === 'Native' && document.documentElement.classList.contains('layout-tv') ? 'Jellyfin' : configuredDropdownStyle;
  const firstSeason = seasons.find((season) => Number(season.IndexNumber) > 0) || seasons[0];
  const [episodes, setEpisodes] = useState([]);
  const [nextUpId, setNextUpId] = useState('');
  const [query, setQuery] = useState('');
  const [selectedSeasonId, setSelectedSeasonId] = useState(firstSeason.Id);
  const [sortDescending, setSortDescending] = useState(false);
  const [status, setStatus] = useState('loading');
  const [view, setView] = useState('grid');
  const [refresh, setRefresh] = useState(0);
  const requestGeneration = useRef(0);
  const seasonChosen = useRef(false);
  const seasonPicker = useRef(null);
  const seasonSelect = useRef(null);

  useEffect(() => {
    if (!kefinFeatureEnabled('flattenSingleSeasonShows')) return undefined;
    const nextUp = page.querySelector('.nextUpSection .nextUpItems');
    if (!nextUp) return undefined;
    function useNextUpCard() {
      const card = nextUp.querySelector('.card[data-type="Episode"][data-id]');
      setNextUpId(card?.dataset.id || '');
      const label = card?.querySelector('.cardText-first')?.textContent;
      const match = /S(\d+)\s*:\s*E\d+/i.exec(label || '');
      const season = match && seasons.find((entry) => Number(entry.IndexNumber) === Number(match[1]));
      if (!seasonChosen.current && season) setSelectedSeasonId(season.Id);
    }
    const observer = new MutationObserver(useNextUpCard);
    observer.observe(nextUp, { childList: true });
    useNextUpCard();
    return () => observer.disconnect();
  }, [page, seasons]);

  useEffect(() => {
    if (status === 'loading') return;
    if (status === 'ready' && episodes.length) list.parentElement?.removeAttribute('data-state');
    else list.parentElement?.setAttribute('data-state', 'empty');
  }, [episodes, list, status]);

  useEffect(() => {
    // Native item menus request a container refresh after editing or deleting an episode.
    list.refreshItems = () => { setRefresh((value) => value + 1); return Promise.resolve(); };
    return () => { delete list.refreshItems; };
  }, [list]);

  useEffect(() => {
    const root = seasonPicker.current;
    if (!root) return undefined;

    // Jellyfin's legacy select needs parsed custom-element markup for its TV menu handlers.
    const select = dom.element(dropdownStyle === 'Native' ? '<select class="sleekfin-details-season-native"></select>' : '<select is="emby-select" class="sleekfin-details-season-native"></select>');
    select.dataset.sleekfinSelectStyle = dropdownStyle;
    select.setAttribute('aria-label', 'Select season');
    seasons.forEach((season) => select.add(new Option(seasonLabel(season), season.Id)));
    select.value = selectedSeasonId;

    // Jellyfin's action sheet dispatches change directly on the original select.
    const onChange = () => {
      seasonChosen.current = true;
      setSelectedSeasonId(select.value);
    };
    select.addEventListener('change', onChange);
    root.appendChild(select);
    if (dropdownStyle !== 'Native') window.CustomElements?.upgradeSubtree?.(root);
    seasonSelect.current = select;

    return () => {
      select.removeEventListener('change', onChange);
      closeSelectSheet(select);
      root.replaceChildren();
      seasonSelect.current = null;
    };
  }, [mediaItem.Id, dropdownStyle, seasons]);

  useEffect(() => {
    if (seasonSelect.current) seasonSelect.current.value = selectedSeasonId;
  }, [selectedSeasonId]);

  useEffect(() => {
    const seriesId = mediaItem.Id;
    const generation = ++requestGeneration.current;
    if (!seriesId || !selectedSeasonId) {
      setEpisodes([]);
      setStatus('error');
      return undefined;
    }

    setEpisodes([]);
    setStatus('loading');
    client
      .getEpisodes(seriesId, {
        seasonId: selectedSeasonId,
        userId: client.getCurrentUserId(),
        Fields: 'Overview,CanDownload',
        EnableImages: true,
        EnableUserData: true,
      })
      .then((result) => {
        if (generation !== requestGeneration.current) return;
        setEpisodes(result.Items || []);
        setStatus('ready');
      })
      .catch(() => {
        if (generation !== requestGeneration.current) return;
        setEpisodes([]);
        setStatus('error');
      });

    return () => {
      if (generation === requestGeneration.current) {
        requestGeneration.current += 1;
      }
    };
  }, [client, mediaItem, refresh, selectedSeasonId]);

  const visibleEpisodes = useMemo(() => {
    const normalizedQuery = query.trim().toLocaleLowerCase();
    const filtered = episodes.filter(
      (episode) =>
        !normalizedQuery || (episode.Name || '').toLocaleLowerCase().includes(normalizedQuery) || (episode.Overview || '').toLocaleLowerCase().includes(normalizedQuery) || String(episode.IndexNumber || '').includes(normalizedQuery),
    );
    return sortDescending ? filtered.reverse() : filtered;
  }, [episodes, query, sortDescending]);

  useEffect(() => {
    list.dataset.view = view;
    render(
      <Fragment>
        {visibleEpisodes.map((episode) => (
          <EpisodeCard client={client} episode={episode} expanded={view === 'grid' && !compactEpisodeGridCardsEnabled} moreLabel={moreLabel} nextUpLabel={episode.Id === nextUpId ? nextUpLabel : ''} key={episode.Id} />
        ))}
      </Fragment>,
      list,
    );
    if (window.CustomElements && typeof window.CustomElements.upgradeSubtree === 'function') {
      window.CustomElements.upgradeSubtree(list);
    }
  }, [client, compactEpisodeGridCardsEnabled, list, moreLabel, nextUpId, nextUpLabel, view, visibleEpisodes]);

  const subtitle = status === 'loading' ? 'Loading episodes' : status === 'error' ? 'Episodes unavailable' : episodeCount(visibleEpisodes.length);
  const title = <div class="sleekfin-details-season-select" ref={seasonPicker} />;

  return (
    <Fragment>
      <SectionHeading title={title} subtitle={subtitle} />
      <EpisodeControls query={query} setQuery={setQuery} descending={sortDescending} reverse={() => setSortDescending((value) => !value)} view={view} setView={setView}>
        {view === 'grid' && <EpisodeScrollButtons list={list} count={visibleEpisodes.length} />}
      </EpisodeControls>
    </Fragment>
  );
}

function createInlineEpisodes(page, client, mediaItem, seasons, dropdownStyle, compactEpisodeGridCardsEnabled) {
  const wrapper = page.querySelector('.detailPageWrapperContainer');
  const secondary = page.querySelector('.detailPageSecondaryContainer');
  if (!wrapper || !secondary) return null;

  const section = dom.element('<section class="sleekfin-details-episodes"><div class="sleekfin-details-episodes-header"></div></section>');
  const header = section.firstElementChild;
  if (document.documentElement.classList.contains('layout-tv')) header.classList.add('focuscontainer-x');
  const list = document.createElement('div', 'emby-itemscontainer');
  list.classList.add('sleekfin-details-episode-list');
  list.dataset.monitor = 'videoplayback';
  list.dataset.multiselect = 'false';
  section.appendChild(list);
  let destroyed = false;
  let returnEpisode = null;
  const moreLabel = page.querySelector('.btnMoreCommands')?.title || '';
  const nextUpLabel = page.querySelector('.nextUpSection .sectionTitle')?.textContent.trim() || 'Next Up';
  render(<InlineEpisodes client={client} compactEpisodeGridCardsEnabled={compactEpisodeGridCardsEnabled} dropdownStyle={dropdownStyle} list={list} mediaItem={mediaItem} moreLabel={moreLabel} nextUpLabel={nextUpLabel} page={page} seasons={seasons} />, header);
  wrapper.insertBefore(section, secondary);
  window.CustomElements?.upgradeAll?.(section, true);

  function firstControl(root) {
    return root && Array.from(root.querySelectorAll('button:not(:disabled):not([tabindex="-1"]), a[href]:not([tabindex="-1"]), select:not(:disabled):not([tabindex="-1"]), .focusable')).find(dom.isVisible);
  }

  function navigateEpisodes(event) {
    if (event.defaultPrevented || !document.documentElement.classList.contains('layout-tv') || !dom.isVisible(section)) return;
    const key = event.type === 'command' ? event.detail?.command : event.key;
    const down = key === 'ArrowDown' || key === 'down';
    const up = key === 'ArrowUp' || key === 'up';
    const horizontal = key === 'ArrowLeft' || key === 'left' ? -1 : key === 'ArrowRight' || key === 'right' ? 1 : 0;
    const source = event.target;
    const card = source.closest('.sleekfin-details-episode');
    const actions = source.closest('.sleekfin-details-episode-actions');
    let target;
    if (up && secondary.contains(source) && source.closest('.detailVerticalSection') === firstControl(secondary)?.closest('.detailVerticalSection')) {
      target = dom.isVisible(returnEpisode) ? returnEpisode : firstControl(list);
    } else if (down && header.contains(source)) {
      const bounds = list.getBoundingClientRect();
      const visibleCard = Array.from(list.children).find((element) => {
        const rect = element.getBoundingClientRect();
        return rect.right > bounds.left && rect.left < bounds.right;
      });
      target = firstControl(visibleCard?.querySelector('.sleekfin-details-episode-actions'));
    } else if (actions) {
      if (down) target = card.querySelector('.sleekfin-details-episode-action');
      else if (up) target = list.dataset.view === 'list' && card.previousElementSibling ? card.previousElementSibling.querySelector('.sleekfin-details-episode-action') : firstControl(header);
      else if (horizontal) {
        const buttons = Array.from(list.querySelectorAll('.sleekfin-details-episode-actions button:not(:disabled)')).filter(dom.isVisible);
        const direction = getComputedStyle(list).direction === 'rtl' ? -horizontal : horizontal;
        target = buttons[buttons.indexOf(source) + direction] || source;
      }
    } else if (source.matches('.sleekfin-details-episode-action')) {
      if (up) target = firstControl(card.querySelector('.sleekfin-details-episode-actions'));
      else if (down) {
        target = firstControl(list.dataset.view === 'list' && card.nextElementSibling ? card.nextElementSibling.querySelector('.sleekfin-details-episode-actions') : secondary);
        if (target && secondary.contains(target)) returnEpisode = source;
      }
    }
    if (!target) return;
    event.preventDefault();
    event.stopPropagation();
    target.focus();
  }

  wrapper.addEventListener('keydown', navigateEpisodes);
  wrapper.addEventListener('command', navigateEpisodes);

  return {
    destroy() {
      if (destroyed) return;
      destroyed = true;
      wrapper.removeEventListener('keydown', navigateEpisodes);
      wrapper.removeEventListener('command', navigateEpisodes);
      render(null, list);
      render(null, header);
      section.remove();
    },
  };
}

function NativeEpisodeControls({ source, client, mediaItem, compact, preferences }) {
  const { kind, list, section } = source;
  const rows = useRef(null);
  const firstView = useRef(true);
  const [query, setQuery] = useState(preferences.query);
  const [descending, setDescending] = useState(preferences.descending);
  const [view, setView] = useState(preferences.view);
  const [count, setCount] = useState(null);
  const scroller = list.closest('.emby-scroller, [is="emby-scroller"]') || list;
  const desktop = document.documentElement.classList.contains('layout-desktop');
  const provider = kind === 'kefin' && window.cardBuilder;
  const kefinScroller = provider?.getScrollerPosition && provider?.setScrollerPosition && scroller !== list;
  // Both providers calculate the original arrow targets using cards hidden by search.
  const filterActive = Boolean(query.trim());
  const episodeArrows = kind === 'episode' && scroller !== list && desktop && window.matchMedia('(pointer: fine)').matches;
  const scrollButtons = kind === 'kefin' ? kefinScroller && desktop && filterActive : view === 'grid' && (!episodeArrows || filterActive);

  useEffect(() => {
    const browser = createNativeEpisodeRows({ section, list, kind, client, compact, onCount: setCount });
    rows.current = browser;
    return () => { browser.destroy(); rows.current = null; };
  }, [source, client, compact]);

  useEffect(() => {
    rows.current?.apply({ query, descending, view });
    if (!firstView.current || filterActive) {
      if (kefinScroller) provider.setScrollerPosition(scroller, 0, false);
      else if (scroller.scrollToBeginning) scroller.scrollToBeginning();
      else scroller.scrollLeft = 0;
    }
    firstView.current = false;
  }, [source, query, descending, view, scroller, filterActive, kefinScroller, provider]);

  const subtitle = count === null ? 'Loading episodes' : episodeCount(count);
  function changeQuery(value) {
    preferences.query = value;
    setQuery(value);
  }
  function reverse() {
    preferences.descending = !preferences.descending;
    setDescending(preferences.descending);
  }
  function changeView(value) {
    preferences.view = value;
    setView(value);
  }
  return (
    <Fragment>
      {kind === 'season' ? <SectionHeading title={mediaItem.Name || 'Episodes'} subtitle={subtitle} /> : <p class="sleekfin-section-subtitle">{subtitle}</p>}
      <EpisodeControls query={query} setQuery={changeQuery} descending={descending} reverse={reverse} view={view} setView={kind === 'kefin' ? undefined : changeView}>
        {scrollButtons && <EpisodeScrollButtons list={list} count={count} scroller={scroller} provider={kefinScroller ? provider : undefined} query={query} />}
      </EpisodeControls>
    </Fragment>
  );
}

function nativeEpisodeSource(page, mediaItem) {
  const kind = mediaItem.Type === 'Series' ? 'kefin' : mediaItem.Type.toLowerCase();
  let section;
  if (kind === 'season') section = page.querySelector('#listChildrenCollapsible');
  else if (kind === 'episode') section = page.querySelector('.moreFromSeasonSection');
  else section = Array.from(page.querySelectorAll('.series-episodes-mount [data-section-type="series-episodes"]')).find((candidate) => candidate.dataset.sectionId === `series-episodes-${mediaItem.Id}`);
  const list = section?.querySelector('.itemsContainer');
  if (kind === 'kefin' && section && !list?.querySelector(':scope > .card[data-type="Episode"][data-id]:not(.skeleton-card, [data-skeleton])')) return { section, list, kind, pending: true };
  if (!list) return null;
  return { section, list, kind };
}

export function createEpisodes(page, client, mediaItem, initialSeasons, dropdownStyle, compact) {
  const preferences = { query: '', descending: false, view: 'grid' };
  let seasons = initialSeasons;
  let active;
  let waitForProvider = mediaItem.Type === 'Series' && kefinFeatureEnabled('flattenSingleSeasonShows');
  let providerTimer;

  function reconcile() {
    if (!dom.isConnected(page)) return;
    const source = nativeEpisodeSource(page, mediaItem);
    if ((!source || source.pending) && active?.list && !dom.isConnected(active.list)) {
      active.destroy();
      active = null;
    }
    if (source?.pending) {
      // Kefin copies the previous section's attributes to its loading shell.
      if (active?.list !== source.list) {
        source.section.classList.remove('sleekfin-native-episodes');
        delete source.section.dataset.sleekfinEpisodeSource;
      }
    } else if (source && (active?.list !== source.list || !dom.isConnected(active.toolbar))) {
      active?.destroy();
      // A late Kefin load replaces the Series fallback; only its own section remains active.
      window.clearTimeout(providerTimer);
      waitForProvider = false;
      const toolbar = dom.element('<div class="sleekfin-native-episodes-toolbar"></div>');
      if (document.documentElement.classList.contains('layout-tv')) toolbar.classList.add('focuscontainer-x');
      const heading = source.section.querySelector(':scope > .sleekfin-details-section-heading, :scope > .sectionTitleContainer, :scope > .sectionTitle');
      if (source.kind === 'season' || !heading) source.section.prepend(toolbar);
      else if (source.kind === 'kefin' || heading.classList.contains('sleekfin-details-section-heading')) heading.appendChild(toolbar);
      else heading.after(toolbar);
      render(<NativeEpisodeControls source={source} client={client} mediaItem={mediaItem} compact={compact} preferences={preferences} />, toolbar);
      active = { list: source.list, toolbar, destroy() { render(null, toolbar); toolbar.remove(); } };
    } else if (!source && !active && !waitForProvider && mediaItem.Type === 'Series' && seasons.length) {
      active = createInlineEpisodes(page, client, mediaItem, seasons, dropdownStyle, compact);
    }
    page.classList.toggle('sleekfin-details-has-episodes', mediaItem.Type === 'Series' && Boolean(active || source));
  }

  if (waitForProvider) providerTimer = window.setTimeout(() => { waitForProvider = false; reconcile(); }, 3000);
  reconcile();

  return {
    reconcile,
    updateSeasons(nextSeasons) {
      seasons = nextSeasons;
      reconcile();
    },
    destroy() {
      window.clearTimeout(providerTimer);
      active?.destroy();
      page.classList.remove('sleekfin-details-has-episodes');
    },
  };
}
