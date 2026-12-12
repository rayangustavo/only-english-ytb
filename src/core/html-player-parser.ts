import { getTrackTypeCode } from './language';
import type {
  CaptionAudioTrackInput,
  CaptionTrackInput,
  PlayerAudioTrackInput,
  PlayerMetadataDTO,
} from './types';

const MAX_TRACKS = 100;
const PLAYER_RESPONSE_MARKERS = [
  'var ytInitialPlayerResponse = ',
  'window["ytInitialPlayerResponse"] = ',
  'ytInitialPlayerResponse = ',
];

export function hasAudioMetadataSignal(dto: PlayerMetadataDTO): boolean {
  if (dto.streamingAudioTracks.length > 0 || dto.captionTracks.length > 0) {
    return true;
  }
  return dto.captionAudioTracks.some(
    (track) => typeof track.audioTrackId === 'string' && track.audioTrackId.length > 0,
  );
}

export function toPlayerMetadataDTOFromRaw(
  raw: unknown,
  expectedVideoId: string,
): PlayerMetadataDTO | null {
  if (!raw || typeof raw !== 'object') {
    return null;
  }
  const obj = raw as Record<string, unknown>;
  const videoDetails = obj.videoDetails as Record<string, unknown> | undefined;
  const videoId = typeof videoDetails?.videoId === 'string' ? videoDetails.videoId : null;
  if (videoId !== expectedVideoId) {
    return null;
  }

  const channelId =
    typeof videoDetails?.channelId === 'string' && videoDetails.channelId.length > 0
      ? videoDetails.channelId.slice(0, 128)
      : null;

  const streamingData = obj.streamingData as Record<string, unknown> | undefined;
  const adaptiveFormats = Array.isArray(streamingData?.adaptiveFormats)
    ? streamingData.adaptiveFormats
    : [];

  const seenStreamingIds = new Set<string>();
  const priorityStreaming: PlayerAudioTrackInput[] = [];
  const otherStreaming: PlayerAudioTrackInput[] = [];

  for (const format of adaptiveFormats) {
    if (!format || typeof format !== 'object') {
      continue;
    }
    const audioTrack = (format as Record<string, unknown>).audioTrack as
      | Record<string, unknown>
      | undefined;
    if (!audioTrack || typeof audioTrack.id !== 'string' || audioTrack.id.length === 0) {
      continue;
    }
    const trimmedId = audioTrack.id.slice(0, 64);
    if (seenStreamingIds.has(trimmedId)) {
      continue;
    }
    seenStreamingIds.add(trimmedId);

    const entry: PlayerAudioTrackInput = { id: trimmedId };
    if (typeof audioTrack.audioIsDefault === 'boolean') {
      entry.audioIsDefault = audioTrack.audioIsDefault;
    }
    if (typeof audioTrack.isAutoDubbed === 'boolean') {
      entry.isAutoDubbed = audioTrack.isAutoDubbed;
    }

    if (entry.isAutoDubbed !== true && getTrackTypeCode(trimmedId) === '4') {
      priorityStreaming.push(entry);
    } else {
      otherStreaming.push(entry);
    }
  }
  const streamingAudioTracks = [...priorityStreaming, ...otherStreaming].slice(0, MAX_TRACKS);

  const captions = obj.captions as Record<string, unknown> | undefined;
  const tracklist = captions?.playerCaptionsTracklistRenderer as
    | Record<string, unknown>
    | undefined;

  const rawDefaultIndex = tracklist?.defaultAudioTrackIndex;
  const defaultAudioTrackIndex =
    typeof rawDefaultIndex === 'number' &&
    Number.isInteger(rawDefaultIndex) &&
    rawDefaultIndex >= 0 &&
    rawDefaultIndex < MAX_TRACKS
      ? rawDefaultIndex
      : null;

  const captionAudioTracks: CaptionAudioTrackInput[] = [];
  if (Array.isArray(tracklist?.audioTracks)) {
    for (const item of tracklist.audioTracks) {
      if (captionAudioTracks.length >= MAX_TRACKS) {
        break;
      }
      if (!item || typeof item !== 'object') {
        captionAudioTracks.push({});
        continue;
      }
      const id = (item as Record<string, unknown>).audioTrackId;
      if (typeof id === 'string' && id.length > 0) {
        captionAudioTracks.push({ audioTrackId: id.slice(0, 64) });
      } else {
        captionAudioTracks.push({});
      }
    }
  }

  const priorityCaptions: CaptionTrackInput[] = [];
  const otherCaptions: CaptionTrackInput[] = [];
  if (Array.isArray(tracklist?.captionTracks)) {
    for (const item of tracklist.captionTracks) {
      if (!item || typeof item !== 'object') {
        continue;
      }
      const record = item as Record<string, unknown>;
      const entry: CaptionTrackInput = {};
      if (typeof record.languageCode === 'string' && record.languageCode.length > 0) {
        entry.languageCode = record.languageCode.slice(0, 64);
      }
      if (typeof record.kind === 'string' && record.kind.length > 0) {
        entry.kind = record.kind.slice(0, 64);
      }
      if (typeof record.vssId === 'string' && record.vssId.length > 0) {
        entry.vssId = record.vssId.slice(0, 64);
      }
      const isAsr =
        entry.kind === 'asr' || (typeof entry.vssId === 'string' && entry.vssId.startsWith('a.'));
      if (isAsr) {
        priorityCaptions.push(entry);
      } else {
        otherCaptions.push(entry);
      }
    }
  }
  const captionTracks = [...priorityCaptions, ...otherCaptions].slice(0, MAX_TRACKS);

  return {
    videoId,
    channelId,
    defaultAudioTrackIndex,
    captionAudioTracks,
    streamingAudioTracks,
    captionTracks,
  };
}

function extractBalancedJsonObject(source: string, startBraceIndex: number): string | null {
  if (source[startBraceIndex] !== '{') {
    return null;
  }

  let depth = 0;
  let inString = false;
  let escaped = false;

  for (let i = startBraceIndex; i < source.length; i++) {
    const ch = source[i];
    if (inString) {
      if (escaped) {
        escaped = false;
      } else if (ch === '\\') {
        escaped = true;
      } else if (ch === '"') {
        inString = false;
      }
      continue;
    }

    if (ch === '"') {
      inString = true;
    } else if (ch === '{') {
      depth += 1;
    } else if (ch === '}') {
      depth -= 1;
      if (depth === 0) {
        return source.slice(startBraceIndex, i + 1);
      }
    }
  }

  return null;
}

export function extractPlayerResponseFromWatchHtml(
  html: string,
  expectedVideoId: string,
): PlayerMetadataDTO | null {
  for (const marker of PLAYER_RESPONSE_MARKERS) {
    let searchFrom = 0;
    while (searchFrom < html.length) {
      const markerIndex = html.indexOf(marker, searchFrom);
      if (markerIndex === -1) {
        break;
      }
      const braceStart = html.indexOf('{', markerIndex + marker.length - 1);
      if (braceStart === -1) {
        break;
      }
      const jsonText = extractBalancedJsonObject(html, braceStart);
      if (jsonText) {
        try {
          const parsed: unknown = JSON.parse(jsonText);
          const dto = toPlayerMetadataDTOFromRaw(parsed, expectedVideoId);
          if (dto) {
            return dto;
          }
        } catch {
          // Continue scanning if this match was not valid JSON.
        }
      }
      searchFrom = markerIndex + marker.length;
    }
  }
  return null;
}
