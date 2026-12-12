import { normalizeChannelKey } from '../core/language';
import { parseVideoIdFromHref } from './protocol';

const GRID_ITEM_SELECTOR = 'ytd-rich-item-renderer';

const CARD_SELECTORS = [
  GRID_ITEM_SELECTOR,
  'yt-lockup-view-model',
  'ytd-video-renderer',
  'ytd-compact-video-renderer',
  'ytd-grid-video-renderer',
  'ytm-shorts-lockup-view-model',
  'ytm-shorts-lockup-view-model-v2',
  'ytd-reel-item-renderer',
].join(',');

export interface DomVideoCard {
  element: HTMLElement;
  videoId: string;
  channelKeys: string[];
}

export function findVideoCards(root: ParentNode): DomVideoCard[] {
  const nodes = root.querySelectorAll<HTMLElement>(CARD_SELECTORS);
  const cards: DomVideoCard[] = [];

  for (const element of nodes) {
    const tag = element.tagName.toLowerCase();
    // Hide the outer grid tile rather than a nested card so YouTube's grid collapses cleanly.
    if (tag !== GRID_ITEM_SELECTOR && element.closest(GRID_ITEM_SELECTOR)) {
      continue;
    }

    const info = extractCardInfo(element);
    if (info !== null) {
      cards.push(info);
    }
  }

  return cards;
}

export function extractCardInfo(element: HTMLElement): DomVideoCard | null {
  const links = element.querySelectorAll<HTMLAnchorElement>('a[href]');
  let videoId: string | null = null;
  const channelKeySet = new Set<string>();

  for (const link of links) {
    const href = link.getAttribute('href');
    if (!href) {
      continue;
    }

    if (videoId === null) {
      const parsedId = parseVideoIdFromHref(href);
      if (parsedId !== null) {
        videoId = parsedId;
        continue;
      }
    }

    if (
      href.startsWith('/channel/') ||
      href.startsWith('/@') ||
      href.includes('youtube.com/channel/') ||
      href.includes('youtube.com/@')
    ) {
      const normalized = normalizeChannelKey(href);
      if (normalized !== null) {
        channelKeySet.add(normalized);
      }
    }
  }

  if (videoId === null) {
    return null;
  }

  return {
    element,
    videoId,
    channelKeys: Array.from(channelKeySet),
  };
}
