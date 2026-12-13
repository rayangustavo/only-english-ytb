import type { SurfaceKind } from '../core/surface-stage';
import type { ReplacementVideoCandidate } from '../core/types';
import { VIDEO_ID_REGEX } from './protocol';
import { findSurfaceContainer } from './skeletons';

export const REPLACEMENT_ATTR = 'data-oey-replacement';

export type InlineCardVariant = 'grid' | 'sidebar';

const THUMBNAIL_CDN_BASE = 'https://i.ytimg.com/vi';

export function clearInlineReplacements(doc: Document): void {
  const existing = doc.querySelectorAll(`[${REPLACEMENT_ATTR}="true"]`);
  for (const el of existing) {
    el.remove();
  }
}

export function findHomepageGridContents(doc: Document): HTMLElement | null {
  return findSurfaceContainer(doc, 'home');
}

function isCssGridContainer(container: HTMLElement): boolean {
  if (typeof window === 'undefined' || typeof window.getComputedStyle !== 'function') {
    return false;
  }
  try {
    const display = window.getComputedStyle(container).display;
    return display === 'grid' || display === 'inline-grid';
  } catch {
    return false;
  }
}

function createDismissButton(
  doc: Document,
  videoId: string,
  card: HTMLElement,
  onDismiss: (videoId: string, cardEl: HTMLElement) => void,
): HTMLButtonElement {
  const dismissBtn = doc.createElement('button');
  dismissBtn.type = 'button';
  dismissBtn.className = 'oey-inline-card__dismiss';
  dismissBtn.textContent = '×';
  dismissBtn.title = 'Dismiss suggestion';
  dismissBtn.setAttribute('aria-label', 'Dismiss suggestion');
  dismissBtn.addEventListener('click', (event) => {
    event.preventDefault();
    event.stopPropagation();
    onDismiss(videoId, card);
  });
  return dismissBtn;
}

export function syncInlineDismissButtons(
  doc: Document,
  showDismissButton: boolean,
  onDismiss: (videoId: string, cardEl: HTMLElement) => void,
): void {
  const cards = doc.querySelectorAll<HTMLElement>(`[${REPLACEMENT_ATTR}="true"]`);
  for (const card of cards) {
    const existing = card.querySelector('.oey-inline-card__dismiss');
    if (!showDismissButton) {
      existing?.remove();
      continue;
    }
    if (existing) {
      continue;
    }
    const videoId = card.dataset.oeyVideoId;
    const thumbWrap = card.querySelector<HTMLElement>('.oey-inline-card__thumb-wrap');
    if (videoId && VIDEO_ID_REGEX.test(videoId) && thumbWrap) {
      thumbWrap.appendChild(createDismissButton(doc, videoId, card, onDismiss));
    }
  }
}

export function createInlineReplacementCard(
  doc: Document,
  candidate: ReplacementVideoCandidate,
  onDismiss: (videoId: string, cardEl: HTMLElement) => void,
  variant: InlineCardVariant = 'grid',
  isCssGridCell = false,
  onNavigate?: (videoId: string) => void,
  showDismissButton = true,
): HTMLElement | null {
  if (!VIDEO_ID_REGEX.test(candidate.videoId)) {
    return null;
  }

  const handleWatchLinkClick = (event: MouseEvent): void => {
    if (
      !onNavigate ||
      event.defaultPrevented ||
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey
    ) {
      return;
    }
    if (doc.querySelector('ytd-app') === null) {
      return;
    }
    event.preventDefault();
    onNavigate(candidate.videoId);
  };

  const card = doc.createElement('div');
  card.className =
    variant === 'sidebar'
      ? 'oey-inline-card oey-inline-card--sidebar'
      : isCssGridCell
        ? 'oey-inline-card oey-inline-card--grid-cell'
        : 'oey-inline-card';
  card.setAttribute(REPLACEMENT_ATTR, 'true');
  card.dataset.oeyVideoId = candidate.videoId;
  card.dataset.oeyVariant = variant;
  if (isCssGridCell) {
    card.dataset.oeyGridCell = 'true';
  }

  const watchHref = `/watch?v=${candidate.videoId}`;

  const thumbWrap = doc.createElement('div');
  thumbWrap.className = 'oey-inline-card__thumb-wrap';

  const thumbLink = doc.createElement('a');
  thumbLink.className = 'oey-inline-card__thumb-link';
  thumbLink.href = watchHref;
  thumbLink.setAttribute('aria-label', candidate.title);
  thumbLink.addEventListener('click', handleWatchLinkClick);

  const img = doc.createElement('img');
  img.className = 'oey-inline-card__thumb';
  img.src = `${THUMBNAIL_CDN_BASE}/${candidate.videoId}/hqdefault.jpg`;
  img.alt = '';
  img.loading = 'lazy';
  img.decoding = 'async';
  thumbLink.appendChild(img);

  if (candidate.durationText) {
    const duration = doc.createElement('span');
    duration.className = 'oey-inline-card__duration';
    duration.textContent = candidate.durationText;
    thumbLink.appendChild(duration);
  }

  thumbWrap.appendChild(thumbLink);
  if (showDismissButton) {
    thumbWrap.appendChild(createDismissButton(doc, candidate.videoId, card, onDismiss));
  }

  const details = doc.createElement('div');
  details.className = 'oey-inline-card__details';

  if (variant === 'grid') {
    const avatarSlot = doc.createElement(candidate.channelUrl ? 'a' : 'div');
    avatarSlot.className = 'oey-inline-card__avatar-link';
    if (candidate.channelUrl && avatarSlot instanceof HTMLAnchorElement) {
      avatarSlot.href = candidate.channelUrl;
      avatarSlot.setAttribute('aria-label', candidate.channelName);
    }

    if (candidate.avatarUrl) {
      const avatarImg = doc.createElement('img');
      avatarImg.className = 'oey-inline-card__avatar';
      avatarImg.src = candidate.avatarUrl;
      avatarImg.alt = '';
      avatarImg.loading = 'lazy';
      avatarImg.decoding = 'async';
      avatarSlot.appendChild(avatarImg);
    } else {
      const fallback = doc.createElement('span');
      fallback.className = 'oey-inline-card__avatar oey-inline-card__avatar--fallback';
      fallback.textContent = candidate.channelName.slice(0, 1).toUpperCase();
      avatarSlot.appendChild(fallback);
    }
    details.appendChild(avatarSlot);
  }

  const meta = doc.createElement('div');
  meta.className = 'oey-inline-card__meta';

  const titleLink = doc.createElement('a');
  titleLink.className = 'oey-inline-card__title';
  titleLink.href = watchHref;
  titleLink.textContent = candidate.title;
  titleLink.title = candidate.title;
  titleLink.addEventListener('click', handleWatchLinkClick);

  const channelEl = doc.createElement(candidate.channelUrl ? 'a' : 'div');
  channelEl.className = 'oey-inline-card__channel';
  if (candidate.channelUrl && channelEl instanceof HTMLAnchorElement) {
    channelEl.href = candidate.channelUrl;
  }
  channelEl.textContent = candidate.channelName;

  meta.appendChild(titleLink);
  meta.appendChild(channelEl);

  const statsParts = [candidate.viewsText, candidate.publishedText].filter(
    (p): p is string => Boolean(p),
  );
  if (statsParts.length > 0) {
    const stats = doc.createElement('div');
    stats.className = 'oey-inline-card__stats';
    stats.textContent = statsParts.join(' • ');
    meta.appendChild(stats);
  }

  details.appendChild(meta);

  card.appendChild(thumbWrap);
  card.appendChild(details);
  return card;
}

export function mountLockedInlineReplacements(
  doc: Document,
  surface: SurfaceKind,
  candidates: readonly ReplacementVideoCandidate[],
  onDismiss: (videoId: string, cardEl: HTMLElement) => void,
  onNavigate?: (videoId: string) => void,
  showDismissButton = true,
): number {
  if (candidates.length === 0) {
    return 0;
  }
  if (surface !== 'home' && surface !== 'watch_sidebar') {
    return 0;
  }

  const container = findSurfaceContainer(doc, surface);
  if (!container) {
    return 0;
  }

  // Never tear down or re-shuffle already-mounted replacement cards.
  if (container.querySelector(`[${REPLACEMENT_ATTR}="true"]`) !== null) {
    return 0;
  }

  const variant: InlineCardVariant = surface === 'watch_sidebar' ? 'sidebar' : 'grid';
  const gridCell = variant === 'grid' && isCssGridContainer(container);

  const visibleNativeCards: HTMLElement[] = [];
  let continuation: HTMLElement | null = null;
  for (let i = 0; i < container.children.length; i++) {
    const child = container.children[i];
    if (!(child instanceof HTMLElement)) {
      continue;
    }
    const tag = child.tagName.toLowerCase();
    const isNativeCard =
      surface === 'home'
        ? tag === 'ytd-rich-item-renderer' && child.dataset.oeyVisible === 'true'
        : (tag === 'yt-lockup-view-model' || tag === 'ytd-compact-video-renderer') &&
          child.dataset.oeyVisible === 'true';
    if (isNativeCard) {
      visibleNativeCards.push(child);
    } else if (continuation === null && tag === 'ytd-continuation-item-renderer') {
      continuation = child;
    }
  }

  const step =
    visibleNativeCards.length > 0
      ? Math.max(1, Math.floor(visibleNativeCards.length / Math.max(1, candidates.length)))
      : 0;

  let mounted = 0;
  let nativeCursor = 0;
  for (const candidate of candidates) {
    const cardEl = createInlineReplacementCard(
      doc,
      candidate,
      onDismiss,
      variant,
      gridCell,
      onNavigate,
      showDismissButton,
    );
    if (!cardEl) {
      continue;
    }

    if (step > 0 && nativeCursor < visibleNativeCards.length) {
      const anchor = visibleNativeCards[nativeCursor];
      nativeCursor += step;
      if (anchor && anchor.parentElement === container) {
        anchor.insertAdjacentElement('afterend', cardEl);
        mounted += 1;
        continue;
      }
    }

    if (continuation && continuation.parentElement === container) {
      container.insertBefore(cardEl, continuation);
    } else {
      container.appendChild(cardEl);
    }
    mounted += 1;
  }

  return mounted;
}

export function swapSingleReplacementCard(
  doc: Document,
  oldCardEl: HTMLElement,
  nextCandidate: ReplacementVideoCandidate | null,
  onDismiss: (videoId: string, cardEl: HTMLElement) => void,
  onNavigate?: (videoId: string) => void,
  showDismissButton = true,
): HTMLElement | null {
  if (!nextCandidate) {
    oldCardEl.remove();
    return null;
  }

  const variant: InlineCardVariant =
    oldCardEl.dataset.oeyVariant === 'sidebar' ? 'sidebar' : 'grid';
  const gridCell = oldCardEl.dataset.oeyGridCell === 'true';
  const replacement = createInlineReplacementCard(
    doc,
    nextCandidate,
    onDismiss,
    variant,
    gridCell,
    onNavigate,
    showDismissButton,
  );
  if (!replacement) {
    oldCardEl.remove();
    return null;
  }

  oldCardEl.replaceWith(replacement);
  return replacement;
}
