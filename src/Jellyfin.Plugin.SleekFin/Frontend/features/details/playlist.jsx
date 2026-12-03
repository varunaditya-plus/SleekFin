import { dom, h, item, render, SectionHeading } from '../../shared/runtime.js';

const POSTER_TYPES = new Set(['Movie', 'Series', 'Season', 'BoxSet', 'Book', 'Person']);
const SORT_OPTIONS = { handle: '.listItemImage', delayOnTouchOnly: true, delay: 180, touchStartThreshold: 5 };
const ARTWORK_INDICATORS = ['.listItemIndicators', '.listItemProgressBar'];

function artworkUrl(mediaItem, shape) {
  const options = { maxWidth: shape === 'landscape' ? 800 : 480, quality: 90 };
  const primary = item.imageUrl(mediaItem, 'Primary', options);
  if (shape === 'landscape') {
    if (mediaItem.Type === 'Episode' && primary) return primary;
    return item.imageUrl(mediaItem, 'Thumb', options) || item.imageUrl(mediaItem, 'Backdrop', { ...options, inherit: true }) || primary;
  }
  if (primary) return primary;
  const [id, tag] = [
    [mediaItem.AlbumId, mediaItem.AlbumPrimaryImageTag],
    [mediaItem.SeriesId, mediaItem.SeriesPrimaryImageTag],
    [mediaItem.ParentPrimaryImageItemId, mediaItem.ParentPrimaryImageTag],
  ].find(([id, tag]) => id && tag) || [];
  return item.imageUrl({ Id: id, ImageTags: { Primary: tag } }, 'Primary', options);
}

export function createPlaylist(page, { client, compactEpisodes, onFacts }) {
  const list = page.querySelector('#listChildrenCollapsible #childrenContent > .itemsContainer');
  if (!list) return null;

  const heading = dom.element('<div class="sleekfin-section-heading sleekfin-details-section-heading"></div>');
  const rows = new Map();
  const controls = new Map();
  const previousAfterRefresh = list.afterRefresh;
  let sortable;
  let sortableTv;
  let nativeSortOptions;
  let items = null;
  let overviewRequestItems;
  let requested = false;
  let destroyed = false;

  list.classList.add('sleekfin-details-playlist-items');
  render(<SectionHeading title="Playlist items" contentsOnly />, heading);

  const sortObserver = new MutationObserver(reconcile);
  sortObserver.observe(list, { attributes: true, attributeFilter: ['data-sort-key'] });

  function playRepeatedEntry(event) {
    if (typeof window.apiHelper?.playItem !== 'function') return;
    const row = event.target.closest('.playlist-play-button')?.closest('.listItem[data-playlistitemid]');
    if (row?.parentElement !== list) return;
    const entries = Array.from(list.querySelectorAll(':scope > .listItem[data-playlistitemid]:not(.sortable-fallback)'));
    const index = entries.indexOf(row);
    if (index <= 0 || !entries.slice(0, index).some((entry) => entry.dataset.playlistitemid === row.dataset.playlistitemid)) return;

    // Jellyfin 12 can repeat a media ID, so Kefin's lookup by ID always selects its first occurrence.
    event.preventDefault();
    event.stopPropagation();
    const ids = entries.slice(index, index + 200).map((entry) => entry.dataset.id);
    const options = row.dataset.positionticks ? { startPositionTicks: row.dataset.positionticks } : {};
    window.apiHelper.playItem(ids, options).catch(() => console.warn('[SleekFin] Could not play the selected playlist entry.'));
  }

  list.addEventListener('click', playRepeatedEntry, true);

  async function fetchOverviews() {
    const snapshot = items;
    if (!snapshot || snapshot === overviewRequestItems || page.dataset.kefinPlaylist === 'true' || typeof client?.getItems !== 'function') return;
    const userId = client.getCurrentUserId();
    if (!userId) return;
    overviewRequestItems = snapshot;
    const ids = [...snapshot.values()].filter((entry) => entry.Type === 'Episode' && !entry.Overview).map((entry) => entry.Id);
    if (!ids.length) return;
    const isCurrent = () => !destroyed && items === snapshot && page.contains(list) && page.dataset.kefinPlaylist !== 'true' && client.getCurrentUserId() === userId;
    while (ids.length && isCurrent()) {
      try {
        const result = await client.getItems(userId, {
          Ids: ids.splice(0, 60).join(','), Fields: 'Overview', EnableImages: false, EnableUserData: false, EnableTotalRecordCount: false,
        });
        if (!isCurrent()) return;
        // Merge only the missing field into the latest DTO, which may have received user data since the request began.
        for (const { Id, Overview } of result.Items || []) {
          const entry = snapshot.get(Id);
          if (entry && Overview && !entry.Overview) snapshot.set(Id, { ...entry, Overview });
        }
      } catch { /* Jellyfin's original rows remain usable without episode overviews. */ }
    }
    if (isCurrent()) reconcile();
  }

  function applyItems(result) {
    const entries = result?.Items ?? result;
    if (!Array.isArray(entries)) return;
    items = new Map(entries.map((entry) => [entry.Id, entry]));
    const runTimeTicks = entries.reduce((total, entry) => total + (entry.RunTimeTicks || 0), 0);
    onFacts(entries.length, runTimeTicks);
    reconcile();
  }

  function afterRefresh(result) {
    const value = previousAfterRefresh?.call(this, result);
    if (!destroyed) applyItems(result);
    return value;
  }

  function updateIndicators({ Data }) {
    if (!items || !dom.isVisible(list) || typeof list.getItemsHtml !== 'function') return;
    for (const userData of Data?.UserDataList ?? []) {
      const mediaItem = items.get(userData.ItemId);
      if (!mediaItem) continue;
      const updated = { ...mediaItem, UserData: { ...mediaItem.UserData, ...userData } };
      const source = dom.element(list.getItemsHtml([updated]));
      if (!source) continue;
      items.set(mediaItem.Id, updated);

      // Jellyfin's card updater does not handle native list artwork. Use the playlist renderer's indicators without refreshing Kefin's rows.
      const sourceArtwork = source.querySelector(':scope > .listItemImage');
      for (const row of rows.keys()) {
        if (row.dataset.id !== mediaItem.Id || row.parentElement !== list) continue;
        const artwork = row.querySelector(':scope > .listItemImage');
        if (artwork && sourceArtwork) ARTWORK_INDICATORS.forEach((selector) => {
          const current = artwork.querySelector(`:scope > ${selector}`);
          const next = sourceArtwork.querySelector(`:scope > ${selector}`);
          if (current?.outerHTML === next?.outerHTML) return;
          if (current && next) current.replaceWith(next.cloneNode(true));
          else if (current) current.remove();
          else if (next) artwork.appendChild(next.cloneNode(true));
        });
        if (source.dataset.positionticks) row.dataset.positionticks = source.dataset.positionticks;
        else delete row.dataset.positionticks;
      }
    }
  }

  function restoreRow(row, record) {
    record.artwork?.remove();
    record.position.remove();
    record.titleLink?.replaceWith(...record.titleLink.childNodes);
    record.title?.classList.remove('sleekfin-details-playlist-title-line');
    record.stopOverview?.();
    record.overview?.remove();
    delete row.dataset.sleekfinPlaylistShape;
  }

  function restoreSortOptions() {
    if (list.sortable === sortable && nativeSortOptions) Object.entries(nativeSortOptions).forEach(([name, value]) => sortable.option(name, value));
  }

  function reconcile() {
    if (!page.contains(list)) return;
    fetchOverviews();
    const tv = document.documentElement.classList.contains('layout-tv');
    if (list.sortable !== sortable || tv !== sortableTv) {
      restoreSortOptions();
      sortable = list.sortable;
      sortableTv = tv;
      const editable = typeof sortable?.option === 'function' && !tv;
      nativeSortOptions = editable ? Object.fromEntries([...Object.keys(SORT_OPTIONS), 'disabled'].map((name) => [name, sortable.option(name)])) : null;
      if (editable) Object.entries(SORT_OPTIONS).forEach(([name, value]) => sortable.option(name, value));
    }
    const sorted = list.hasAttribute('data-sort-key') && list.dataset.sortKey !== 'default';
    if (nativeSortOptions) {
      const disabled = sorted || nativeSortOptions.disabled;
      if (sortable.option('disabled') !== disabled) sortable.option('disabled', disabled);
    }
    list.classList.toggle('sleekfin-details-playlist-editable', Boolean(nativeSortOptions && !sorted));
    list.classList.toggle('sleekfin-details-playlist-compact', compactEpisodes);
    const entries = list.querySelectorAll(':scope > .listItem:not(.sortable-fallback)');
    if (entries.length) {
      if (heading.nextElementSibling !== list) list.before(heading);
    } else heading.remove();

    // Restored pages can already have rows before the native refresh callback is attached.
    if (entries.length && !items && !requested && typeof list.fetchData === 'function') {
      requested = true;
      list.fetchData().then((result) => { if (!destroyed && !items) applyItems(result); })
        .catch(() => { /* Jellyfin's own thumbnails are still available. */ });
    }

    rows.forEach((record, row) => {
      if (list.contains(row)) return;
      restoreRow(row, record);
      rows.delete(row);
    });
    entries.forEach((row) => {
      const episode = row.dataset.type === 'Episode';
      const mediaItem = items?.get(row.dataset.id);
      let record = rows.get(row);
      if (!record) {
        const shape = POSTER_TYPES.has(row.dataset.type) ? 'poster' : episode || row.dataset.mediatype === 'Video' ? 'landscape' : 'square';
        row.dataset.sleekfinPlaylistShape = shape;
        const position = dom.element('<span class="sleekfin-details-playlist-position sleekfin-details-episode-number sleekfin-control-3d"></span>');
        row.appendChild(position);
        const body = row.querySelector(':scope > .listItemBody');
        const lines = body?.querySelectorAll(':scope > .listItemBodyText');
        const title = episode ? lines?.[lines.length - 1] : lines?.[0];
        title?.classList.add('sleekfin-details-playlist-title-line');
        const label = title?.querySelector(':scope > bdi');
        let titleLink;
        if (label && row.tagName !== 'BUTTON') {
          titleLink = dom.element('<a class="sleekfin-details-playlist-title itemAction" data-action="link"></a>');
          const { id, serverid } = row.dataset;
          titleLink.href = `#/details?id=${encodeURIComponent(id)}&serverId=${encodeURIComponent(serverid)}`;
          label.before(titleLink);
          titleLink.appendChild(label);
        }
        record = { shape, position, body, title, titleLink };
        rows.set(row, record);
      }
      if (episode && record.body && mediaItem?.Overview && page.dataset.kefinPlaylist !== 'true') {
        if (!record.overview) {
          record.overview = dom.element('<div class="sleekfin-details-episode-overview sleekfin-details-playlist-overview itemAction" data-action="none"></div>');
          record.body.appendChild(record.overview);
        }
        if (record.overview.textContent !== mediaItem.Overview) record.overview.textContent = mediaItem.Overview;
        if (!compactEpisodes && !tv) record.stopOverview ||= dom.expandableText(record.overview);
        else if (record.stopOverview) {
          record.stopOverview();
          record.stopOverview = null;
        }
      } else if (record.overview) {
        record.stopOverview?.();
        record.stopOverview = null;
        record.overview.remove();
        record.overview = null;
      }
      if (!mediaItem || record.mediaItem === mediaItem) return;
      record.mediaItem = mediaItem;
      const image = row.querySelector(':scope > .listItemImage');
      const url = image && artworkUrl(mediaItem, record.shape);
      if (!url) {
        record.artwork?.remove();
        record.artwork = null;
        return;
      }
      if (!record.artwork) {
        const artwork = dom.element('<img class="sleekfin-details-playlist-artwork" loading="lazy" decoding="async" alt="" draggable="false">');
        artwork.onerror = () => { artwork.hidden = true; };
        image.prepend(artwork);
        record.artwork = artwork;
      }
      if (record.artwork.getAttribute('src') !== url) {
        record.artwork.hidden = false;
        record.artwork.src = url;
      }
    });

    controls.forEach((classes, button) => {
      if (list.contains(button)) return;
      button.classList.remove(...classes);
      controls.delete(button);
    });
    list.querySelectorAll(':scope > .listItem > .listViewUserDataButtons > :is(.listItemButton, .playlist-play-button)').forEach((button) => {
      if (controls.has(button)) return;
      const classes = ['sleekfin-icon-button', 'sleekfin-control-3d'].filter((name) => !button.classList.contains(name));
      button.classList.add(...classes);
      controls.set(button, classes);
    });
  }

  list.afterRefresh = afterRefresh;
  const stopIndicators = client?.subscribe?.(['UserDataChanged'], updateIndicators);
  return {
    reconcile,
    update(compact) {
      if (compactEpisodes === compact) return;
      compactEpisodes = compact;
      reconcile();
    },
    destroy() {
      sortObserver.disconnect();
      stopIndicators?.();
      list.removeEventListener('click', playRepeatedEntry, true);
      destroyed = true;
      if (list.afterRefresh === afterRefresh) list.afterRefresh = previousAfterRefresh;
      restoreSortOptions();
      list.classList.remove('sleekfin-details-playlist-items', 'sleekfin-details-playlist-editable', 'sleekfin-details-playlist-compact');
      render(null, heading);
      heading.remove();
      rows.forEach((record, row) => restoreRow(row, record));
      controls.forEach((classes, button) => button.classList.remove(...classes));
    },
  };
}
