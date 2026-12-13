import { normalizeChannelKey } from './language';
import type { ReplacementVideoCandidate } from './types';

const VIDEO_ID_REGEX = /^[A-Za-z0-9_-]{11}$/;
const INITIAL_DATA_MARKERS = [
  'var ytInitialData = ',
  'window["ytInitialData"] = ',
  'ytInitialData = ',
];
const MAX_WALK_NODES = 25_000;
const ALLOWED_AVATAR_PREFIXES = [
  'https://yt3.ggpht.com/',
  'https://yt3.googleusercontent.com/',
];

function extractBalancedJson(source: string, startBrace: number): string | null {
  if (source[startBrace] !== '{') {
    return null;
  }
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let i = startBrace; i < source.length; i++) {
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
        return source.slice(startBrace, i + 1);
      }
    }
  }
  return null;
}

function readText(node: unknown): string | null {
  if (!node || typeof node !== 'object') {
    return null;
  }
  const obj = node as Record<string, unknown>;
  if (typeof obj.simpleText === 'string' && obj.simpleText.trim().length > 0) {
    return obj.simpleText.trim();
  }
  if (typeof obj.content === 'string' && obj.content.trim().length > 0) {
    return obj.content.trim();
  }
  if (Array.isArray(obj.runs)) {
    const joined = obj.runs
      .map((r) => (r && typeof r === 'object' ? (r as Record<string, unknown>).text : ''))
      .filter((t): t is string => typeof t === 'string')
      .join('')
      .trim();
    return joined.length > 0 ? joined : null;
  }
  return null;
}

function sanitizeAvatarUrl(raw: unknown): string | null {
  if (typeof raw !== 'string') {
    return null;
  }
  const trimmed = raw.trim();
  if (trimmed.length === 0 || trimmed.length > 512) {
    return null;
  }
  for (const prefix of ALLOWED_AVATAR_PREFIXES) {
    if (trimmed.startsWith(prefix)) {
      return trimmed;
    }
  }
  return null;
}

function parseVideoRenderer(vr: Record<string, unknown>): ReplacementVideoCandidate | null {
  const videoId = vr.videoId;
  if (typeof videoId !== 'string' || !VIDEO_ID_REGEX.test(videoId)) {
    return null;
  }

  // Skip livestreams and upcoming premieres (they lack a normal durationText).
  const durationText = readText(vr.lengthText);
  if (!durationText || /live/i.test(durationText)) {
    return null;
  }

  const title = readText(vr.title);
  if (!title) {
    return null;
  }

  const ownerBlock = (vr.ownerText ?? vr.longBylineText ?? vr.shortBylineText) as
    | Record<string, unknown>
    | undefined;
  const channelName = readText(ownerBlock) ?? 'YouTube';

  const channelKeys = new Set<string>();
  let channelUrl: string | null = null;
  if (ownerBlock && Array.isArray(ownerBlock.runs)) {
    for (const run of ownerBlock.runs) {
      if (!run || typeof run !== 'object') {
        continue;
      }
      const nav = (run as Record<string, unknown>).navigationEndpoint as
        | Record<string, unknown>
        | undefined;
      const ep = nav?.browseEndpoint as Record<string, unknown> | undefined;
      if (ep) {
        if (typeof ep.browseId === 'string') {
          const norm = normalizeChannelKey(ep.browseId);
          if (norm) {
            channelKeys.add(norm);
          }
          if (!channelUrl && ep.browseId.startsWith('UC')) {
            channelUrl = `/channel/${ep.browseId}`;
          }
        }
        if (typeof ep.canonicalBaseUrl === 'string' && ep.canonicalBaseUrl.startsWith('/')) {
          const norm = normalizeChannelKey(ep.canonicalBaseUrl);
          if (norm) {
            channelKeys.add(norm);
          }
          channelUrl = ep.canonicalBaseUrl.slice(0, 128);
        }
      }
    }
  }

  let avatarUrl: string | null = null;
  const ctrs = vr.channelThumbnailSupportedRenderers as Record<string, unknown> | undefined;
  const ctwl = ctrs?.channelThumbnailWithLinkRenderer as Record<string, unknown> | undefined;
  const cThumb = ctwl?.thumbnail as Record<string, unknown> | undefined;
  if (Array.isArray(cThumb?.thumbnails) && cThumb.thumbnails.length > 0) {
    const first = cThumb.thumbnails[0] as Record<string, unknown> | undefined;
    avatarUrl = sanitizeAvatarUrl(first?.url);
  }

  const viewsText = readText(vr.shortViewCountText) ?? readText(vr.viewCountText);
  const publishedText = readText(vr.publishedTimeText);

  return {
    videoId,
    title: title.slice(0, 160),
    channelName: channelName.slice(0, 80),
    channelUrl,
    channelKeys: Array.from(channelKeys).slice(0, 4),
    avatarUrl,
    durationText: durationText.slice(0, 20),
    viewsText: viewsText ? viewsText.slice(0, 40) : null,
    publishedText: publishedText ? publishedText.slice(0, 40) : null,
  };
}

export function extractSearchCandidatesFromInitialData(
  raw: unknown,
  maxItems = 20,
): ReplacementVideoCandidate[] {
  if (!raw || typeof raw !== 'object') {
    return [];
  }

  const results: ReplacementVideoCandidate[] = [];
  const seen = new Set<string>();
  const stack: unknown[] = [raw];
  let visited = 0;

  while (stack.length > 0 && results.length < maxItems && visited < MAX_WALK_NODES) {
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
    if (record.videoRenderer && typeof record.videoRenderer === 'object') {
      const parsed = parseVideoRenderer(record.videoRenderer as Record<string, unknown>);
      if (parsed && !seen.has(parsed.videoId)) {
        seen.add(parsed.videoId);
        results.push(parsed);
      }
      continue;
    }

    const values = Object.values(record);
    for (let i = values.length - 1; i >= 0; i--) {
      const val = values[i];
      if (val && typeof val === 'object') {
        stack.push(val);
      }
    }
  }

  return results;
}

export function extractSearchCandidatesFromHtml(
  html: string,
  maxItems = 20,
): ReplacementVideoCandidate[] {
  for (const marker of INITIAL_DATA_MARKERS) {
    const markerIdx = html.indexOf(marker);
    if (markerIdx === -1) {
      continue;
    }
    const braceStart = html.indexOf('{', markerIdx + marker.length - 1);
    if (braceStart === -1) {
      continue;
    }
    const jsonText = extractBalancedJson(html, braceStart);
    if (!jsonText) {
      continue;
    }
    try {
      const parsed: unknown = JSON.parse(jsonText);
      const items = extractSearchCandidatesFromInitialData(parsed, maxItems);
      if (items.length > 0) {
        return items;
      }
    } catch {
      // Try next marker if JSON parsing failed.
    }
  }
  return [];
}
