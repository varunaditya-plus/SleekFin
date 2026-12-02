import { Fragment, h, Icon, IconButton, item, dom, render, SectionHeading, useEffect, useMemo, useRef, useState } from '../../shared/runtime.js';
import { kefinFeatureEnabled } from '../../shared/kefin.js';
import { createDropdown } from './dropdown.js';

function downloadEpisode(client, episode) {
  const link = document.createElement('a');
  link.href = client.getItemDownloadUrl(episode.Id);
  link.download = '';
  document.body.appendChild(link);
  link.click();
  link.remove();
}

export function EpisodeCard({ client, episode, expanded, moreLabel, nextUpLabel, playlistControls }) {
  const playlist = Boolean(playlistControls);
  const tv = document.documentElement.classList.contains('layout-tv');
  const score = Number(episode.CommunityRating || 0);
  const userData = episode.UserData || {};
  const progress = Math.max(0, Math.min(100, Number(userData.PlayedPercentage || 0)));
  const imageUrl = item.imageUrl(episode, 'Primary', { maxWidth: 840, quality: 90 });
  const action = item.actionAttributes(episode, playlist ? 'playallfromhere' : undefined);
  const playbackAction = action['data-action'];
  const title = playlist ? item.episodeTitle(episode) : episode.Name || '';
  const seriesLogo = playlist && episode.SeriesId && episode.ParentLogoItemId === episode.SeriesId ? item.imageUrl({ Id: episode.SeriesId, ImageTags: { Logo: episode.ParentLogoImageTag } }, 'Logo', { maxWidth: 192 }) : '';
  const userControls = useRef(null);
  const overview = useRef(null);
  delete action.class;
  delete action['data-action'];

  useEffect(() => {
    const holder = userControls.current;
    if (playlistControls && holder) {
      holder.appendChild(playlistControls);
      return () => playlistControls.remove();
    }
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
  }, [episode, playlistControls]);

  // Compact and list cards overlay the description on artwork, which leaves no room to expand it.
  useEffect(() => (expanded && !tv && overview.current ? dom.expandableText(overview.current) : undefined), [expanded, tv]);

  const number = (playlist || episode.IndexNumber != null) && (
    <span class={`sleekfin-details-episode-number sleekfin-control-3d${playlist ? ' sleekfin-details-playlist-position' : ''}`}>{playlist ? '' : `E${episode.IndexNumber}`}</span>
  );
  const copy = (
    <span class="sleekfin-details-episode-copy">
      {playlist && episode.SeriesName && <span class="sleekfin-details-episode-series">
        {seriesLogo && <img src={seriesLogo} alt={episode.SeriesName} draggable={false} key={seriesLogo} onError={(event) => { event.currentTarget.hidden = true; }} />}
        <span>{episode.SeriesName}</span>
      </span>}
      <span class="sleekfin-details-episode-heading">
        {!playlist && !expanded && number}
        {playlist ? <a class="sleekfin-details-episode-title sleekfin-details-playlist-title cardText itemAction" data-action="link" href={`#/details?id=${encodeURIComponent(episode.Id)}&serverId=${encodeURIComponent(action['data-serverid'] || '')}`}>{title}</a> : <span class="sleekfin-details-episode-title cardText">{title}</span>}
      </span>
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
    <article {...(playlist ? {} : action)} class={`sleekfin-details-episode card card-withuserdata${expanded ? ' sleekfin-details-episode-expanded' : ''}`}>
      <div class="cardBox cardScalable">
        <button data-action={playbackAction} type="button" class="sleekfin-details-episode-action cardImageContainer itemAction">
          {imageUrl && <img src={imageUrl} draggable={playlist ? false : undefined} />}
          {!expanded && <span class="sleekfin-details-episode-shade" />}
          <span class="innerCardFooter">
            {progress > 0 && progress < 100 && <span class="itemProgressBar"><span class="itemProgressBarForeground" style={{ width: `${progress}%` }} /></span>}
          </span>
          {(expanded || playlist) && number}
          {!expanded && !playlist && copy}
        </button>
        {playlist && !expanded && copy}
        <div class="sleekfin-details-episode-actions">
          {playlist ? <div ref={userControls} /> : (
            <>
              {episode.UserData && <span ref={userControls} />}
              {episode.CanDownload && typeof client.getItemDownloadUrl === 'function' && (
                <IconButton class="sleekfin-details-episode-download" icon="download" label="Download" raised strokeWidth={1.75} onClick={() => downloadEpisode(client, episode)} />
              )}
              <button type="button" class="sleekfin-icon-button sleekfin-control-3d itemAction" data-action="link" title="Episode details"><span class="material-icons info_outline" aria-hidden="true" /></button>
              <button type="button" class="sleekfin-icon-button sleekfin-control-3d itemAction" data-action="menu" title={moreLabel}><span class="material-icons more_vert" /></button>
            </>
          )}
        </div>
      </div>
      {expanded && (playlist ? <div class="sleekfin-details-episode-text">{copy}</div> : <button data-action={playbackAction} type="button" tabIndex={tv ? -1 : undefined} class="sleekfin-details-episode-text itemAction">{copy}</button>)}
    </article>
  );
}

function seasonLabel(season) {
  return season.Name || `Season ${season.IndexNumber || ''}`;
}

function Episodes({ client, compactEpisodeGridCardsEnabled, dropdownStyle: configuredDropdownStyle, list, mediaItem, moreLabel, nextUpLabel, seasons }) {
  const dropdownStyle = configuredDropdownStyle === 'Native' && document.documentElement.classList.contains('layout-tv') ? 'Jellyfin' : configuredDropdownStyle;
  const seasonPickerEnabled = dropdownStyle === 'SleekFin';
  const firstSeason = useMemo(() => seasons.filter((season) => Number(season.IndexNumber) > 0)[0] || seasons[0] || null, [seasons]);
  const [episodes, setEpisodes] = useState([]);
  const [nextUpId, setNextUpId] = useState('');
  const [query, setQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [selectedSeasonId, setSelectedSeasonId] = useState(firstSeason?.Id || '');
  const [sortDescending, setSortDescending] = useState(false);
  const [status, setStatus] = useState(firstSeason ? 'loading' : 'error');
  const [view, setView] = useState('grid');
  const [refresh, setRefresh] = useState(0);
  const [rowScroll, setRowScroll] = useState({ overflow: false, previous: false, next: false });
  const requestGeneration = useRef(0);
  const seasonChosen = useRef(false);
  const searchInput = useRef(null);
  const seasonSelect = useRef(null);
  const seasonDropdown = useRef(null);
  const jellyfinSeasonSelect = useRef(null);
  const selectedSeasonIndex = Math.max(0, seasons.map((season) => String(season.Id)).indexOf(String(selectedSeasonId)));
  const selectedSeason = seasons[selectedSeasonIndex];
  const selectedSeasonLabel = selectedSeason ? seasonLabel(selectedSeason) : 'Seasons';

  function chooseSeason(id) {
    seasonChosen.current = true;
    setSelectedSeasonId(id);
  }
  
  useEffect(() => {
    if (mediaItem.Type !== 'Series' || !kefinFeatureEnabled('flattenSingleSeasonShows')) return undefined;
    let active = true;
    client.getNextUpEpisodes({ SeriesId: mediaItem.Id, UserId: client.getCurrentUserId(), Limit: 1 })
      .then(({ Items }) => {
        const next = Items?.[0];
        if (!active || !next) return;
        setNextUpId(next.Id);
        if (!seasonChosen.current && seasons.some(({ Id }) => Id === next.SeasonId)) setSelectedSeasonId(next.SeasonId);
      })
      .catch(() => { /* The first season stays available if Next Up cannot load. */ });
    return () => { active = false; };
  }, [client, mediaItem.Id, seasons]);

  useEffect(() => {
    if (status !== 'loading') list.parentElement?.setAttribute('data-state', status === 'ready' && episodes.length ? 'ready' : 'empty');
  }, [episodes, list, status]);

  useEffect(() => {
    // Native item menus request a container refresh after editing or deleting an episode.
    list.refreshItems = () => { setRefresh((value) => value + 1); return Promise.resolve(); };
    return () => { delete list.refreshItems; };
  }, [list]);

  useEffect(() => {
    const input = searchInput.current;
    if (!searchOpen || !input) return undefined;
    input.focus();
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

  useEffect(() => {
    const root = seasonSelect.current;
    if (dropdownStyle === 'Jellyfin' && root) {
      // Jellyfin's legacy select needs parsed custom-element markup for its TV menu handlers.
      const select = dom.element('<select is="emby-select" class="emby-select sleekfin-details-season-native"></select>');
      seasons.forEach((season) => {
        const option = document.createElement('option');
        option.value = season.Id;
        option.textContent = seasonLabel(season);
        select.appendChild(option);
      });

      select.value = selectedSeasonId;
      select.addEventListener('change', () => chooseSeason(select.value));
      root.appendChild(select);
      window.CustomElements?.upgradeSubtree?.(root);
      jellyfinSeasonSelect.current = select;

      return () => {
        root.replaceChildren();
        jellyfinSeasonSelect.current = null;
      };
    }
    if (!seasonPickerEnabled) return undefined;
    const trigger = root?.querySelector('.sleekfin-details-season-trigger');
    if (!root || !trigger) return undefined;
    const dropdown = createDropdown({
      root,
      trigger,
      options: seasons.map((season) => ({ value: season.Id, label: seasonLabel(season) })),
      value: selectedSeasonId,
      onSelect: (option) => chooseSeason(option.value),
    });
    seasonDropdown.current = dropdown;
    return () => {
      dropdown.destroy();
      if (seasonDropdown.current === dropdown) seasonDropdown.current = null;
    };
  }, [mediaItem.Id, dropdownStyle, seasons]);

  useEffect(() => {
    if (jellyfinSeasonSelect.current) jellyfinSeasonSelect.current.value = selectedSeasonId;
    seasonDropdown.current?.update(
      seasons.map((season) => ({ value: season.Id, label: seasonLabel(season) })),
      selectedSeasonId,
    );
  }, [seasonPickerEnabled, seasons, selectedSeasonId]);

  useEffect(() => {
    const seriesId = mediaItem.Type === 'Series' ? mediaItem.Id : mediaItem.SeriesId;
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

    function updateScroll() {
      const limit = Math.max(0, list.scrollWidth - list.clientWidth);
      const position = Math.abs(list.scrollLeft);
      const next = { overflow: view === 'grid' && limit > 1, previous: position > 1, next: position < limit - 1 };
      setRowScroll((current) => current.overflow === next.overflow && current.previous === next.previous && current.next === next.next ? current : next);
    }

    updateScroll();
    list.addEventListener('scroll', updateScroll, { passive: true });
    const resizeObserver = typeof window.ResizeObserver === 'function' ? new window.ResizeObserver(updateScroll) : null;
    resizeObserver?.observe(list);
    if (!resizeObserver) window.addEventListener('resize', updateScroll);
    return () => {
      list.removeEventListener('scroll', updateScroll);
      resizeObserver?.disconnect();
      if (!resizeObserver) window.removeEventListener('resize', updateScroll);
    };
  }, [client, compactEpisodeGridCardsEnabled, list, moreLabel, nextUpId, nextUpLabel, view, visibleEpisodes]);

  const subtitle = status === 'loading' ? 'Loading episodes' : status === 'error' ? 'Episodes unavailable' : `${visibleEpisodes.length}${visibleEpisodes.length === 1 ? ' episode' : ' episodes'}`;
  const scrollButtonClass = `emby-scrollbuttons-button paper-icon-button-light${document.documentElement.classList.contains('layout-tv') || document.body?.classList.contains('layout-tv') ? ' show-focus' : ''}`;

  let title;
  if (mediaItem.Type === 'Series') {
    title = seasonPickerEnabled ? (
      <span class="sleekfin-details-season-select" ref={seasonSelect}>
        <button aria-label="Select season" class="sleekfin-details-season-trigger" disabled={!seasons.length} type="button">
          {selectedSeasonLabel}
        </button>
      </span>
    ) : (
      <span class="sleekfin-details-season-select" ref={seasonSelect} data-dropdown-style={dropdownStyle}>
        {dropdownStyle === 'Native' && <select class="sleekfin-details-season-native" value={selectedSeasonId} onChange={(event) => chooseSeason(event.currentTarget.value)}>
          {seasons.map((season) => (
            <option value={season.Id} key={season.Id}>
              {seasonLabel(season)}
            </option>
          ))}
        </select>}
      </span>
    );
  } else {
    const currentSeason = seasons[0];
    title = <h2 class="sleekfin-details-season-title">{mediaItem.Type === 'Episode' ? `More from ${currentSeason?.Name || 'this season'}` : currentSeason?.Name || 'Episodes'}</h2>;
  }

  function toggleSearch() {
    setSearchOpen((open) => {
      if (open) {
        setQuery('');
        searchInput.current?.previousElementSibling?.focus();
      }
      return !open;
    });
  }

  function scrollEpisodes(direction) {
    const first = list.firstElementChild;
    if (!first || view !== 'grid') return;
    const stride = first.nextElementSibling ? Math.abs(first.nextElementSibling.offsetLeft - first.offsetLeft) : first.offsetWidth;
    if (!stride) return;
    const step = Math.max(1, Math.floor(list.clientWidth / stride));
    const index = Math.round(Math.abs(list.scrollLeft) / stride) + direction * step;
    const position = Math.min(Math.max(0, index * stride), list.scrollWidth - list.clientWidth);
    const left = window.getComputedStyle(list).direction === 'rtl' ? -position : position;
    if (typeof list.scrollTo === 'function') list.scrollTo({ left, behavior: 'smooth' });
    else list.scrollLeft = left;
  }

  return (
    <Fragment>
      <SectionHeading title={title} subtitle={subtitle} />
      <div class="sleekfin-details-episode-controls">
        <div class={`sleekfin-details-search sleekfin-control-3d${searchOpen ? ' sleekfin-details-search-open' : ''}`}>
          <IconButton icon="search" label="Search episodes" onClick={toggleSearch} />
          <input ref={searchInput} type="search" placeholder="Search episodes" value={query} disabled={!searchOpen} onInput={(event) => setQuery(event.currentTarget.value)} />
        </div>
        <IconButton class="sleekfin-details-control" icon={sortDescending ? 'arrowUpAz' : 'arrowDownAz'} label="Reverse episode order" raised data-active={sortDescending ? 'true' : 'false'} onClick={() => setSortDescending((descending) => !descending)} />
        <span class="sleekfin-details-view-controls sleekfin-control-3d">
          <IconButton class="sleekfin-details-control" icon="grid" label="Grid view" data-view="grid" data-active={view === 'grid' ? 'true' : 'false'} onClick={() => setView('grid')} />
          <IconButton class="sleekfin-details-control" icon="list" label="List view" data-view="list" data-active={view === 'list' ? 'true' : 'false'} onClick={() => setView('list')} />
        </span>
        {view === 'grid' && rowScroll.overflow && (
          <span class="sleekfin-details-episode-scroll-buttons">
            <button type="button" class={scrollButtonClass} title="Previous episodes" disabled={!rowScroll.previous} onClick={() => scrollEpisodes(-1)}>
              <span class="material-icons chevron_left" aria-hidden="true" />
            </button>
            <button type="button" class={scrollButtonClass} title="Next episodes" disabled={!rowScroll.next} onClick={() => scrollEpisodes(1)}>
              <span class="material-icons chevron_right" aria-hidden="true" />
            </button>
          </span>
        )}
      </div>
    </Fragment>
  );
}

export function createEpisodes(page, mediaItem, seasons, dropdownStyle, compactEpisodeGridCardsEnabled) {
  const client = window.ApiClient;
  const wrapper = page.querySelector('.detailPageWrapperContainer');
  const secondary = page.querySelector('.detailPageSecondaryContainer');
  if (!client || !wrapper || !secondary) return null;

  const section = dom.element('<section class="sleekfin-details-episodes" data-state="loading"><div class="sleekfin-details-episodes-header"></div></section>');
  const header = section.firstElementChild;
  if (document.documentElement.classList.contains('layout-tv')) header.classList.add('focuscontainer-x');
  const list = document.createElement('div', 'emby-itemscontainer');
  list.classList.add('sleekfin-details-episode-list');
  list.dataset.monitor = 'videoplayback';
  list.dataset.multiselect = 'false';
  list.dataset.view = 'grid';
  section.appendChild(list);
  let destroyed = false;
  let returnEpisode = null;
  const moreLabel = page.querySelector('.btnMoreCommands')?.title || '';
  const nextUpLabel = page.querySelector('.nextUpSection .sectionTitle')?.textContent.trim() || 'Next Up';
  render(<Episodes client={client} compactEpisodeGridCardsEnabled={compactEpisodeGridCardsEnabled} dropdownStyle={dropdownStyle} list={list} mediaItem={mediaItem} moreLabel={moreLabel} nextUpLabel={nextUpLabel} seasons={seasons} />, header);
  wrapper.insertBefore(section, secondary);
  window.CustomElements?.upgradeAll?.(section, true);
  page.classList.add('sleekfin-details-has-episodes');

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
      page.classList.remove('sleekfin-details-has-episodes');
    },
  };
}
