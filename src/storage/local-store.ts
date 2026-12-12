import { DEFAULT_FILTER_POLICY } from '../core/filter';
import { normalizeChannelKey } from '../core/language';
import type { ClassificationResult, FilterPolicy, LanguageClass, SignalSource } from '../core/types';

export const SETTINGS_STORAGE_KEY = 'oey_settings_v1';
export const CACHE_STORAGE_KEY = 'oey_video_cache_v1';
export const CHANNEL_STRIKES_STORAGE_KEY = 'oey_channel_strikes_v1';
export const DEFAULT_MAX_CACHE_ENTRIES = 2000;
export const DEFAULT_FLUSH_DELAY_MS = 500;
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

export interface LocalStoreOptions {
  maxCacheEntries?: number;
  flushDelayMs?: number;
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

  // Keep the newest maxEntries, then insert oldest-first so Map iteration order is O(1) LRU.
  entries.sort((a, b) => b[1].updatedAt - a[1].updatedAt);
  const retained = entries.slice(0, maxEntries).reverse();
  for (const [videoId, entry] of retained) {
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
  private readonly flushDelayMs: number;
  private settings: FilterPolicy = {
    ...DEFAULT_FILTER_POLICY,
    allowedChannelIds: [],
    blockedChannelIds: [],
  };
  private cache = new Map<string, CachedVideoEntry>();
  private channelStrikes = new Map<string, string[]>();
  private dirtySettings = false;
  private dirtyCache = false;
  private dirtyStrikes = false;
  private flushTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(
    backend: StorageBackend = createChromeLocalBackend(),
    maxCacheEntriesOrOptions: number | LocalStoreOptions = DEFAULT_MAX_CACHE_ENTRIES,
  ) {
    this.backend = backend;
    if (typeof maxCacheEntriesOrOptions === 'number') {
      this.maxCacheEntries = Math.max(1, maxCacheEntriesOrOptions);
      this.flushDelayMs = DEFAULT_FLUSH_DELAY_MS;
    } else {
      this.maxCacheEntries = Math.max(
        1,
        maxCacheEntriesOrOptions.maxCacheEntries ?? DEFAULT_MAX_CACHE_ENTRIES,
      );
      this.flushDelayMs = Math.max(0, maxCacheEntriesOrOptions.flushDelayMs ?? DEFAULT_FLUSH_DELAY_MS);
    }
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
    this.dirtySettings = false;
    this.dirtyCache = false;
    this.dirtyStrikes = false;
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
    this.dirtySettings = true;
    await this.flush();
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
    for (const key of toAllow) {
      if (this.channelStrikes.delete(key)) {
        this.dirtyStrikes = true;
      }
    }

    this.settings = sanitizeSettings({
      ...this.settings,
      allowedChannelIds: allowed,
      blockedChannelIds: blocked,
    });
    this.dirtySettings = true;
    await this.flush();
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
    this.dirtySettings = true;
    await this.flush();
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
        this.channelStrikes.delete(key);
        this.channelStrikes.set(key, next);
        strikesUpdated = true;
        if (next.length >= AUTO_BLOCK_CHANNEL_THRESHOLD) {
          newlyBlocked.push(key);
        }
      }
    }

    while (this.channelStrikes.size > MAX_CHANNEL_LIST_SIZE) {
      const oldestKey = this.channelStrikes.keys().next().value;
      if (oldestKey === undefined) {
        break;
      }
      this.channelStrikes.delete(oldestKey);
    }

    if (newlyBlocked.length > 0) {
      this.settings = sanitizeSettings({
        ...this.settings,
        blockedChannelIds: [...this.settings.blockedChannelIds, ...newlyBlocked],
      });
      this.dirtySettings = true;
    }

    if (strikesUpdated) {
      this.dirtyStrikes = true;
    }

    if (newlyBlocked.length > 0) {
      await this.flush();
    } else if (strikesUpdated) {
      await this.scheduleFlush();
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
    const nextRawCode =
      classification.rawCode === null ? null : classification.rawCode.slice(0, 32);

    const isUnchanged =
      existing !== undefined &&
      existing.language === classification.language &&
      existing.rawCode === nextRawCode &&
      existing.source === classification.source &&
      existing.channelId === resolvedChannelId;

    const nextEntry: CachedVideoEntry = {
      language: classification.language,
      rawCode: nextRawCode,
      source: classification.source,
      channelId: resolvedChannelId,
      updatedAt: now,
    };

    // Re-insert at Map tail to maintain O(1) LRU order.
    this.cache.delete(videoId);
    this.cache.set(videoId, nextEntry);
    this.evictOverflow();

    if (isUnchanged) {
      return;
    }

    this.dirtyCache = true;
    await this.scheduleFlush();
  }

  async flush(): Promise<void> {
    if (this.flushTimer !== null) {
      clearTimeout(this.flushTimer);
      this.flushTimer = null;
    }

    if (!this.dirtySettings && !this.dirtyCache && !this.dirtyStrikes) {
      return;
    }

    const updates: Record<string, unknown> = {};
    if (this.dirtySettings) {
      updates[SETTINGS_STORAGE_KEY] = this.settings;
      this.dirtySettings = false;
    }
    if (this.dirtyCache) {
      updates[CACHE_STORAGE_KEY] = Object.fromEntries(this.cache.entries());
      this.dirtyCache = false;
    }
    if (this.dirtyStrikes) {
      updates[CHANNEL_STRIKES_STORAGE_KEY] = Object.fromEntries(this.channelStrikes.entries());
      this.dirtyStrikes = false;
    }

    await this.backend.set(updates);
  }

  private async scheduleFlush(): Promise<void> {
    if (this.flushDelayMs === 0) {
      await this.flush();
      return;
    }
    if (this.flushTimer !== null) {
      return;
    }
    this.flushTimer = setTimeout(() => {
      this.flushTimer = null;
      void this.flush();
    }, this.flushDelayMs);
  }

  private evictOverflow(): void {
    while (this.cache.size > this.maxCacheEntries) {
      const oldestKey = this.cache.keys().next().value;
      if (oldestKey === undefined) {
        break;
      }
      this.cache.delete(oldestKey);
    }
  }
}
