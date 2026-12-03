import { Facts, h, item, render } from '../../shared/runtime.js';
import { DETAIL_TYPE_LABELS } from './settings.js';

const NATIVE_FACT = 'data-sleekfin-details-fact';
const FACT_GAP = 'data-sleekfin-details-fact-gap';
const PROVIDER_PROGRESS = /^\d+ (?:(?:un)?(?:watched|played|read)|(?:in)?complete)$/i;

function yearFact(mediaItem) {
  const text = item.year(mediaItem);
  const value = { kind: 'year', text };
  const series = mediaItem.Type === 'Series';
  if (!text || (!series && mediaItem.ProductionYear) || ['Season', 'Episode'].includes(mediaItem.Type)) return value;

  // Jellyfin v12 stores its date format separately from the page language.
  const userId = window.ApiClient?.getCurrentUserId?.();
  const preference = window.localStorage.getItem(userId ? `${userId}-datetimelocale` : 'datetimelocale');
  const locale = (preference || document.documentElement.lang || undefined)?.replace('_', '-');
  const start = Number(text).toLocaleString(locale, { useGrouping: false });
  const endYear = series && mediaItem.EndDate ? new Date(mediaItem.EndDate).getFullYear() : 0;
  const end = endYear && endYear !== Number(text) ? endYear.toLocaleString(locale, { useGrouping: false }) : '';
  const continuing = series && mediaItem.Status === 'Continuing';
  return { ...value, nativeText: !continuing && end ? `${start} - ${end}` : start, continuing };
}

function factValues(mediaItem, seasons, settings) {
  const type = mediaItem.Type;
  const genres = settings.showGenres ? (mediaItem.Genres || []).map((text) => ({ kind: 'genre', text })) : [];
  if (type === 'Person') return genres.filter((value) => value.text);

  const values = [];
  const score = Number(mediaItem.CommunityRating || 0);
  if (settings.showRating && score > 0) values.push({ kind: 'rating', icon: 'star', text: score.toFixed(1) });
  if (settings.showYear) values.push(yearFact(mediaItem));
  values.push({ kind: 'type', text: type === 'BoxSet' ? DETAIL_TYPE_LABELS.BoxSet : item.typeLabel(type) }, ...genres);
  if (settings.showRuntime && ['BoxSet', 'Playlist'].includes(type) && mediaItem.ChildCount != null) {
    const count = mediaItem.ChildCount;
    const nativeCount = type === 'BoxSet' && count > 0 ? Number(count).toLocaleString(document.documentElement.lang || undefined) : '';
    values.push({ kind: 'count', text: `${count} ${count === 1 ? 'item' : 'items'}`, nativeCount });
  }
  if (settings.showRuntime && type === 'Series') {
    const count = seasons.filter((season) => Number(season.IndexNumber) > 0).length;
    if (count) values.push({ kind: 'count', text: `${count}${count === 1 ? ' Season' : ' Seasons'}` });
  } else if (settings.showRuntime && type === 'Season') {
    const count = Number(mediaItem.ChildCount || mediaItem.RecursiveItemCount || 0);
    if (count) values.push({ kind: 'count', text: `${count}${count === 1 ? ' Episode' : ' Episodes'}` });
  } else if (settings.showRuntime) {
    const seconds = Math.round(Number(mediaItem.RunTimeTicks || 0) / 10000000);
    const shortVideo = ['Trailer', 'Video'].includes(type) && seconds > 0 && seconds < 60;
    values.push({ kind: 'runtime', text: shortVideo ? `${seconds}s` : item.formatRuntime(mediaItem.RunTimeTicks) });
  }
  if (settings.showCertification) values.push({ kind: 'certification', text: mediaItem.OfficialRating });
  return values.filter((value) => value.text);
}

function factText(text) {
  return text.replace(/[\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, '').replace(/\s+/g, ' ').trim();
}

function findNativeFact(value, rows) {
  if (value.kind === 'type' || value.kind === 'genre') return null;
  const expected = factText(value.nativeText ?? value.text);
  return rows.find((row) => {
    const text = factText(row.textContent);
    if (value.kind === 'rating') return row.matches('.starRatingContainer') && text === expected;
    if (value.kind === 'certification') {
      if (!row.matches('.mediaInfoOfficialRating')) return false;
      const normalize = window.JellyfinEnhanced?.normalizeOfficialRating;
      return text === expected || (typeof normalize === 'function' && normalize(text) === normalize(expected));
    }
    // Jellyfin v12's year, duration and count nodes have no individual role classes.
    if (row.className !== 'mediaInfoItem' || row.childElementCount !== 0) return false;
    if (value.continuing) return text.startsWith(expected) && /^\s*[-–]\s*[^\p{Decimal_Number}]+$/u.test(text.slice(expected.length));
    if (text === expected) return true;
    // The collection count is the first native fact and its label is localized.
    if (!value.nativeCount || row !== rows[0] || /^(?:3D|\d+(?:h \d+)?m)$/.test(text) || PROVIDER_PROGRESS.test(text)) return false;
    const label = text.replace(factText(value.nativeCount), '');
    return label !== text && /\p{Letter}/u.test(label) && !/\p{Decimal_Number}/u.test(label);
  });
}

function isHidden(row) {
  return row.hidden || row.classList.contains('hide') || row.style.display === 'none';
}

function clearFact(row) {
  row.removeAttribute(NATIVE_FACT);
  row.removeAttribute(FACT_GAP);
}

export function createHeroFacts(page, root, routeItemId) {
  const supplements = root.querySelector('.sleekfin-details-fact-values');
  let settings;
  let itemId;
  let values = [];
  let marked = new Set();
  let rendered;

  function nativeMarks() {
    return new Set([...marked, ...root.querySelectorAll(`:scope > .itemMiscInfo-primary [${NATIVE_FACT}]`)]);
  }

  function sync() {
    if (!settings) return;
    const primary = root.querySelector(':scope > .itemMiscInfo-primary');
    const rows = primary && !isHidden(primary) ? [...primary.children].filter((row) => !isHidden(row)).flatMap((row) =>
      row.matches('.kt-season-info') ? [...row.children].filter((child) => !isHidden(child)) : [row]) : [];
    const facts = values.map((value) => ({ ...value, node: findNativeFact(value, rows) }));
    const seen = new Set();
    const progress = page.dataset.kefinCollectionPage === 'true' || primary?.hasAttribute('data-played-item-count');
    const sourceId = settings.showAudioLanguages && page.querySelector('.selectSource')?.value;
    rows.forEach((node) => {
      if (node.matches('.mediaInfoItem-audioLanguage')) {
        const { itemId: providerItem, sourceId: providerSource } = node.dataset;
        if (settings.showAudioLanguages && !seen.has('audio') && (!providerItem || providerItem === itemId) && (!providerSource || !sourceId || providerSource === sourceId)) {
          seen.add('audio');
          facts.push({ kind: 'audio', node });
        }
        return;
      }
      if (!settings.showRuntime || node.className !== 'mediaInfoItem') return;
      const text = factText(node.textContent);
      const endTime = primary.matches('[data-series-info], [data-season-info]') && /^Ends at /i.test(text);
      if ((endTime || (progress && PROVIDER_PROGRESS.test(text))) && !seen.has(text)) {
        seen.add(text);
        facts.push({ kind: 'provider', node });
      }
    });

    const adopted = new Set();
    const fallback = [];
    facts.forEach(({ node, kind, text, icon }, index) => {
      const gap = index === 0 ? 'start' : kind === 'genre' && facts[index - 1].kind !== 'genre' ? 'genres' : 'normal';
      if (!node) {
        fallback.push({ kind, text, icon, gap });
        return;
      }
      adopted.add(node);
      if (node.getAttribute(NATIVE_FACT) !== kind) node.setAttribute(NATIVE_FACT, kind);
      if (node.getAttribute(FACT_GAP) !== gap) node.setAttribute(FACT_GAP, gap);
    });
    nativeMarks().forEach((node) => { if (!adopted.has(node)) clearFact(node); });
    marked = adopted;

    const next = JSON.stringify(fallback);
    if (next === rendered) return;
    rendered = next;
    render(fallback.map((value, index) => <span key={`${value.kind}:${value.text}:${index}`} data-sleekfin-details-fact={value.kind} data-sleekfin-details-fact-gap={value.gap}><Facts values={[value]} /></span>), supplements);
  }

  function onSourceChange(event) {
    if (event.target.matches?.('.selectSource')) sync();
  }

  const observer = new MutationObserver((changes) => {
    if (changes.some(({ target }) => !supplements.contains(target))) sync();
  });
  observer.observe(root, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['class', 'hidden', 'style', 'data-series-info', 'data-season-info', 'data-played-item-count'] });
  page.addEventListener('change', onSourceChange);

  return {
    update(mediaItem, seasons, nextSettings) {
      settings = nextSettings;
      itemId = routeItemId || mediaItem.Id;
      values = factValues(mediaItem, seasons, settings);
      sync();
    },
    destroy() {
      observer.disconnect();
      page.removeEventListener('change', onSourceChange);
      nativeMarks().forEach(clearFact);
      render(null, supplements);
    },
  };
}
