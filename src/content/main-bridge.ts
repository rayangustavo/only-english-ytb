import { hasAudioMetadataSignal, toPlayerMetadataDTOFromRaw } from '../core/html-player-parser';
import type { PlayerMetadataDTO } from '../core/types';
import {
  MSG_FEED_VIDEO_IDS,
  MSG_PLAYER_METADATA,
  MSG_REQUEST_METADATA,
  VIDEO_ID_REGEX,
  YOUTUBE_ORIGIN,
  parseVideoIdFromUrl,
} from './protocol';

interface YouTubePlayerElement extends HTMLElement {
  getPlayerResponse?: () => unknown;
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
const MAX_FEED_PREFETCH_IDS = 30;
const MAX_WALK_NODES = 15_000;

let activeTimers: number[] = [];
let lastFeedSignature = '';

function clearPendingTimers(): void {
  for (const id of activeTimers) {
    window.clearTimeout(id);
  }
  activeTimers = [];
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

export function extractFeedVideoIdsFromInitialData(
  raw: unknown,
  maxIds = MAX_FEED_PREFETCH_IDS,
): string[] {
  if (!raw || typeof raw !== 'object') {
    return [];
  }

  const found: string[] = [];
  const seen = new Set<string>();
  const stack: unknown[] = [raw];
  let visited = 0;

  const pushId = (candidate: unknown): void => {
    if (
      typeof candidate === 'string' &&
      VIDEO_ID_REGEX.test(candidate) &&
      !seen.has(candidate) &&
      found.length < maxIds
    ) {
      seen.add(candidate);
      found.push(candidate);
    }
  };

  while (stack.length > 0 && found.length < maxIds && visited < MAX_WALK_NODES) {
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
      record.videoRenderer ?? record.compactVideoRenderer ?? record.gridVideoRenderer ?? record.reelItemRenderer;
    if (videoRenderer && typeof videoRenderer === 'object') {
      pushId((videoRenderer as Record<string, unknown>).videoId);
    }

    if (record.lockupViewModel && typeof record.lockupViewModel === 'object') {
      const lockup = record.lockupViewModel as Record<string, unknown>;
      const contentType = lockup.contentType;
      if (contentType === undefined || contentType === 'LOCKUP_CONTENT_TYPE_VIDEO') {
        pushId(lockup.contentId);
      }
    }

    if (record.shortsLockupViewModel && typeof record.shortsLockupViewModel === 'object') {
      const shortVm = record.shortsLockupViewModel as Record<string, unknown>;
      const onTap = shortVm.onTap as Record<string, unknown> | undefined;
      const cmd = onTap?.innertubeCommand as Record<string, unknown> | undefined;
      const endpoint = cmd?.reelWatchEndpoint as Record<string, unknown> | undefined;
      pushId(endpoint?.videoId);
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

function emitFeedVideoIds(): void {
  const app = document.querySelector('ytd-app') as YouTubeAppElement | null;
  const sources: unknown[] = [];
  if (app?.data && typeof app.data === 'object') {
    sources.push(app.data);
  }
  const initialData = (window as MainWindow).ytInitialData;
  if (initialData && typeof initialData === 'object') {
    sources.push(initialData);
  }

  for (const source of sources) {
    const videoIds = extractFeedVideoIdsFromInitialData(source, MAX_FEED_PREFETCH_IDS);
    if (videoIds.length > 0) {
      const signature = `${window.location.href}|${videoIds.join(',')}`;
      if (signature !== lastFeedSignature) {
        lastFeedSignature = signature;
        window.postMessage({ type: MSG_FEED_VIDEO_IDS, videoIds }, YOUTUBE_ORIGIN);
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

function scheduleMetadataRead(): void {
  clearPendingTimers();
  emitFeedVideoIds();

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
      emitFeedVideoIds();
      if (emitMatchingPlayerMetadata(isFinalAttempt)) {
        clearPendingTimers();
      }
    }, delay);
    activeTimers.push(timerId);
  });
}

if (typeof document !== 'undefined' && typeof window !== 'undefined') {
  document.addEventListener('yt-navigate-finish', scheduleMetadataRead);
  document.addEventListener('yt-page-data-updated', scheduleMetadataRead);
  document.addEventListener('yt-player-updated', scheduleMetadataRead);
  document.addEventListener('DOMContentLoaded', scheduleMetadataRead);
  document.addEventListener(
    'loadedmetadata',
    (event: Event) => {
      if (event.target instanceof HTMLVideoElement) {
        scheduleMetadataRead();
      }
    },
    true,
  );

  window.addEventListener('message', (event: MessageEvent) => {
    if (event.source !== window || event.origin !== YOUTUBE_ORIGIN) {
      return;
    }
    if (
      event.data &&
      typeof event.data === 'object' &&
      (event.data as Record<string, unknown>).type === MSG_REQUEST_METADATA
    ) {
      lastFeedSignature = '';
      scheduleMetadataRead();
    }
  });

  scheduleMetadataRead();
}
