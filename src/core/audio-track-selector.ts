import {
  extractLanguageFromTrackId,
  getTrackTypeCode,
  normalizeLanguageTag,
} from './language';
import type { LanguageClass, PlayerMetadataDTO } from './types';

export interface InspectedPlayerAudioTrack {
  id: string | null;
  name: string | null;
  language: LanguageClass;
  isAutoDubbed: boolean;
  isOriginal: boolean;
}

const TRACK_ID_PATTERN = /^[a-z]{2,3}(?:-[A-Za-z0-9]{2,8})*\.\d+$/i;
const XTAGS_LANG_PATTERN = /(?:^|:)lang=([a-z]{2,3}(?:-[A-Za-z0-9]{2,8})*)/i;
const AUTO_DUB_NAME_PATTERN = /\bauto[-\s]?dub|\bdublad[oa]\s+automaticamente|\bdublad[oa]\s+por\s+ia\b/i;
const ORIGINAL_NAME_PATTERN = /\boriginal\b/i;
const ENGLISH_NAME_PATTERN = /\benglish\b|\bingl[eê]s\b/i;
const PORTUGUESE_NAME_PATTERN = /\bportuguese\b|\bportugu[eê]s\b/i;

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function collectCandidateRecords(rawTrack: unknown): Record<string, unknown>[] {
  if (!isRecord(rawTrack)) {
    return [];
  }
  const records: Record<string, unknown>[] = [rawTrack];
  // YouTube's minified player track objects often wrap metadata inside a 1-2 char sub-object key.
  for (const val of Object.values(rawTrack)) {
    if (isRecord(val)) {
      records.push(val);
    }
  }
  return records;
}

function inferLanguageFromName(name: string | null): LanguageClass {
  if (!name) {
    return 'unknown';
  }
  if (ENGLISH_NAME_PATTERN.test(name)) {
    return 'english';
  }
  if (PORTUGUESE_NAME_PATTERN.test(name)) {
    return 'portuguese';
  }
  return 'unknown';
}

export function inspectPlayerAudioTrack(rawTrack: unknown): InspectedPlayerAudioTrack {
  const records = collectCandidateRecords(rawTrack);
  let structuredId: string | null = null;
  let fallbackId: string | null = null;
  let name: string | null = null;
  let xtags: string | null = null;
  let isAutoDubbedFlag: boolean | null = null;
  let isOriginalFlag: boolean | null = null;

  for (const rec of records) {
    for (const rawId of [rec.id, rec.audioTrackId]) {
      if (typeof rawId !== 'string') {
        continue;
      }
      const trimmed = rawId.trim();
      if (trimmed.length === 0) {
        continue;
      }
      if (structuredId === null && TRACK_ID_PATTERN.test(trimmed)) {
        structuredId = trimmed;
      } else if (fallbackId === null) {
        fallbackId = trimmed;
      }
    }
    if (name === null) {
      if (typeof rec.displayName === 'string' && rec.displayName.trim().length > 0) {
        name = rec.displayName.trim();
      } else if (typeof rec.name === 'string' && rec.name.trim().length > 0) {
        name = rec.name.trim();
      }
    }
    if (xtags === null && typeof rec.xtags === 'string' && rec.xtags.length > 0) {
      xtags = rec.xtags;
    }
    if (isAutoDubbedFlag === null && typeof rec.isAutoDubbed === 'boolean') {
      isAutoDubbedFlag = rec.isAutoDubbed;
    }
    if (isOriginalFlag === null && typeof rec.isOriginal === 'boolean') {
      isOriginalFlag = rec.isOriginal;
    }
  }

  let id = structuredId;
  if (id === null) {
    for (const rec of records) {
      for (const val of Object.values(rec)) {
        if (typeof val === 'string' && TRACK_ID_PATTERN.test(val.trim())) {
          id = val.trim();
          break;
        }
      }
      if (id !== null) {
        break;
      }
    }
  }
  if (id === null) {
    id = fallbackId;
  }

  const trackTypeCode = getTrackTypeCode(id);
  const xtagsHasOriginal = xtags !== null && /(?:^|:)acont=original(?::|$)/i.test(xtags);
  const xtagsHasAutoDub = xtags !== null && /(?:^|:)acont=dubbed-auto(?::|$)/i.test(xtags);
  const xtagsLang = xtags !== null ? (XTAGS_LANG_PATTERN.exec(xtags)?.[1] ?? null) : null;

  const isAutoDubbed =
    isAutoDubbedFlag === true ||
    xtagsHasAutoDub ||
    (name !== null && AUTO_DUB_NAME_PATTERN.test(name));

  const isOriginal =
    !isAutoDubbed &&
    (isOriginalFlag === true ||
      trackTypeCode === '4' ||
      xtagsHasOriginal ||
      (name !== null && ORIGINAL_NAME_PATTERN.test(name)));

  let language = normalizeLanguageTag(extractLanguageFromTrackId(id));
  if (language === 'unknown' && xtagsLang !== null) {
    language = normalizeLanguageTag(xtagsLang);
  }
  if (language === 'unknown') {
    language = inferLanguageFromName(name);
  }

  return {
    id,
    name,
    language,
    isAutoDubbed,
    isOriginal,
  };
}

function scoreEnglishCandidate(
  inspected: InspectedPlayerAudioTrack,
  preferredTrackIdLower: string | null,
): number {
  if (inspected.isAutoDubbed) {
    return 0;
  }
  if (
    preferredTrackIdLower !== null &&
    inspected.id !== null &&
    inspected.id.toLowerCase() === preferredTrackIdLower
  ) {
    return 100;
  }
  if (inspected.language !== 'english') {
    return 0;
  }
  if (inspected.isOriginal) {
    return 80;
  }
  return 50;
}

export function selectOriginalEnglishAudioTrack<T>(
  currentTrack: unknown,
  availableTracks: readonly T[],
  preferredTrackId: string | null = null,
): T | null {
  if (!Array.isArray(availableTracks) || availableTracks.length < 2) {
    return null;
  }

  const preferredLower =
    typeof preferredTrackId === 'string' && preferredTrackId.trim().length > 0
      ? preferredTrackId.trim().toLowerCase()
      : null;

  let bestTrack: T | null = null;
  let bestInspected: InspectedPlayerAudioTrack | null = null;
  let bestScore = 0;

  for (const track of availableTracks) {
    const inspected = inspectPlayerAudioTrack(track);
    const score = scoreEnglishCandidate(inspected, preferredLower);
    if (score > bestScore) {
      bestScore = score;
      bestTrack = track;
      bestInspected = inspected;
    }
  }

  if (bestTrack === null || bestInspected === null) {
    return null;
  }

  if (currentTrack === bestTrack) {
    return null;
  }

  const currentInspected = inspectPlayerAudioTrack(currentTrack);
  if (
    currentInspected.id !== null &&
    bestInspected.id !== null &&
    currentInspected.id.toLowerCase() === bestInspected.id.toLowerCase()
  ) {
    return null;
  }

  const currentScore = scoreEnglishCandidate(currentInspected, preferredLower);
  if (currentScore >= bestScore && currentScore > 0) {
    return null;
  }

  return bestTrack;
}

export function findPreferredEnglishTrackId(dto: PlayerMetadataDTO): string | null {
  let fallbackEnglishId: string | null = null;

  for (const track of dto.streamingAudioTracks) {
    if (track.isAutoDubbed === true) {
      continue;
    }
    const lang = normalizeLanguageTag(extractLanguageFromTrackId(track.id));
    if (lang !== 'english') {
      continue;
    }
    if (getTrackTypeCode(track.id) === '4') {
      return track.id;
    }
    if (fallbackEnglishId === null) {
      fallbackEnglishId = track.id;
    }
  }

  if (
    dto.defaultAudioTrackIndex !== null &&
    dto.defaultAudioTrackIndex >= 0 &&
    dto.defaultAudioTrackIndex < dto.captionAudioTracks.length
  ) {
    const defaultId = dto.captionAudioTracks[dto.defaultAudioTrackIndex]?.audioTrackId;
    if (defaultId && normalizeLanguageTag(extractLanguageFromTrackId(defaultId)) === 'english') {
      return defaultId;
    }
  }

  return fallbackEnglishId;
}
