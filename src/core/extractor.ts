import { extractLanguageFromTrackId, extractPrimarySubtag, getTrackTypeCode } from './language';
import type { AudioLanguageSignal, PlayerMetadataDTO } from './types';

// YouTube audioTrackId suffixes observed empirically:
// .4 = original creator audio, .3 = manual dub, .10 = AI auto-dub.
const ORIGINAL_TRACK_SUFFIX = '4';
const AUTO_DUB_TRACK_SUFFIX = '10';

export function extractAudioLanguageSignal(input: PlayerMetadataDTO): AudioLanguageSignal {
  const autoDubbedTrackIds = new Set<string>();
  for (const track of input.streamingAudioTracks) {
    const id = track.id.trim();
    if (track.isAutoDubbed === true || getTrackTypeCode(id) === AUTO_DUB_TRACK_SUFFIX) {
      autoDubbedTrackIds.add(id);
    }
  }

  const defaultIndex = input.defaultAudioTrackIndex;
  if (
    typeof defaultIndex === 'number' &&
    Number.isInteger(defaultIndex) &&
    defaultIndex >= 0 &&
    defaultIndex < input.captionAudioTracks.length
  ) {
    const defaultAudioTrack = input.captionAudioTracks[defaultIndex];
    const trackId = defaultAudioTrack?.audioTrackId?.trim();
    if (
      trackId &&
      !autoDubbedTrackIds.has(trackId) &&
      getTrackTypeCode(trackId) !== AUTO_DUB_TRACK_SUFFIX
    ) {
      const rawCode = extractLanguageFromTrackId(trackId);
      if (extractPrimarySubtag(rawCode) !== null) {
        const source =
          getTrackTypeCode(trackId) === ORIGINAL_TRACK_SUFFIX
            ? 'audio_track_original'
            : 'audio_track_default_index';
        return { rawCode, source };
      }
    }
  }

  const originalStreamingMatches = new Map<string, string>();
  for (const track of input.streamingAudioTracks) {
    if (track.isAutoDubbed === true) {
      continue;
    }
    if (getTrackTypeCode(track.id) !== ORIGINAL_TRACK_SUFFIX) {
      continue;
    }
    const rawCode = extractLanguageFromTrackId(track.id);
    const primary = extractPrimarySubtag(rawCode);
    if (primary !== null && rawCode !== null && !originalStreamingMatches.has(primary)) {
      originalStreamingMatches.set(primary, rawCode);
    }
  }

  if (originalStreamingMatches.size === 1) {
    const firstRawCode = originalStreamingMatches.values().next().value ?? null;
    if (firstRawCode !== null) {
      return { rawCode: firstRawCode, source: 'audio_track_original' };
    }
  }

  const asrLanguages = new Map<string, string>();
  for (const track of input.captionTracks) {
    const isAsr =
      track.kind === 'asr' || (typeof track.vssId === 'string' && track.vssId.startsWith('a.'));
    if (!isAsr) {
      continue;
    }
    const rawCode = track.languageCode?.trim() ?? null;
    const primary = extractPrimarySubtag(rawCode);
    if (primary !== null && rawCode !== null && !asrLanguages.has(primary)) {
      asrLanguages.set(primary, rawCode);
    }
  }

  if (asrLanguages.size === 1) {
    const firstAsrCode = asrLanguages.values().next().value ?? null;
    if (firstAsrCode !== null) {
      return { rawCode: firstAsrCode, source: 'caption_asr_single' };
    }
  }

  return { rawCode: null, source: 'none' };
}
