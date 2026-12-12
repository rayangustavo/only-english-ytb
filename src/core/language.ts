import type { LanguageClass } from './types';

const PRIMARY_SUBTAG_REGEX = /^[a-z]{2,3}$/;
const UNDETERMINED_SUBTAGS = new Set(['und', 'zxx', 'mul', 'mis']);

export function extractLanguageFromTrackId(trackId: string | null | undefined): string | null {
  if (typeof trackId !== 'string') {
    return null;
  }
  const trimmed = trackId.trim();
  if (trimmed.length === 0) {
    return null;
  }
  const dotIndex = trimmed.lastIndexOf('.');
  const candidate = dotIndex === -1 ? trimmed : trimmed.slice(0, dotIndex).trim();
  return candidate.length > 0 ? candidate : null;
}

export function getTrackTypeCode(trackId: string | null | undefined): string | null {
  if (typeof trackId !== 'string') {
    return null;
  }
  const trimmed = trackId.trim();
  const dotIndex = trimmed.lastIndexOf('.');
  if (dotIndex === -1 || dotIndex === trimmed.length - 1) {
    return null;
  }
  const suffix = trimmed.slice(dotIndex + 1).trim();
  return suffix.length > 0 ? suffix : null;
}

export function extractPrimarySubtag(rawCode: string | null | undefined): string | null {
  if (typeof rawCode !== 'string') {
    return null;
  }
  const trimmed = rawCode.trim().toLowerCase();
  if (trimmed.length === 0) {
    return null;
  }
  const primary = trimmed.split(/[-_]/)[0] ?? '';
  if (!PRIMARY_SUBTAG_REGEX.test(primary) || UNDETERMINED_SUBTAGS.has(primary)) {
    return null;
  }
  return primary;
}

export function normalizeLanguageTag(rawCode: string | null | undefined): LanguageClass {
  const primary = extractPrimarySubtag(rawCode);
  if (primary === null) {
    return 'unknown';
  }
  if (primary === 'en') {
    return 'english';
  }
  if (primary === 'pt') {
    return 'portuguese';
  }
  return 'other';
}

export function normalizeChannelKey(value: string | null | undefined): string | null {
  if (typeof value !== 'string') {
    return null;
  }
  let cleaned = value.trim();
  if (cleaned.length === 0) {
    return null;
  }

  cleaned = cleaned.replace(/^https?:\/\/(?:www\.)?youtube\.com/i, '');
  const queryIndex = cleaned.indexOf('?');
  if (queryIndex !== -1) {
    cleaned = cleaned.slice(0, queryIndex);
  }
  const hashIndex = cleaned.indexOf('#');
  if (hashIndex !== -1) {
    cleaned = cleaned.slice(0, hashIndex);
  }
  cleaned = cleaned.replace(/\/+$/, '');

  if (cleaned.startsWith('/channel/')) {
    const id = cleaned.slice('/channel/'.length).split('/')[0] ?? '';
    return id.length > 0 ? id : null;
  }
  if (cleaned.startsWith('/@')) {
    const handle = cleaned.slice(1).split('/')[0] ?? '';
    return handle.length > 1 ? handle.toLowerCase() : null;
  }
  if (cleaned.startsWith('@')) {
    const handle = cleaned.split('/')[0] ?? '';
    return handle.length > 1 ? handle.toLowerCase() : null;
  }
  if (cleaned.startsWith('/')) {
    const segment = cleaned.slice(1).split('/')[0] ?? '';
    return segment.length > 0 ? segment.toLowerCase() : null;
  }
  return cleaned;
}
