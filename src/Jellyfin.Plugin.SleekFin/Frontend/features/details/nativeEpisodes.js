import { element, expandableText, isConnected } from '../../shared/dom.js';
import { canDownload, formatRuntime } from '../../shared/item.js';

const OVERVIEW_SELECTOR = '.listItemBody .listItem-overview, .cardOverview, .card-overview, [data-overview]';
const SEARCH_RESULT_CLASS = 'sleekfin-episode-search-result';

function nativeEpisodeNumber(title) {
  return title.match(/^(?:S\d+\s*:\s*E|E)?(\d+)(?:-E?\d+)?(?:\.\s+|\s+[-–—]\s+|$)/i)?.[1];
}

function updateSeasonEpisodeStatus(row, userData) {
  if (Number(userData.PlaybackPositionTicks) > 0) row.dataset.positionticks = userData.PlaybackPositionTicks;
  else delete row.dataset.positionticks;

  const image = row.querySelector('.listItemImage');
  if (!image) return;
  const percent = Number(userData.PlayedPercentage);
  const progress = image.querySelector(':scope > .listItemProgressBar');
  if (percent > 0 && percent < 100) {
    const bar = progress || element('<div class="itemProgressBar listItemProgressBar"><div class="itemProgressBarForeground"></div></div>');
    bar.querySelector('.itemProgressBarForeground').style.width = `${percent}%`;
    if (!progress) image.appendChild(bar);
  } else progress?.remove();

  const indicators = image.querySelector(':scope > .listItemIndicators');
  const played = indicators?.querySelector(':scope > .playedIndicator');
  if (userData.Played || percent >= 100) {
    if (!played && !indicators?.querySelector('.countIndicator')) {
      const holder = indicators || element('<div class="indicators listItemIndicators"></div>');
      holder.appendChild(element('<div class="playedIndicator indicator"><span class="material-icons indicatorIcon check" aria-hidden="true"></span></div>'));
      if (!indicators) image.appendChild(holder);
    }
  } else if (played) {
    played.remove();
    if (!indicators.childElementCount) indicators.remove();
  }
}

export function createNativeEpisodeRows({ section, list, kind, client, compact, onCount }) {
  const rows = new Map();
  const selector = kind === 'season' ? '.listItem[data-type="Episode"][data-id]' : '.card[data-type="Episode"][data-id]';
  const titleSelector = kind === 'kefin' ? '.cardText-secondary a[data-type="Episode"], .cardText-secondary bdi' : '.listItemBody .listItemBodyText:not(.secondary), .cardText-first';
  const detailPage = section.closest('#itemDetailPage');
  const tv = document.documentElement.classList.contains('layout-tv');
  let settings = { query: '', descending: false, view: 'grid' };
  const episodes = new Map();
  const requestedIds = new Set();
  let naturalOrder;
  let visibleCount;
  let destroyed = false;
  let frame = 0;

  section.classList.add('sleekfin-native-episodes');
  section.dataset.sleekfinEpisodeSource = kind;
  list.classList.add('sleekfin-native-episodes-list');
  if (compact) list.dataset.sleekfinEpisodeCompact = 'true';

  async function fetchMetadata(entries, search) {
    const stockCards = kind === 'episode';
    if ((!stockCards && (kind !== 'kefin' || !search)) || typeof client?.getItems !== 'function') return;
    const userId = client.getCurrentUserId?.();
    if (!userId) return;
    const ids = [];
    for (const row of entries) {
      const { id } = row.dataset;
      if (!id || requestedIds.has(id) || (!stockCards && row.querySelector(OVERVIEW_SELECTOR))) continue;
      requestedIds.add(id);
      ids.push(id);
    }
    const isCurrent = () => !destroyed && isConnected(list) && section.contains(list) && client.getCurrentUserId() === userId;
    while (ids.length && isCurrent()) {
      try {
        const { Items } = await client.getItems(userId, {
          Ids: ids.splice(0, 60).join(','), Fields: stockCards ? 'Overview,CanDownload' : 'Overview', EnableImages: false, EnableUserData: false, EnableTotalRecordCount: false,
        });
        if (!isCurrent()) return;
        (Items || []).forEach((episode) => episodes.set(episode.Id, episode));
        schedule();
      } catch { /* Episode titles and numbers remain searchable if supplemental metadata is unavailable. */ }
    }
  }

  function reorderEpisodes(entries, descending) {
    if (!descending && !naturalOrder) return;
    const original = naturalOrder?.filter((row) => entries.has(row)) || [];
    const known = new Set(original);
    entries.forEach((row) => { if (!known.has(row)) original.push(row); });
    naturalOrder = descending ? original : null;
    const ordered = descending ? original.slice().reverse() : original;
    const focused = document.activeElement;
    let next = entries.values().next().value;
    for (const row of ordered) {
      if (row !== next) list.insertBefore(row, next || null);
      next = row.nextElementSibling;
      while (next && !entries.has(next)) next = next.nextElementSibling;
    }
    if (focused && list.contains(focused) && document.activeElement !== focused) focused.focus({ preventScroll: true });
  }

  function updateOverview(row, record, episode, box, view) {
    if (record.overview && !row.contains(record.overview)) {
      record.stopExpansion?.();
      record.overview = null;
      record.stopExpansion = null;
      record.addedOverview = false;
    }
    if (!record.overview) {
      record.overview = row.querySelector(OVERVIEW_SELECTOR);
      if (!record.overview && kind === 'episode' && episode?.Overview && box !== row) {
        record.overview = element('<div class="itemAction" data-action="none"></div>');
        record.overview.textContent = episode.Overview;
        record.addedOverview = true;
        box.appendChild(record.overview);
      }
      record.overview?.classList.add('sleekfin-native-episode-overview');
    }
    if (!record.overview || kind === 'kefin' || tv) return;
    if (view === 'grid' && !compact) record.stopExpansion ||= expandableText(record.overview);
    else if (record.stopExpansion) {
      record.stopExpansion();
      record.stopExpansion = null;
    }
  }

  function updateEpisodeFacts(row, record, episode, box) {
    if (kind !== 'episode' || box === row || !episode) return;
    if (row.querySelector('.listItemMediaInfo:not(:empty), .mediaInfoItem')) {
      record.facts?.remove();
      record.facts = null;
      return;
    }
    if (box.contains(record.facts)) return;
    const runtime = formatRuntime(episode.RunTimeTicks);
    const rating = Number.isFinite(episode.CommunityRating) && episode.CommunityRating > 0 ? episode.CommunityRating.toFixed(1) : '';
    if (!runtime && !rating) return;
    const facts = element(`<span class="sleekfin-details-episode-footer sleekfin-native-episode-facts">
      ${runtime ? `<span><span class="material-icons play_arrow" aria-hidden="true"></span>${runtime}</span>` : ''}
      ${rating ? `<span class="sleekfin-details-episode-score"><span class="material-icons star" aria-hidden="true"></span>${rating}</span>` : ''}
    </span>`);
    box.appendChild(facts);
    record.facts = facts;
  }

  function reuseArtwork(row, record) {
    if (kind === 'kefin' || tv || row.tagName === 'BUTTON') return;
    const hasDetails = kind === 'season'
      ? row.querySelector('.listItemButton.itemAction[data-action="link"]') || (row.dataset.action === 'link' && row.querySelector('.listItemBody.itemAction'))
      : row.querySelector('.cardText-first a.itemAction[data-action="link"]');
    if (!hasDetails) return;
    const artworkSelector = kind === 'season'
      ? '.listItemImage.itemAction:is([data-action="link"], :not([data-action]))'
      : ':is(.cardImageContainer, .cardOverlayContainer).itemAction[data-action="link"]';
    row.querySelectorAll(artworkSelector).forEach((artwork) => {
      (record.artwork ||= new Map()).set(artwork, artwork.getAttribute('data-action'));
      artwork.dataset.action = 'resume';
    });
  }

  function addMissingControls(row, record, episode, box) {
    if (kind !== 'episode' || tv || row.tagName === 'BUTTON') return;
    const holder = row.querySelector('.cardOverlayButton-br:not(button)') || box;
    if (row.querySelector('button.itemAction[data-action="menu"]:not(.sleekfin-native-episode-more)')) {
      record.more?.remove();
      record.more = null;
    } else if (!record.more || !row.contains(record.more)) {
      const more = element('<button is="paper-icon-button-light" type="button" class="sleekfin-native-episode-more sleekfin-icon-button sleekfin-control-3d itemAction" data-action="menu"><span class="material-icons more_vert"></span></button>');
      more.title = detailPage?.querySelector('.btnMoreCommands')?.title || 'More';
      holder.appendChild(more);
      window.CustomElements?.upgradeSubtree?.(holder);
      record.more = more;
    }
    if ((record.download && row.contains(record.download)) || !episode || !canDownload(episode) || typeof client.getItemDownloadUrl !== 'function') return;
    const href = client.getItemDownloadUrl(episode.Id);
    if (!/^https?:\/\//i.test(href)) return;
    const link = element('<a class="sleekfin-native-episode-download sleekfin-icon-button sleekfin-control-3d itemAction" data-action="none" title="Download" download><span class="material-icons file_download"></span></a>');
    link.href = href;
    holder.appendChild(link);
    record.download = link;
  }

  function restoreRow(row, record) {
    record.stopExpansion?.();
    if (record.addedOverview) record.overview?.remove();
    else record.overview?.classList.remove('sleekfin-native-episode-overview');
    record.facts?.remove();
    record.download?.remove();
    record.more?.remove();
    record.artwork?.forEach((action, artwork) => {
      if (artwork.dataset.action !== 'resume') return;
      if (action === null) delete artwork.dataset.action;
      else artwork.dataset.action = action;
    });
    row.classList.remove('sleekfin-native-episode', SEARCH_RESULT_CLASS);
    delete row.dataset.sleekfinEpisodeNumber;
    delete row.dataset.sleekfinEpisodeFiltered;
  }

  function reconcile() {
    if (destroyed || !isConnected(list) || !section.contains(list) || detailPage?.classList.contains('hide')) return;
    const { query, descending, view } = settings;
    const normalized = query.trim().toLocaleLowerCase();
    const entries = new Set(Array.from(list.children).filter((row) => row.matches(selector) && !row.matches('[data-skeleton], .skeleton-card')));
    list.dataset.sleekfinEpisodeView = view;
    list.toggleAttribute('data-sleekfin-episode-search', Boolean(normalized));
    fetchMetadata(entries, normalized);
    for (const [row, record] of rows) {
      if (entries.has(row)) continue;
      restoreRow(row, record);
      rows.delete(row);
    }

    let visible = 0;
    entries.forEach((row) => {
      let record = rows.get(row);
      if (!record) {
        record = {};
        rows.set(row, record);
        row.classList.add('sleekfin-native-episode');
      }
      const source = episodes.get(row.dataset.id);
      const title = row.querySelector(titleSelector)?.textContent.trim() || source?.Name || '';
      const indexNumber = source?.IndexNumber ?? nativeEpisodeNumber(title);
      if (indexNumber != null) row.dataset.sleekfinEpisodeNumber = `E${indexNumber}`;
      else delete row.dataset.sleekfinEpisodeNumber;

      const box = row.querySelector('.cardBox') || row;
      updateOverview(row, record, source, box, view);
      updateEpisodeFacts(row, record, source, box);
      reuseArtwork(row, record);
      addMissingControls(row, record, source, box);
      const overview = source?.Overview || record.overview?.dataset.overview || record.overview?.textContent || '';
      const filtered = Boolean(normalized) && ![title, overview, String(indexNumber ?? '')].some((value) => value.toLocaleLowerCase().includes(normalized));
      row.toggleAttribute('data-sleekfin-episode-filtered', filtered);
      const hidden = row.matches('.hide, .je-hidden, [hidden]') || row.style.display === 'none';
      // Jellyfin v12's Play All From Here uses the selected row's first class to find its queue.
      if (normalized && !filtered && !hidden) {
        if (row.classList[0] !== SEARCH_RESULT_CLASS) {
          row.classList.remove(SEARCH_RESULT_CLASS);
          row.className = `${SEARCH_RESULT_CLASS} ${row.className}`;
        }
      } else row.classList.remove(SEARCH_RESULT_CLASS);
      if (!hidden && !filtered) visible += 1;
    });
    reorderEpisodes(entries, descending);
    if (visibleCount === visible) return;
    visibleCount = visible;
    onCount(visible);
  }

  function schedule() {
    if (frame || destroyed) return;
    frame = window.requestAnimationFrame(() => { frame = 0; reconcile(); });
  }

  const observer = new MutationObserver((changes) => {
    if (changes.some(({ target, type }) => type !== 'attributes' || target === detailPage || target === list || target.parentElement === list)) schedule();
  });
  observer.observe(list, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['class', 'hidden', 'style', 'data-id', 'data-type'] });
  if (detailPage) observer.observe(detailPage, { attributes: true, attributeFilter: ['class'] });
  // Jellyfin updates card artwork on user-data changes, but its stock Season rows use list markup.
  const stopSeasonStatus = kind === 'season' ? client?.subscribe?.(['UserDataChanged'], ({ Data }) => {
    if (!isConnected(list) || detailPage?.classList.contains('hide') || (Data?.UserId && Data.UserId !== client.getCurrentUserId?.())) return;
    const updated = new Map((Data?.UserDataList ?? []).map((item) => [item.ItemId, item]));
    rows.forEach((_, row) => {
      const userData = updated.get(row.dataset.id);
      if (userData && row.parentElement === list) updateSeasonEpisodeStatus(row, userData);
    });
  }) : undefined;
  reconcile();

  return {
    apply(next) {
      settings = next;
      reconcile();
    },
    destroy() {
      destroyed = true;
      observer.disconnect();
      stopSeasonStatus?.();
      window.cancelAnimationFrame(frame);
      reorderEpisodes(new Set(Array.from(list.children).filter((row) => rows.has(row))), false);
      rows.forEach((record, row) => restoreRow(row, record));
      list.classList.remove('sleekfin-native-episodes-list');
      delete list.dataset.sleekfinEpisodeView;
      delete list.dataset.sleekfinEpisodeCompact;
      delete list.dataset.sleekfinEpisodeSearch;
      section.classList.remove('sleekfin-native-episodes');
      delete section.dataset.sleekfinEpisodeSource;
    },
  };
}
