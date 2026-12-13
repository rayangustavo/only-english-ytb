import { selectOriginalEnglishAudioTrack } from '../core/audio-track-selector';
import { hasAudioMetadataSignal, toPlayerMetadataDTOFromRaw } from '../core/html-player-parser';
import { normalizeChannelKey } from '../core/language';
import type { PlayerMetadataDTO } from '../core/types';
import {
  type FeedPrefetchItem,
  MSG_FEED_VIDEO_IDS,
  MSG_FORCE_ORIGINAL_AUDIO,
  MSG_NAVIGATE_VIDEO,
  MSG_PLAYER_METADATA,
  MSG_REQUEST_METADATA,
  VIDEO_ID_REGEX,
  YOUTUBE_ORIGIN,
  parseVideoIdFromUrl,
  validateForceOriginalAudioMessage,
  validateNavigateVideoMessage,
} from './protocol';

interface YouTubePlayerElement extends HTMLElement {
  getPlayerResponse?: () => unknown;
  getAvailableAudioTracks?: () => unknown[];
  getAudioTrack?: () => unknown;
  setAudioTrack?: (track: unknown) => void;
}

interface WatchFlexyElement extends HTMLElement {
  playerData?: unknown;
}

interface YouTubeAppElement extends HTMLElement {
  data?: unknown;
}

interface MainWindow extends Window {
  ytInitialPlayerResponse?: unknown;
  ytInitialData?: unknown;
}

const RETRY_DELAYS_MS = [0, 100, 250, 500, 1000, 1800, 3000, 4000];
const AUDIO_FORCE_RETRY_DELAYS_MS = [250, 750, 1500];
const NAVIGATE_FALLBACK_DELAY_MS = 400;
const MAX_FEED_PREFETCH_IDS = 30;
const MAX_WALK_NODES = 15_000;

let activeTimers: number[] = [];
let audioRetryTimers: number[] = [];
let enforcedAudioForVideoId: string | null = null;
let lastFeedSignature = '';
const scannedDataObjects = new WeakSet<object>();

function clearPendingTimers(): void {
  for (const id of activeTimers) {
    window.clearTimeout(id);
  }
  activeTimers = [];
}

function clearAudioRetryTimers(): void {
  for (const id of audioRetryTimers) {
    window.clearTimeout(id);
  }
  audioRetryTimers = [];
}

function resetAudioEnforcementState(): void {
  clearAudioRetryTimers();
  enforcedAudioForVideoId = null;
}

function getCurrentUrlVideoId(): string | null {
  try {
    return parseVideoIdFromUrl(new URL(window.location.href));
  } catch {
    return null;
  }
}

export function selectBestPlayerMetadata(
  candidates: readonly unknown[],
  expectedVideoId: string,
): { dto: PlayerMetadataDTO; hasAudioSignal: boolean } | null {
  let fallbackBare: PlayerMetadataDTO | null = null;

  for (const candidate of candidates) {
    const dto = toPlayerMetadataDTOFromRaw(candidate, expectedVideoId);
    if (!dto) {
      continue;
    }
    if (hasAudioMetadataSignal(dto)) {
      return { dto, hasAudioSignal: true };
    }
    if (fallbackBare === null) {
      fallbackBare = dto;
    }
  }

  if (fallbackBare !== null) {
    return { dto: fallbackBare, hasAudioSignal: false };
  }
  return null;
}

function collectBrowseEndpointKeys(endpoint: unknown, out: Set<string>): void {
  if (!endpoint || typeof endpoint !== 'object') {
    return;
  }
  const ep = endpoint as Record<string, unknown>;
  const browseId = typeof ep.browseId === 'string' ? normalizeChannelKey(ep.browseId) : null;
  if (browseId) {
    out.add(browseId);
  }
  const baseUrl =
    typeof ep.canonicalBaseUrl === 'string' ? normalizeChannelKey(ep.canonicalBaseUrl) : null;
  if (baseUrl) {
    out.add(baseUrl);
  }
}

function extractRendererChannelKeys(renderer: Record<string, unknown>): string[] {
  const keys = new Set<string>();
  const textBlocks = [renderer.ownerText, renderer.longBylineText, renderer.shortBylineText];
  for (const block of textBlocks) {
    if (!block || typeof block !== 'object') {
      continue;
    }
    const runs = (block as Record<string, unknown>).runs;
    if (!Array.isArray(runs)) {
      continue;
    }
    for (const run of runs) {
      if (!run || typeof run !== 'object') {
        continue;
      }
      const nav = (run as Record<string, unknown>).navigationEndpoint as
        | Record<string, unknown>
        | undefined;
      collectBrowseEndpointKeys(nav?.browseEndpoint, keys);
    }
  }
  return Array.from(keys).slice(0, 4);
}

function extractLockupChannelKeys(lockup: Record<string, unknown>): string[] {
  const keys = new Set<string>();
  const meta = lockup.metadata as Record<string, unknown> | undefined;
  const lockupMeta = meta?.lockupMetadataViewModel as Record<string, unknown> | undefined;
  const image = lockupMeta?.image as Record<string, unknown> | undefined;
  const avatar = image?.decoratedAvatarViewModel as Record<string, unknown> | undefined;
  const ctx = avatar?.rendererContext as Record<string, unknown> | undefined;
  const cmdCtx = ctx?.commandContext as Record<string, unknown> | undefined;
  const onTap = cmdCtx?.onTap as Record<string, unknown> | undefined;
  const cmd = onTap?.innertubeCommand as Record<string, unknown> | undefined;
  collectBrowseEndpointKeys(cmd?.browseEndpoint, keys);
  return Array.from(keys).slice(0, 4);
}

export function extractFeedItemsFromInitialData(
  raw: unknown,
  maxItems = MAX_FEED_PREFETCH_IDS,
): FeedPrefetchItem[] {
  if (!raw || typeof raw !== 'object') {
    return [];
  }

  const found: FeedPrefetchItem[] = [];
  const seen = new Set<string>();
  const stack: unknown[] = [raw];
  let visited = 0;

  const pushItem = (candidate: unknown, channelKeys: string[]): void => {
    if (
      typeof candidate === 'string' &&
      VIDEO_ID_REGEX.test(candidate) &&
      !seen.has(candidate) &&
      found.length < maxItems
    ) {
      seen.add(candidate);
      found.push({ videoId: candidate, channelKeys });
    }
  };

  while (stack.length > 0 && found.length < maxItems && visited < MAX_WALK_NODES) {
    const current = stack.pop();
    visited += 1;
    if (!current || typeof current !== 'object') {
      continue;
    }

    if (Array.isArray(current)) {
      for (let i = current.length - 1; i >= 0; i--) {
        stack.push(current[i]);
      }
      continue;
    }

    const record = current as Record<string, unknown>;

    const videoRenderer =
      record.videoRenderer ??
      record.compactVideoRenderer ??
      record.gridVideoRenderer ??
      record.reelItemRenderer;
    if (videoRenderer && typeof videoRenderer === 'object') {
      const vr = videoRenderer as Record<string, unknown>;
      pushItem(vr.videoId, extractRendererChannelKeys(vr));
    }

    if (record.lockupViewModel && typeof record.lockupViewModel === 'object') {
      const lockup = record.lockupViewModel as Record<string, unknown>;
      const contentType = lockup.contentType;
      if (contentType === undefined || contentType === 'LOCKUP_CONTENT_TYPE_VIDEO') {
        pushItem(lockup.contentId, extractLockupChannelKeys(lockup));
      }
    }

    if (record.shortsLockupViewModel && typeof record.shortsLockupViewModel === 'object') {
      const shortVm = record.shortsLockupViewModel as Record<string, unknown>;
      const onTap = shortVm.onTap as Record<string, unknown> | undefined;
      const cmd = onTap?.innertubeCommand as Record<string, unknown> | undefined;
      const endpoint = cmd?.reelWatchEndpoint as Record<string, unknown> | undefined;
      pushItem(endpoint?.videoId, []);
    }

    const values = Object.values(record);
    for (let i = values.length - 1; i >= 0; i--) {
      const val = values[i];
      if (val && typeof val === 'object') {
        stack.push(val);
      }
    }
  }

  return found;
}

export function extractFeedVideoIdsFromInitialData(
  raw: unknown,
  maxIds = MAX_FEED_PREFETCH_IDS,
): string[] {
  return extractFeedItemsFromInitialData(raw, maxIds).map((item) => item.videoId);
}

function readCandidatePlayerResponses(): unknown[] {
  const candidates: unknown[] = [];
  const isShorts = window.location.pathname.startsWith('/shorts/');
  const playerIds = isShorts ? ['shorts-player', 'movie_player'] : ['movie_player', 'shorts-player'];

  for (const id of playerIds) {
    const el = document.getElementById(id) as YouTubePlayerElement | null;
    if (el && typeof el.getPlayerResponse === 'function') {
      try {
        const response = el.getPlayerResponse();
        if (response && typeof response === 'object') {
          candidates.push(response);
        }
      } catch {
        // Ignore transient player hydration errors.
      }
    }
  }

  const watchFlexy = document.querySelector('ytd-watch-flexy') as WatchFlexyElement | null;
  if (watchFlexy?.playerData && typeof watchFlexy.playerData === 'object') {
    candidates.push(watchFlexy.playerData);
  }

  const initial = (window as MainWindow).ytInitialPlayerResponse;
  if (initial && typeof initial === 'object') {
    candidates.push(initial);
  }

  return candidates;
}

function emitFeedVideoIds(forceRescan = false): void {
  const app = document.querySelector('ytd-app') as YouTubeAppElement | null;
  const sources: object[] = [];
  if (app?.data && typeof app.data === 'object') {
    sources.push(app.data);
  }
  const initialData = (window as MainWindow).ytInitialData;
  if (initialData && typeof initialData === 'object') {
    sources.push(initialData);
  }

  for (const source of sources) {
    if (!forceRescan && scannedDataObjects.has(source)) {
      return;
    }
    scannedDataObjects.add(source);

    const items = extractFeedItemsFromInitialData(source, MAX_FEED_PREFETCH_IDS);
    if (items.length > 0) {
      const signature = `${window.location.href}|${items.map((i) => i.videoId).join(',')}`;
      if (signature !== lastFeedSignature) {
        lastFeedSignature = signature;
        window.postMessage({ type: MSG_FEED_VIDEO_IDS, items }, YOUTUBE_ORIGIN);
      }
      return;
    }
  }
}

function emitMatchingPlayerMetadata(allowBareFallback: boolean): boolean {
  const currentVideoId = getCurrentUrlVideoId();
  if (!currentVideoId) {
    return true;
  }

  const best = selectBestPlayerMetadata(readCandidatePlayerResponses(), currentVideoId);
  if (!best) {
    return false;
  }

  if (best.hasAudioSignal || allowBareFallback) {
    window.postMessage({ type: MSG_PLAYER_METADATA, payload: best.dto }, YOUTUBE_ORIGIN);
    return best.hasAudioSignal;
  }

  return false;
}

export function tryForceOriginalEnglishAudio(
  doc: Document,
  preferredTrackId: string | null,
  isShorts: boolean,
  expectedVideoId: string | null = null,
): 'switched' | 'already_english' | 'not_ready' {
  const playerIds = isShorts ? ['shorts-player', 'movie_player'] : ['movie_player', 'shorts-player'];

  for (const id of playerIds) {
    const el = doc.getElementById(id) as YouTubePlayerElement | null;
    if (
      !el ||
      typeof el.getAvailableAudioTracks !== 'function' ||
      typeof el.setAudioTrack !== 'function'
    ) {
      continue;
    }

    try {
      if (expectedVideoId && typeof el.getPlayerResponse === 'function') {
        const resp = el.getPlayerResponse() as { videoDetails?: { videoId?: unknown } } | null;
        const loadedId = resp?.videoDetails?.videoId;
        if (typeof loadedId === 'string' && loadedId.length > 0 && loadedId !== expectedVideoId) {
          continue;
        }
      }
      const available = el.getAvailableAudioTracks();
      if (!Array.isArray(available) || available.length === 0) {
        continue;
      }
      if (available.length === 1) {
        return 'already_english';
      }
      const current = typeof el.getAudioTrack === 'function' ? el.getAudioTrack() : null;
      const target = selectOriginalEnglishAudioTrack(current, available, preferredTrackId);
      if (target !== null) {
        el.setAudioTrack(target);
        return 'switched';
      }
      return 'already_english';
    } catch {
      continue;
    }
  }

  return 'not_ready';
}

export function navigateToVideoSpa(doc: Document, videoId: string): boolean {
  if (!VIDEO_ID_REGEX.test(videoId)) {
    return false;
  }
  const app = doc.querySelector('ytd-app');
  if (!app) {
    return false;
  }
  app.dispatchEvent(
    new CustomEvent('yt-navigate', {
      bubbles: true,
      composed: true,
      detail: {
        endpoint: {
          commandMetadata: {
            webCommandMetadata: {
              url: `/watch?v=${videoId}`,
              webPageType: 'WEB_PAGE_TYPE_WATCH',
              rootVe: 3832,
            },
          },
          watchEndpoint: { videoId },
        },
      },
    }),
  );
  return true;
}

function scheduleForceOriginalEnglishAudio(
  videoId: string,
  preferredTrackId: string | null,
): void {
  if (enforcedAudioForVideoId === videoId) {
    return;
  }
  clearAudioRetryTimers();

  const attempt = (): boolean => {
    if (getCurrentUrlVideoId() !== videoId || enforcedAudioForVideoId === videoId) {
      clearAudioRetryTimers();
      return true;
    }
    const isShorts = window.location.pathname.startsWith('/shorts/');
    const outcome = tryForceOriginalEnglishAudio(document, preferredTrackId, isShorts, videoId);
    if (outcome === 'switched' || outcome === 'already_english') {
      enforcedAudioForVideoId = videoId;
      clearAudioRetryTimers();
      return true;
    }
    return false;
  };

  if (attempt()) {
    return;
  }

  for (const delay of AUDIO_FORCE_RETRY_DELAYS_MS) {
    const timerId = window.setTimeout(() => {
      attempt();
    }, delay);
    audioRetryTimers.push(timerId);
  }
}

function scheduleMetadataRead(forceFeedRescan = false): void {
  clearPendingTimers();
  const currentVideoId = getCurrentUrlVideoId();
  if (enforcedAudioForVideoId !== null && enforcedAudioForVideoId !== currentVideoId) {
    resetAudioEnforcementState();
  }
  emitFeedVideoIds(forceFeedRescan);

  if (emitMatchingPlayerMetadata(false)) {
    return;
  }

  const lastIndex = RETRY_DELAYS_MS.length - 1;
  RETRY_DELAYS_MS.forEach((delay, index) => {
    if (delay === 0) {
      return;
    }
    const isFinalAttempt = index === lastIndex;
    const timerId = window.setTimeout(() => {
      emitFeedVideoIds(false);
      if (emitMatchingPlayerMetadata(isFinalAttempt)) {
        clearPendingTimers();
      }
    }, delay);
    activeTimers.push(timerId);
  });
}

if (typeof document !== 'undefined' && typeof window !== 'undefined') {
  document.addEventListener('yt-navigate-finish', () => {
    resetAudioEnforcementState();
    scheduleMetadataRead(true);
  });
  document.addEventListener('yt-page-data-updated', () => scheduleMetadataRead(false));
  document.addEventListener('yt-player-updated', () => scheduleMetadataRead(false));
  document.addEventListener('DOMContentLoaded', () => scheduleMetadataRead(false));
  document.addEventListener(
    'loadedmetadata',
    (event: Event) => {
      if (event.target instanceof HTMLVideoElement) {
        scheduleMetadataRead(false);
      }
    },
    true,
  );

  window.addEventListener('message', (event: MessageEvent) => {
    if (event.source !== window || event.origin !== YOUTUBE_ORIGIN) {
      return;
    }
    if (!event.data || typeof event.data !== 'object' || Array.isArray(event.data)) {
      return;
    }
    const msgType = (event.data as Record<string, unknown>).type;
    if (msgType === MSG_REQUEST_METADATA) {
      lastFeedSignature = '';
      scheduleMetadataRead(true);
      return;
    }
    if (msgType === MSG_FORCE_ORIGINAL_AUDIO) {
      const msg = validateForceOriginalAudioMessage(event, getCurrentUrlVideoId());
      if (msg) {
        scheduleForceOriginalEnglishAudio(msg.videoId, msg.preferredTrackId);
      }
      return;
    }
    if (msgType === MSG_NAVIGATE_VIDEO) {
      const videoId = validateNavigateVideoMessage(event);
      if (videoId) {
        const beforeHref = window.location.href;
        const dispatched = navigateToVideoSpa(document, videoId);
        if (!dispatched) {
          window.location.assign(`/watch?v=${videoId}`);
        } else {
          window.setTimeout(() => {
            if (window.location.href === beforeHref && getCurrentUrlVideoId() !== videoId) {
              window.location.assign(`/watch?v=${videoId}`);
            }
          }, NAVIGATE_FALLBACK_DELAY_MS);
        }
      }
    }
  });

  scheduleMetadataRead(false);
}
