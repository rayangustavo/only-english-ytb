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

const IGNORED_MUTATION_ANCESTORS =
  '#movie_player, #shorts-player, ytd-comments, ytd-live-chat-frame, #oey-status-pill, #oey-player-veil, [data-oey-replacement="true"], [data-oey-skeleton="true"]';

export interface DomVideoCard {
  element: HTMLElement;
  videoId: string;
  channelKeys: string[];
  titleText: string | null;
}

const TITLE_SELECTORS = ['#video-title', 'a#video-title-link', 'h3'] as const;
const MAX_TITLE_HINT_LENGTH = 160;

function normalizeTitleHint(raw: string | null | undefined): string | null {
  if (!raw) {
    return null;
  }
  const collapsed = raw.replace(/\s+/g, ' ').trim();
  if (collapsed.length === 0) {
    return null;
  }
  return collapsed.slice(0, MAX_TITLE_HINT_LENGTH);
}

// Used solely as a topic-bucket hint for replacement queries, never for language classification.
function extractTitleText(element: HTMLElement, videoLink: HTMLAnchorElement): string | null {
  for (const selector of TITLE_SELECTORS) {
    const node = element.querySelector<HTMLElement>(selector);
    if (!node) {
      continue;
    }
    const text =
      normalizeTitleHint(node.textContent) ??
      normalizeTitleHint(node.getAttribute('title')) ??
      normalizeTitleHint(node.getAttribute('aria-label'));
    if (text !== null) {
      return text;
    }
  }
  return (
    normalizeTitleHint(videoLink.getAttribute('title')) ??
    normalizeTitleHint(videoLink.getAttribute('aria-label'))
  );
}

interface CachedCardExtraction {
  videoLink: HTMLAnchorElement;
  href: string;
  card: DomVideoCard;
}

const extractionCache = new WeakMap<HTMLElement, CachedCardExtraction>();

export function hasRelevantCardMutations(records: readonly MutationRecord[]): boolean {
  for (const record of records) {
    if (record.addedNodes.length === 0) {
      continue;
    }

    let hasAddedElement = false;
    for (let i = 0; i < record.addedNodes.length; i++) {
      const node = record.addedNodes[i];
      if (node && node.nodeType === 1) {
        if (
          node instanceof HTMLElement &&
          (node.hasAttribute('data-oey-replacement') || node.hasAttribute('data-oey-skeleton'))
        ) {
          continue;
        }
        hasAddedElement = true;
        break;
      }
    }
    if (!hasAddedElement) {
      continue;
    }

    const target = record.target;
    if (target instanceof HTMLElement && target.closest(IGNORED_MUTATION_ANCESTORS)) {
      continue;
    }

    return true;
  }
  return false;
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
  const cached = extractionCache.get(element);
  if (
    cached &&
    cached.videoLink.isConnected &&
    element.contains(cached.videoLink) &&
    cached.videoLink.getAttribute('href') === cached.href &&
    cached.card.channelKeys.length > 0 &&
    cached.card.titleText !== null
  ) {
    return cached.card;
  }

  const links = element.querySelectorAll<HTMLAnchorElement>('a[href]');
  let videoId: string | null = null;
  let videoLink: HTMLAnchorElement | null = null;
  let videoHref = '';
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
        videoLink = link;
        videoHref = href;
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

  if (videoId === null || videoLink === null) {
    extractionCache.delete(element);
    return null;
  }

  const card: DomVideoCard = {
    element,
    videoId,
    channelKeys: Array.from(channelKeySet),
    titleText: extractTitleText(element, videoLink),
  };
  extractionCache.set(element, { videoLink, href: videoHref, card });
  return card;
}
