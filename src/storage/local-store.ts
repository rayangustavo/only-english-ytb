import { DEFAULT_FILTER_POLICY } from '../core/filter';
import { normalizeChannelKey } from '../core/language';
import type { ClassificationResult, FilterPolicy, LanguageClass, SignalSource } from '../core/types';

export const SETTINGS_STORAGE_KEY = 'oey_settings_v1';
export const CACHE_STORAGE_KEY = 'oey_video_cache_v1';
export const CHANNEL_STRIKES_STORAGE_KEY = 'oey_channel_strikes_v1';
export const DEFAULT_MAX_CACHE_ENTRIES = 2000;
export const AUTO_BLOCK_CHANNEL_THRESHOLD = 2;

const MAX_CHANNEL_LIST_SIZE = 500;
const VIDEO_ID_PATTERN = /^[A-Za-z0-9_-]{11}$/;
const VALID_LANGUAGES = new Set<LanguageClass>(['english', 'portuguese', 'other', 'unknown']);
const VALID_SOURCES = new Set<SignalSource>([
  'audio_track_original',
  'audio_track_default_index',
  'caption_asr_single',
  'none',
]);

export interface CachedVideoEntry {
  language: LanguageClass;
  rawCode: string | null;
  source: SignalSource;
  channelId: string | null;
  updatedAt: number;
}

export interface StorageBackend {
  get(keys: string[]): Promise<Record<string, unknown>>;
  set(items: Record<string, unknown>): Promise<void>;
}

function createChromeLocalBackend(): StorageBackend {
  return {
    get(keys: string[]): Promise<Record<string, unknown>> {
      if (typeof chrome === 'undefined' || !chrome.storage?.local) {
        return Promise.resolve({});
      }
      return new Promise((resolve) => {
        try {
          chrome.storage.local.get(keys, (items) => {
            if (chrome.runtime?.lastError) {
              resolve({});
              return;
            }
            resolve(items ?? {});
          });
        } catch {
          resolve({});
        }
      });
    },
    set(items: Record<string, unknown>): Promise<void> {
      if (typeof chrome === 'undefined' || !chrome.storage?.local) {
        return Promise.resolve();
      }
      return new Promise((resolve) => {
        try {
          chrome.storage.local.set(items, () => {
            resolve();
          });
        } catch {
          resolve();
        }
      });
    },
  };
}

function sanitizeChannelList(raw: unknown): string[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of raw) {
    if (typeof item !== 'string' || item.length > 128) {
      continue;
    }
    const normalized = normalizeChannelKey(item);
    if (normalized !== null && !seen.has(normalized)) {
      seen.add(normalized);
      out.push(normalized);
    }
    if (out.length >= MAX_CHANNEL_LIST_SIZE) {
      break;
    }
  }
  return out;
}

function sanitizeSettings(raw: unknown): FilterPolicy {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_FILTER_POLICY, allowedChannelIds: [], blockedChannelIds: [] };
  }
  const obj = raw as Record<string, unknown>;
  const enabled = typeof obj.enabled === 'boolean' ? obj.enabled : true;
  const allowedChannelIds = sanitizeChannelList(obj.allowedChannelIds);
  const allowedSet = new Set(allowedChannelIds);
  const blockedChannelIds = sanitizeChannelList(obj.blockedChannelIds).filter(
    (id) => !allowedSet.has(id),
  );
  return {
    mode: 'strict',
    enabled,
    allowedChannelIds,
    blockedChannelIds,
  };
}

function sanitizeCache(raw: unknown, maxEntries: number): Map<string, CachedVideoEntry> {
  const result = new Map<string, CachedVideoEntry>();
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return result;
  }

  const entries: Array<[string, CachedVideoEntry]> = [];
  for (const [videoId, value] of Object.entries(raw as Record<string, unknown>)) {
    if (!VIDEO_ID_PATTERN.test(videoId) || !value || typeof value !== 'object') {
      continue;
    }
    const obj = value as Record<string, unknown>;
    const language = obj.language;
    const source = obj.source;
    const rawCode = obj.rawCode;
    const updatedAt = obj.updatedAt;
    const channelId = obj.channelId;

    if (
      typeof language !== 'string' ||
      !VALID_LANGUAGES.has(language as LanguageClass) ||
      typeof source !== 'string' ||
      !VALID_SOURCES.has(source as SignalSource) ||
      (rawCode !== null && typeof rawCode !== 'string') ||
      typeof updatedAt !== 'number' ||
      !Number.isFinite(updatedAt)
    ) {
      continue;
    }

    entries.push([
      videoId,
      {
        language: language as LanguageClass,
        rawCode: rawCode === null ? null : rawCode.slice(0, 32),
        source: source as SignalSource,
        channelId:
          typeof channelId === 'string' && channelId.length > 0 ? channelId.slice(0, 128) : null,
        updatedAt,
      },
    ]);
  }

  entries.sort((a, b) => b[1].updatedAt - a[1].updatedAt);
  for (const [videoId, entry] of entries.slice(0, maxEntries)) {
    result.set(videoId, entry);
  }
  return result;
}

function sanitizeStrikes(raw: unknown): Map<string, string[]> {
  const result = new Map<string, string[]>();
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return result;
  }
  for (const [channelKey, value] of Object.entries(raw as Record<string, unknown>)) {
    if (result.size >= MAX_CHANNEL_LIST_SIZE) {
      break;
    }
    const normalizedKey = normalizeChannelKey(channelKey);
    if (!normalizedKey || !Array.isArray(value)) {
      continue;
    }
    const videoIds: string[] = [];
    for (const id of value) {
      if (typeof id === 'string' && VIDEO_ID_PATTERN.test(id) && !videoIds.includes(id)) {
        videoIds.push(id);
      }
      if (videoIds.length >= 4) {
        break;
      }
    }
    if (videoIds.length > 0) {
      result.set(normalizedKey, videoIds);
    }
  }
  return result;
}

export class LocalStore {
  private readonly backend: StorageBackend;
  private readonly maxCacheEntries: number;
  private settings: FilterPolicy = {
    ...DEFAULT_FILTER_POLICY,
    allowedChannelIds: [],
    blockedChannelIds: [],
  };
  private cache = new Map<string, CachedVideoEntry>();
  private channelStrikes = new Map<string, string[]>();

  constructor(
    backend: StorageBackend = createChromeLocalBackend(),
    maxCacheEntries = DEFAULT_MAX_CACHE_ENTRIES,
  ) {
    this.backend = backend;
    this.maxCacheEntries = Math.max(1, maxCacheEntries);
  }

  async load(): Promise<{ settings: FilterPolicy; cache: Map<string, CachedVideoEntry> }> {
    const stored = await this.backend.get([
      SETTINGS_STORAGE_KEY,
      CACHE_STORAGE_KEY,
      CHANNEL_STRIKES_STORAGE_KEY,
    ]);
    this.settings = sanitizeSettings(stored[SETTINGS_STORAGE_KEY]);
    this.cache = sanitizeCache(stored[CACHE_STORAGE_KEY], this.maxCacheEntries);
    this.channelStrikes = sanitizeStrikes(stored[CHANNEL_STRIKES_STORAGE_KEY]);
    return {
      settings: this.settings,
      cache: this.cache,
    };
  }

  getSettings(): FilterPolicy {
    return this.settings;
  }

  async saveSettings(settings: FilterPolicy): Promise<void> {
    this.settings = sanitizeSettings(settings);
    await this.backend.set({ [SETTINGS_STORAGE_KEY]: this.settings });
  }

  async addAllowedChannels(keys: readonly string[]): Promise<FilterPolicy> {
    const normalized = keys
      .map((k) => normalizeChannelKey(k))
      .filter((k): k is string => k !== null);
    if (normalized.length === 0) {
      return this.settings;
    }

    const toAllow = new Set(normalized);
    const allowed = [...this.settings.allowedChannelIds, ...normalized];
    const blocked = this.settings.blockedChannelIds.filter((id) => !toAllow.has(id));
    let strikesChanged = false;
    for (const key of toAllow) {
      if (this.channelStrikes.delete(key)) {
        strikesChanged = true;
      }
    }

    this.settings = sanitizeSettings({
      ...this.settings,
      allowedChannelIds: allowed,
      blockedChannelIds: blocked,
    });
    const updates: Record<string, unknown> = { [SETTINGS_STORAGE_KEY]: this.settings };
    if (strikesChanged) {
      updates[CHANNEL_STRIKES_STORAGE_KEY] = Object.fromEntries(this.channelStrikes.entries());
    }
    await this.backend.set(updates);
    return this.settings;
  }

  async addBlockedChannels(keys: readonly string[]): Promise<FilterPolicy> {
    const normalized = keys
      .map((k) => normalizeChannelKey(k))
      .filter((k): k is string => k !== null);
    if (normalized.length === 0) {
      return this.settings;
    }

    const toBlock = new Set(normalized);
    const allowed = this.settings.allowedChannelIds.filter((id) => !toBlock.has(id));
    const blocked = [...this.settings.blockedChannelIds, ...normalized];

    this.settings = sanitizeSettings({
      ...this.settings,
      allowedChannelIds: allowed,
      blockedChannelIds: blocked,
    });
    await this.backend.set({ [SETTINGS_STORAGE_KEY]: this.settings });
    return this.settings;
  }

  async recordConfirmedNonEnglishForChannels(
    keys: readonly string[],
    videoId: string,
  ): Promise<boolean> {
    if (!VIDEO_ID_PATTERN.test(videoId) || keys.length === 0) {
      return false;
    }

    const allowedSet = new Set(this.settings.allowedChannelIds);
    const blockedSet = new Set(this.settings.blockedChannelIds);
    const newlyBlocked: string[] = [];
    let strikesUpdated = false;

    for (const rawKey of keys) {
      const key = normalizeChannelKey(rawKey);
      if (!key || allowedSet.has(key) || blockedSet.has(key)) {
        continue;
      }
      const existing = this.channelStrikes.get(key) ?? [];
      if (!existing.includes(videoId)) {
        const next = [...existing, videoId].slice(-4);
        this.channelStrikes.set(key, next);
        strikesUpdated = true;
        if (next.length >= AUTO_BLOCK_CHANNEL_THRESHOLD) {
          newlyBlocked.push(key);
        }
      }
    }

    if (this.channelStrikes.size > MAX_CHANNEL_LIST_SIZE) {
      const excess = this.channelStrikes.size - MAX_CHANNEL_LIST_SIZE;
      let removed = 0;
      for (const k of this.channelStrikes.keys()) {
        this.channelStrikes.delete(k);
        removed += 1;
        if (removed >= excess) {
          break;
        }
      }
    }

    if (newlyBlocked.length > 0) {
      this.settings = sanitizeSettings({
        ...this.settings,
        blockedChannelIds: [...this.settings.blockedChannelIds, ...newlyBlocked],
      });
    }

    if (strikesUpdated || newlyBlocked.length > 0) {
      const updates: Record<string, unknown> = {
        [CHANNEL_STRIKES_STORAGE_KEY]: Object.fromEntries(this.channelStrikes.entries()),
      };
      if (newlyBlocked.length > 0) {
        updates[SETTINGS_STORAGE_KEY] = this.settings;
      }
      await this.backend.set(updates);
    }

    return newlyBlocked.length > 0;
  }

  getCachedEntry(videoId: string): CachedVideoEntry | null {
    return this.cache.get(videoId) ?? null;
  }

  getCachedClassification(videoId: string): ClassificationResult | null {
    const entry = this.cache.get(videoId);
    if (!entry) {
      return null;
    }
    return {
      language: entry.language,
      rawCode: entry.rawCode,
      source: entry.source,
      isReliableAudioSignal: entry.source !== 'none' && entry.language !== 'unknown',
    };
  }

  async setCachedClassification(
    videoId: string,
    classification: ClassificationResult,
    now = Date.now(),
    channelId: string | null = null,
  ): Promise<void> {
    if (!VIDEO_ID_PATTERN.test(videoId)) {
      return;
    }

    const existing = this.cache.get(videoId);
    const resolvedChannelId =
      typeof channelId === 'string' && channelId.length > 0
        ? channelId.slice(0, 128)
        : (existing?.channelId ?? null);

    this.cache.set(videoId, {
      language: classification.language,
      rawCode: classification.rawCode === null ? null : classification.rawCode.slice(0, 32),
      source: classification.source,
      channelId: resolvedChannelId,
      updatedAt: now,
    });

    this.evictOverflow();
    await this.backend.set({ [CACHE_STORAGE_KEY]: Object.fromEntries(this.cache.entries()) });
  }

  private evictOverflow(): void {
    if (this.cache.size <= this.maxCacheEntries) {
      return;
    }
    const sorted = Array.from(this.cache.entries()).sort((a, b) => a[1].updatedAt - b[1].updatedAt);
    const toRemove = this.cache.size - this.maxCacheEntries;
    for (let i = 0; i < toRemove; i++) {
      const pair = sorted[i];
      if (pair) {
        this.cache.delete(pair[0]);
      }
    }
  }
}
