import type { SurfaceKind } from '../core/surface-stage';

export const SKELETON_ATTR = 'data-oey-skeleton';

export function findSurfaceContainer(doc: Document, surface: SurfaceKind): HTMLElement | null {
  switch (surface) {
    case 'home':
      return (
        doc.querySelector<HTMLElement>(
          'ytd-browse[page-subtype="home"] ytd-rich-grid-renderer #contents',
        ) ?? doc.querySelector<HTMLElement>('ytd-rich-grid-renderer #contents')
      );
    case 'subscriptions':
      return (
        doc.querySelector<HTMLElement>(
          'ytd-browse[page-subtype="subscriptions"] ytd-rich-grid-renderer #contents',
        ) ?? doc.querySelector<HTMLElement>('ytd-rich-grid-renderer #contents')
      );
    case 'channel':
      return (
        doc.querySelector<HTMLElement>(
          'ytd-browse[page-subtype="channels"] ytd-rich-grid-renderer #contents',
        ) ?? doc.querySelector<HTMLElement>('ytd-rich-grid-renderer #contents')
      );
    case 'search':
      return (
        doc.querySelector<HTMLElement>('ytd-search ytd-section-list-renderer #contents') ??
        doc.querySelector<HTMLElement>('ytd-two-column-search-results-renderer #contents')
      );
    case 'watch_sidebar':
      return (
        doc.querySelector<HTMLElement>('#related ytd-watch-next-secondary-results-renderer #items') ??
        doc.querySelector<HTMLElement>('#related #items') ??
        doc.querySelector<HTMLElement>('#related')
      );
    default:
      return null;
  }
}

export function hideSurfaceSkeleton(doc: Document): void {
  const existing = doc.querySelectorAll(`[${SKELETON_ATTR}="true"]`);
  for (const el of existing) {
    el.remove();
  }
}

function buildGridSkeletonCard(doc: Document): HTMLElement {
  const item = doc.createElement('div');
  item.className = 'oey-skeleton-card';

  const thumb = doc.createElement('div');
  thumb.className = 'oey-skeleton-card__thumb oey-shimmer';

  const details = doc.createElement('div');
  details.className = 'oey-skeleton-card__details';

  const avatar = doc.createElement('div');
  avatar.className = 'oey-skeleton-card__avatar oey-shimmer';

  const lines = doc.createElement('div');
  lines.className = 'oey-skeleton-card__lines';

  const line1 = doc.createElement('div');
  line1.className = 'oey-skeleton-card__line oey-skeleton-card__line--wide oey-shimmer';

  const line2 = doc.createElement('div');
  line2.className = 'oey-skeleton-card__line oey-skeleton-card__line--short oey-shimmer';

  lines.append(line1, line2);
  details.append(avatar, lines);
  item.append(thumb, details);
  return item;
}

function buildHorizontalSkeletonRow(doc: Document, compact: boolean): HTMLElement {
  const row = doc.createElement('div');
  row.className = compact ? 'oey-skeleton-row oey-skeleton-row--sidebar' : 'oey-skeleton-row';

  const thumb = doc.createElement('div');
  thumb.className = 'oey-skeleton-row__thumb oey-shimmer';

  const lines = doc.createElement('div');
  lines.className = 'oey-skeleton-row__lines';

  const line1 = doc.createElement('div');
  line1.className = 'oey-skeleton-card__line oey-skeleton-card__line--wide oey-shimmer';

  const line2 = doc.createElement('div');
  line2.className = 'oey-skeleton-card__line oey-skeleton-card__line--medium oey-shimmer';

  const line3 = doc.createElement('div');
  line3.className = 'oey-skeleton-card__line oey-skeleton-card__line--short oey-shimmer';

  lines.append(line1, line2, line3);
  row.append(thumb, lines);
  return row;
}

export function showSurfaceSkeleton(doc: Document, surface: SurfaceKind): HTMLElement | null {
  if (surface === 'other') {
    return null;
  }

  const container = findSurfaceContainer(doc, surface);
  if (!container) {
    return null;
  }

  const existing = container.querySelector<HTMLElement>(`[${SKELETON_ATTR}="true"]`);
  if (existing && existing.dataset.oeySurface === surface) {
    return existing;
  }

  hideSurfaceSkeleton(doc);

  const wrapper = doc.createElement('div');
  wrapper.setAttribute(SKELETON_ATTR, 'true');
  wrapper.dataset.oeySurface = surface;
  wrapper.setAttribute('aria-hidden', 'true');

  if (surface === 'watch_sidebar') {
    wrapper.className = 'oey-skeleton oey-skeleton--sidebar';
    for (let i = 0; i < 8; i++) {
      wrapper.appendChild(buildHorizontalSkeletonRow(doc, true));
    }
  } else if (surface === 'search') {
    wrapper.className = 'oey-skeleton oey-skeleton--list';
    for (let i = 0; i < 6; i++) {
      wrapper.appendChild(buildHorizontalSkeletonRow(doc, false));
    }
  } else {
    wrapper.className = 'oey-skeleton oey-skeleton--grid';
    for (let i = 0; i < 8; i++) {
      wrapper.appendChild(buildGridSkeletonCard(doc));
    }
  }

  container.prepend(wrapper);
  return wrapper;
}
