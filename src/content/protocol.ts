import type {
  CaptionAudioTrackInput,
  CaptionTrackInput,
  PlayerAudioTrackInput,
  PlayerMetadataDTO,
} from '../core/types';

export const YOUTUBE_ORIGIN = 'https://www.youtube.com';
export const MSG_PLAYER_METADATA = 'OEY_PLAYER_METADATA_V1';
export const MSG_FEED_VIDEO_IDS = 'OEY_FEED_VIDEO_IDS_V1';
export const MSG_REQUEST_METADATA = 'OEY_REQUEST_METADATA_V1';
export const MSG_FORCE_ORIGINAL_AUDIO = 'OEY_FORCE_ORIGINAL_AUDIO_V1';
export const MSG_NAVIGATE_VIDEO = 'OEY_NAVIGATE_VIDEO_V1';

export const VIDEO_ID_REGEX = /^[A-Za-z0-9_-]{11}$/;

const WATCH_QUERY_VID_REGEX = /[?&]v=([A-Za-z0-9_-]{11})(?:[&#]|$)/;
const MAX_TRACKS = 100;
const MAX_FEED_VIDEO_IDS = 40;
const MAX_CHANNEL_KEYS_PER_ITEM = 4;
const MAX_SHORT_STRING = 64;
const MAX_CHANNEL_STRING = 128;

export interface PlayerMetadataMessage {
  type: typeof MSG_PLAYER_METADATA;
  payload: PlayerMetadataDTO;
}

export interface FeedPrefetchItem {
  videoId: string;
  channelKeys: string[];
}

export interface FeedVideoIdsMessage {
  type: typeof MSG_FEED_VIDEO_IDS;
  items: FeedPrefetchItem[];
}

export interface RequestMetadataMessage {
  type: typeof MSG_REQUEST_METADATA;
}

export interface ForceOriginalAudioMessage {
  type: typeof MSG_FORCE_ORIGINAL_AUDIO;
  videoId: string;
  preferredTrackId: string | null;
}

export interface NavigateVideoMessage {
  type: typeof MSG_NAVIGATE_VIDEO;
  videoId: string;
}

export function parseVideoIdFromUrl(url: URL): string | null {
  if (url.pathname === '/watch') {
    const v = url.searchParams.get('v');
    return v && VIDEO_ID_REGEX.test(v) ? v : null;
  }
  if (url.pathname.startsWith('/shorts/')) {
    const segment = url.pathname.slice('/shorts/'.length).split('/')[0] ?? '';
    return VIDEO_ID_REGEX.test(segment) ? segment : null;
  }
  return null;
}

export function parseVideoIdFromHref(href: string): string | null {
  // Zero-allocation fast path for relative YouTube links.
  if (href.startsWith('/')) {
    if (href.startsWith('/watch?')) {
      const match = WATCH_QUERY_VID_REGEX.exec(href);
      return match?.[1] ?? null;
    }
    if (href.startsWith('/shorts/')) {
      const rest = href.slice('/shorts/'.length);
      let end = rest.length;
      for (let i = 0; i < rest.length; i++) {
        const ch = rest[i];
        if (ch === '/' || ch === '?' || ch === '#') {
          end = i;
          break;
        }
      }
      const candidate = rest.slice(0, end);
      return VIDEO_ID_REGEX.test(candidate) ? candidate : null;
    }
    return null;
  }

  try {
    const url = new URL(href, YOUTUBE_ORIGIN);
    if (url.origin !== YOUTUBE_ORIGIN) {
      return null;
    }
    return parseVideoIdFromUrl(url);
  } catch {
    return null;
  }
}

function isShortString(value: unknown, maxLen = MAX_SHORT_STRING): value is string {
  return typeof value === 'string' && value.length > 0 && value.length <= maxLen;
}

function parseCaptionAudioTracks(raw: unknown): CaptionAudioTrackInput[] | null {
  if (!Array.isArray(raw) || raw.length > MAX_TRACKS) {
    return null;
  }
  const tracks: CaptionAudioTrackInput[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      return null;
    }
    const audioTrackId = (item as Record<string, unknown>).audioTrackId;
    if (audioTrackId === undefined) {
      tracks.push({});
    } else if (isShortString(audioTrackId)) {
      tracks.push({ audioTrackId });
    } else {
      return null;
    }
  }
  return tracks;
}

function parseStreamingAudioTracks(raw: unknown): PlayerAudioTrackInput[] | null {
  if (!Array.isArray(raw) || raw.length > MAX_TRACKS) {
    return null;
  }
  const tracks: PlayerAudioTrackInput[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      return null;
    }
    const record = item as Record<string, unknown>;
    if (!isShortString(record.id)) {
      return null;
    }
    if (record.audioIsDefault !== undefined && typeof record.audioIsDefault !== 'boolean') {
      return null;
    }
    if (record.isAutoDubbed !== undefined && typeof record.isAutoDubbed !== 'boolean') {
      return null;
    }
    const parsed: PlayerAudioTrackInput = { id: record.id };
    if (record.audioIsDefault !== undefined) {
      parsed.audioIsDefault = record.audioIsDefault;
    }
    if (record.isAutoDubbed !== undefined) {
      parsed.isAutoDubbed = record.isAutoDubbed;
    }
    tracks.push(parsed);
  }
  return tracks;
}

function parseCaptionTracks(raw: unknown): CaptionTrackInput[] | null {
  if (!Array.isArray(raw) || raw.length > MAX_TRACKS) {
    return null;
  }
  const tracks: CaptionTrackInput[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      return null;
    }
    const record = item as Record<string, unknown>;
    if (record.languageCode !== undefined && !isShortString(record.languageCode)) {
      return null;
    }
    if (record.kind !== undefined && !isShortString(record.kind)) {
      return null;
    }
    if (record.vssId !== undefined && !isShortString(record.vssId)) {
      return null;
    }
    const parsed: CaptionTrackInput = {};
    if (record.languageCode !== undefined) {
      parsed.languageCode = record.languageCode;
    }
    if (record.kind !== undefined) {
      parsed.kind = record.kind;
    }
    if (record.vssId !== undefined) {
      parsed.vssId = record.vssId;
    }
    tracks.push(parsed);
  }
  return tracks;
}

export function validatePlayerMetadataMessage(
  event: MessageEvent,
  expectedVideoId: string | null,
  expectedWindow: Window = window,
): PlayerMetadataDTO | null {
  if (event.source !== expectedWindow || event.origin !== YOUTUBE_ORIGIN) {
    return null;
  }
  if (!event.data || typeof event.data !== 'object' || Array.isArray(event.data)) {
    return null;
  }

  const envelope = event.data as Record<string, unknown>;
  if (envelope.type !== MSG_PLAYER_METADATA) {
    return null;
  }

  const payload = envelope.payload;
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    return null;
  }
  const record = payload as Record<string, unknown>;

  if (typeof record.videoId !== 'string' || !VIDEO_ID_REGEX.test(record.videoId)) {
    return null;
  }
  if (expectedVideoId !== null && record.videoId !== expectedVideoId) {
    return null;
  }

  let channelId: string | null = null;
  if (record.channelId !== null) {
    if (!isShortString(record.channelId, MAX_CHANNEL_STRING)) {
      return null;
    }
    channelId = record.channelId;
  }

  let defaultAudioTrackIndex: number | null = null;
  if (record.defaultAudioTrackIndex !== null) {
    if (
      typeof record.defaultAudioTrackIndex !== 'number' ||
      !Number.isInteger(record.defaultAudioTrackIndex) ||
      record.defaultAudioTrackIndex < 0 ||
      record.defaultAudioTrackIndex >= MAX_TRACKS
    ) {
      return null;
    }
    defaultAudioTrackIndex = record.defaultAudioTrackIndex;
  }

  const captionAudioTracks = parseCaptionAudioTracks(record.captionAudioTracks);
  const streamingAudioTracks = parseStreamingAudioTracks(record.streamingAudioTracks);
  const captionTracks = parseCaptionTracks(record.captionTracks);
  if (!captionAudioTracks || !streamingAudioTracks || !captionTracks) {
    return null;
  }

  return {
    videoId: record.videoId,
    channelId,
    defaultAudioTrackIndex,
    captionAudioTracks,
    streamingAudioTracks,
    captionTracks,
  };
}

export function validateFeedPrefetchMessage(
  event: MessageEvent,
  expectedWindow: Window = window,
): FeedPrefetchItem[] | null {
  if (event.source !== expectedWindow || event.origin !== YOUTUBE_ORIGIN) {
    return null;
  }
  if (!event.data || typeof event.data !== 'object' || Array.isArray(event.data)) {
    return null;
  }

  const envelope = event.data as Record<string, unknown>;
  if (envelope.type !== MSG_FEED_VIDEO_IDS) {
    return null;
  }

  const seen = new Set<string>();
  const result: FeedPrefetchItem[] = [];

  if (Array.isArray(envelope.items)) {
    if (envelope.items.length > MAX_FEED_VIDEO_IDS) {
      return null;
    }
    for (const rawItem of envelope.items) {
      if (!rawItem || typeof rawItem !== 'object' || Array.isArray(rawItem)) {
        return null;
      }
      const record = rawItem as Record<string, unknown>;
      if (typeof record.videoId !== 'string' || !VIDEO_ID_REGEX.test(record.videoId)) {
        return null;
      }
      if (!Array.isArray(record.channelKeys) || record.channelKeys.length > MAX_CHANNEL_KEYS_PER_ITEM) {
        return null;
      }
      const keys: string[] = [];
      for (const key of record.channelKeys) {
        if (!isShortString(key, MAX_CHANNEL_STRING)) {
          return null;
        }
        keys.push(key);
      }
      if (!seen.has(record.videoId)) {
        seen.add(record.videoId);
        result.push({ videoId: record.videoId, channelKeys: keys });
      }
    }
    return result;
  }

  if (Array.isArray(envelope.videoIds)) {
    if (envelope.videoIds.length > MAX_FEED_VIDEO_IDS) {
      return null;
    }
    for (const item of envelope.videoIds) {
      if (typeof item !== 'string' || !VIDEO_ID_REGEX.test(item)) {
        return null;
      }
      if (!seen.has(item)) {
        seen.add(item);
        result.push({ videoId: item, channelKeys: [] });
      }
    }
    return result;
  }

  return null;
}

export function validateFeedVideoIdsMessage(
  event: MessageEvent,
  expectedWindow: Window = window,
): string[] | null {
  const items = validateFeedPrefetchMessage(event, expectedWindow);
  return items ? items.map((item) => item.videoId) : null;
}

export function validateForceOriginalAudioMessage(
  event: MessageEvent,
  expectedVideoId: string | null,
  expectedWindow: Window = window,
): { videoId: string; preferredTrackId: string | null } | null {
  if (event.source !== expectedWindow || event.origin !== YOUTUBE_ORIGIN) {
    return null;
  }
  if (!event.data || typeof event.data !== 'object' || Array.isArray(event.data)) {
    return null;
  }
  const envelope = event.data as Record<string, unknown>;
  if (envelope.type !== MSG_FORCE_ORIGINAL_AUDIO) {
    return null;
  }
  if (typeof envelope.videoId !== 'string' || !VIDEO_ID_REGEX.test(envelope.videoId)) {
    return null;
  }
  if (expectedVideoId !== null && envelope.videoId !== expectedVideoId) {
    return null;
  }
  let preferredTrackId: string | null = null;
  if (envelope.preferredTrackId !== undefined && envelope.preferredTrackId !== null) {
    if (!isShortString(envelope.preferredTrackId)) {
      return null;
    }
    preferredTrackId = envelope.preferredTrackId;
  }
  return { videoId: envelope.videoId, preferredTrackId };
}

export function validateNavigateVideoMessage(
  event: MessageEvent,
  expectedWindow: Window = window,
): string | null {
  if (event.source !== expectedWindow || event.origin !== YOUTUBE_ORIGIN) {
    return null;
  }
  if (!event.data || typeof event.data !== 'object' || Array.isArray(event.data)) {
    return null;
  }
  const envelope = event.data as Record<string, unknown>;
  if (envelope.type !== MSG_NAVIGATE_VIDEO) {
    return null;
  }
  if (typeof envelope.videoId !== 'string' || !VIDEO_ID_REGEX.test(envelope.videoId)) {
    return null;
  }
  return envelope.videoId;
}
