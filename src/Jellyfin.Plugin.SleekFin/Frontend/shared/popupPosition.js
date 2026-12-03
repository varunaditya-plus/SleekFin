function positive(value, fallback) {
  return Number.isFinite(value) && value > 0 ? value : fallback;
}

export function getPopupViewport() {
  // Jellyfin uses the same finite fallback for webOS clients reporting infinite viewport dimensions.
  const width = positive(window.innerWidth, positive(document.documentElement.clientWidth, 3840));
  const height = positive(window.innerHeight, positive(document.documentElement.clientHeight, 2160));
  const visual = window.visualViewport;
  const offsetLeft = visual && Number.isFinite(visual.offsetLeft) ? visual.offsetLeft : 0;
  const offsetTop = visual && Number.isFinite(visual.offsetTop) ? visual.offsetTop : 0;
  const left = Math.max(0, offsetLeft);
  const top = Math.max(0, offsetTop);
  const right = Math.min(width, offsetLeft + positive(visual?.width, width));
  const bottom = Math.min(height, offsetTop + positive(visual?.height, height));
  if (right <= left || bottom <= top) return { left: 0, top: 0, right: width, bottom: height, width, height };
  return { left, top, right, bottom, width: right - left, height: bottom - top };
}
