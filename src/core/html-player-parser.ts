import { getTrackTypeCode } from './language';
import type {
  CaptionAudioTrackInput,
  CaptionTrackInput,
  PlayerAudioTrackInput,
  PlayerMetadataDTO,
} from './types';

const MAX_TRACKS = 100;
const MAX_CAPTURED_JSON_CHARS = 2_000_000;
const PLAYER_RESPONSE_MARKERS = [
  'var ytInitialPlayerResponse = ',
  'window["ytInitialPlayerResponse"] = ',
  'ytInitialPlayerResponse = ',
];
const MAX_MARKER_OVERLAP = 48;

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

  const title =
    typeof videoDetails?.title === 'string' && videoDetails.title.trim().length > 0
      ? videoDetails.title.trim().slice(0, 160)
      : null;

  const keywords: string[] = [];
  if (Array.isArray(videoDetails?.keywords)) {
    for (const kw of videoDetails.keywords) {
      if (typeof kw === 'string' && kw.trim().length > 0) {
        keywords.push(kw.trim().slice(0, 48));
      }
      if (keywords.length >= 25) {
        break;
      }
    }
  }

  const microformat = obj.microformat as Record<string, unknown> | undefined;
  const microRenderer = microformat?.playerMicroformatRenderer as
    | Record<string, unknown>
    | undefined;
  const category =
    typeof microRenderer?.category === 'string' && microRenderer.category.trim().length > 0
      ? microRenderer.category.trim().slice(0, 48)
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

  const dto: PlayerMetadataDTO = {
    videoId,
    channelId,
    defaultAudioTrackIndex,
    captionAudioTracks,
    streamingAudioTracks,
    captionTracks,
  };
  if (title !== null) {
    dto.title = title;
  }
  if (category !== null) {
    dto.category = category;
  }
  if (keywords.length > 0) {
    dto.keywords = keywords;
  }
  return dto;
}

export class IncrementalPlayerResponseScanner {
  private readonly expectedVideoId: string;
  private state: 'searching' | 'waiting_brace' | 'capturing' | 'done' = 'searching';
  private searchBuffer = '';
  private capturedChunks: string[] = [];
  private capturedChars = 0;
  private depth = 0;
  private inString = false;
  private escaped = false;
  private result: PlayerMetadataDTO | null = null;

  constructor(expectedVideoId: string) {
    this.expectedVideoId = expectedVideoId;
  }

  isDone(): boolean {
    return this.state === 'done';
  }

  getResult(): PlayerMetadataDTO | null {
    return this.result;
  }

  push(chunk: string): PlayerMetadataDTO | null {
    if (this.state === 'done' || chunk.length === 0) {
      return this.result;
    }

    let remaining = chunk;
    while (remaining.length > 0 && this.state !== 'done') {
      if (this.state === 'searching') {
        const combined = this.searchBuffer + remaining;
        let earliestIndex = -1;
        let matchedLen = 0;

        for (const marker of PLAYER_RESPONSE_MARKERS) {
          const idx = combined.indexOf(marker);
          if (idx !== -1 && (earliestIndex === -1 || idx < earliestIndex)) {
            earliestIndex = idx;
            matchedLen = marker.length;
          }
        }

        if (earliestIndex === -1) {
          this.searchBuffer =
            combined.length > MAX_MARKER_OVERLAP
              ? combined.slice(combined.length - MAX_MARKER_OVERLAP)
              : combined;
          return null;
        }

        this.searchBuffer = '';
        remaining = combined.slice(earliestIndex + matchedLen);
        this.state = 'waiting_brace';
        continue;
      }

      if (this.state === 'waiting_brace') {
        const braceIndex = remaining.indexOf('{');
        if (braceIndex === -1) {
          return null;
        }
        remaining = remaining.slice(braceIndex);
        this.state = 'capturing';
        this.capturedChunks = [];
        this.capturedChars = 0;
        this.depth = 0;
        this.inString = false;
        this.escaped = false;
        continue;
      }

      if (this.state === 'capturing') {
        let closedAt = -1;
        for (let i = 0; i < remaining.length; i++) {
          const ch = remaining[i];
          if (this.inString) {
            if (this.escaped) {
              this.escaped = false;
            } else if (ch === '\\') {
              this.escaped = true;
            } else if (ch === '"') {
              this.inString = false;
            }
            continue;
          }

          if (ch === '"') {
            this.inString = true;
          } else if (ch === '{') {
            this.depth += 1;
          } else if (ch === '}') {
            this.depth -= 1;
            if (this.depth === 0) {
              closedAt = i;
              break;
            }
          }
        }

        if (closedAt === -1) {
          this.capturedChars += remaining.length;
          if (this.capturedChars > MAX_CAPTURED_JSON_CHARS) {
            this.resetToSearching();
            return null;
          }
          this.capturedChunks.push(remaining);
          return null;
        }

        this.capturedChunks.push(remaining.slice(0, closedAt + 1));
        const jsonText = this.capturedChunks.join('');
        const tail = remaining.slice(closedAt + 1);

        try {
          const parsed: unknown = JSON.parse(jsonText);
          const dto = toPlayerMetadataDTOFromRaw(parsed, this.expectedVideoId);
          if (dto) {
            this.result = dto;
            this.state = 'done';
            this.capturedChunks = [];
            return dto;
          }
        } catch {
          // Not valid JSON; continue searching in the remaining stream.
        }

        this.resetToSearching();
        remaining = tail;
      }
    }

    return this.result;
  }

  private resetToSearching(): void {
    this.state = 'searching';
    this.searchBuffer = '';
    this.capturedChunks = [];
    this.capturedChars = 0;
    this.depth = 0;
    this.inString = false;
    this.escaped = false;
  }
}

export function extractPlayerResponseFromWatchHtml(
  html: string,
  expectedVideoId: string,
): PlayerMetadataDTO | null {
  const scanner = new IncrementalPlayerResponseScanner(expectedVideoId);
  return scanner.push(html);
}
