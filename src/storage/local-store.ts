import { BACKUP_FORMAT, BACKUP_VERSION } from '../core/backup';
import { createLockedUnlockState, sanitizeUnlockState } from '../core/discipline';
import { DEFAULT_FILTER_POLICY } from '../core/filter';
import { normalizeChannelKey } from '../core/language';
import {
  createEmptyMetricsState,
  recordHomeVideoMetric as recordMetricInState,
  sanitizeMetricsState,
} from '../core/metrics';
import type {
  ClassificationResult,
  DisciplineUnlockState,
  FilterPolicy,
  HomeMetricOutcome,
  ImmersionMetricsState,
  LanguageClass,
  LocalBackupPayloadV1,
  RecentReplacementEntry,
  ReplacementVideoCandidate,
  SignalSource,
  ValidatedBackupData,
} from '../core/types';

export const SETTINGS_STORAGE_KEY = 'oey_settings_v1';
export const CACHE_STORAGE_KEY = 'oey_video_cache_v1';
export const CHANNEL_STRIKES_STORAGE_KEY = 'oey_channel_strikes_v1';
export const ENGLISH_HITS_STORAGE_KEY = 'oey_en_channel_hits_v1';
export const TOPIC_CACHE_STORAGE_KEY = 'oey_topic_cache_v1';
export const METRICS_STORAGE_KEY = 'oey_daily_metrics_v1';
export const RECENT_REPLACEMENTS_STORAGE_KEY = 'oey_recent_replacements_v1';
export const UNLOCK_STATE_STORAGE_KEY = 'oey_unlock_state_v1';

export const DEFAULT_MAX_CACHE_ENTRIES = 2000;
export const DEFAULT_FLUSH_DELAY_MS = 500;
export const AUTO_BLOCK_CHANNEL_THRESHOLD = 2;
export const LEARNED_ENGLISH_CHANNEL_THRESHOLD = 2;
export const TOPIC_CACHE_TTL_MS = 12 * 60 * 60 * 1000;
export const RECENT_SHOWN_TTL_MS = 48 * 60 * 60 * 1000;

const MAX_CHANNEL_LIST_SIZE = 500;
const MAX_TOPIC_BUCKETS = 40;
const MAX_CANDIDATES_PER_TOPIC = 15;
const MAX_RECENT_REPLACEMENTS = 120;
const VIDEO_ID_PATTERN = /^[A-Za-z0-9_-]{11}$/;
const ALLOWED_AVATAR_PREFIXES = [
  'https://yt3.ggpht.com/',
  'https://yt3.googleusercontent.com/',
];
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
  topicKey: string | null;
  updatedAt: number;
}

export interface CachedTopicEntry {
  updatedAt: number;
  candidates: ReplacementVideoCandidate[];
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
  const enableInlineReplacements =
    typeof obj.enableInlineReplacements === 'boolean' ? obj.enableInlineReplacements : true;
  const forceOriginalEnglishAudio =
    typeof obj.forceOriginalEnglishAudio === 'boolean' ? obj.forceOriginalEnglishAudio : true;
  const autoSkipNonEnglishShorts =
    typeof obj.autoSkipNonEnglishShorts === 'boolean' ? obj.autoSkipNonEnglishShorts : false;
  const allowedChannelIds = sanitizeChannelList(obj.allowedChannelIds);
  const allowedSet = new Set(allowedChannelIds);
  const blockedChannelIds = sanitizeChannelList(obj.blockedChannelIds).filter(
    (id) => !allowedSet.has(id),
  );
  return {
    mode: 'strict',
    enabled,
    enableInlineReplacements,
    forceOriginalEnglishAudio,
    autoSkipNonEnglishShorts,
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
    const topicKey = obj.topicKey;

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
        topicKey:
          typeof topicKey === 'string' && topicKey.length > 0 ? topicKey.slice(0, 48) : null,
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

function sanitizeChannelVideoMap(raw: unknown): Map<string, string[]> {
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

function sanitizeAvatarUrl(raw: unknown): string | null {
  if (typeof raw !== 'string' || raw.length === 0 || raw.length > 512) {
    return null;
  }
  for (const prefix of ALLOWED_AVATAR_PREFIXES) {
    if (raw.startsWith(prefix)) {
      return raw;
    }
  }
  return null;
}

function sanitizeCandidate(raw: unknown): ReplacementVideoCandidate | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return null;
  }
  const obj = raw as Record<string, unknown>;
  if (typeof obj.videoId !== 'string' || !VIDEO_ID_PATTERN.test(obj.videoId)) {
    return null;
  }
  if (typeof obj.title !== 'string' || obj.title.trim().length === 0) {
    return null;
  }
  const channelName =
    typeof obj.channelName === 'string' && obj.channelName.trim().length > 0
      ? obj.channelName.trim().slice(0, 80)
      : 'YouTube';
  const channelUrl =
    typeof obj.channelUrl === 'string' && obj.channelUrl.startsWith('/')
      ? obj.channelUrl.slice(0, 128)
      : null;
  const channelKeys = sanitizeChannelList(obj.channelKeys).slice(0, 4);
  return {
    videoId: obj.videoId,
    title: obj.title.trim().slice(0, 160),
    channelName,
    channelUrl,
    channelKeys,
    avatarUrl: sanitizeAvatarUrl(obj.avatarUrl),
    durationText:
      typeof obj.durationText === 'string' && obj.durationText.length > 0
        ? obj.durationText.slice(0, 20)
        : null,
    viewsText:
      typeof obj.viewsText === 'string' && obj.viewsText.length > 0
        ? obj.viewsText.slice(0, 40)
        : null,
    publishedText:
      typeof obj.publishedText === 'string' && obj.publishedText.length > 0
        ? obj.publishedText.slice(0, 40)
        : null,
  };
}

function sanitizeTopicCache(raw: unknown): Map<string, CachedTopicEntry> {
  const result = new Map<string, CachedTopicEntry>();
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return result;
  }
  const entries: Array<[string, CachedTopicEntry]> = [];
  for (const [topicKey, value] of Object.entries(raw as Record<string, unknown>)) {
    if (!topicKey || topicKey.length > 48 || !value || typeof value !== 'object') {
      continue;
    }
    const obj = value as Record<string, unknown>;
    if (typeof obj.updatedAt !== 'number' || !Number.isFinite(obj.updatedAt)) {
      continue;
    }
    if (!Array.isArray(obj.candidates)) {
      continue;
    }
    const candidates: ReplacementVideoCandidate[] = [];
    for (const item of obj.candidates) {
      const clean = sanitizeCandidate(item);
      if (clean) {
        candidates.push(clean);
      }
      if (candidates.length >= MAX_CANDIDATES_PER_TOPIC) {
        break;
      }
    }
    if (candidates.length > 0) {
      entries.push([topicKey, { updatedAt: obj.updatedAt, candidates }]);
    }
  }
  entries.sort((a, b) => b[1].updatedAt - a[1].updatedAt);
  for (const [key, entry] of entries.slice(0, MAX_TOPIC_BUCKETS).reverse()) {
    result.set(key, entry);
  }
  return result;
}

function sanitizeRecentReplacements(raw: unknown): Map<string, RecentReplacementEntry> {
  const result = new Map<string, RecentReplacementEntry>();
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return result;
  }
  const entries: Array<[string, RecentReplacementEntry]> = [];
  for (const [videoId, value] of Object.entries(raw as Record<string, unknown>)) {
    if (!VIDEO_ID_PATTERN.test(videoId) || !value || typeof value !== 'object' || Array.isArray(value)) {
      continue;
    }
    const obj = value as Record<string, unknown>;
    if (typeof obj.shownAt !== 'number' || !Number.isFinite(obj.shownAt) || obj.shownAt < 0) {
      continue;
    }
    entries.push([videoId, { shownAt: obj.shownAt }]);
  }
  entries.sort((a, b) => b[1].shownAt - a[1].shownAt);
  for (const [id, entry] of entries.slice(0, MAX_RECENT_REPLACEMENTS).reverse()) {
    result.set(id, entry);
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
  private englishChannelHits = new Map<string, string[]>();
  private topicCache = new Map<string, CachedTopicEntry>();
  private recentReplacements = new Map<string, RecentReplacementEntry>();
  private metrics: ImmersionMetricsState = createEmptyMetricsState();
  private unlockState: DisciplineUnlockState = createLockedUnlockState();
  private dirtySettings = false;
  private dirtyCache = false;
  private dirtyStrikes = false;
  private dirtyEnglishHits = false;
  private dirtyTopics = false;
  private dirtyRecentReplacements = false;
  private dirtyMetrics = false;
  private dirtyUnlockState = false;
  private selfEchoPending = new Map<string, number>();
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
      ENGLISH_HITS_STORAGE_KEY,
      TOPIC_CACHE_STORAGE_KEY,
      RECENT_REPLACEMENTS_STORAGE_KEY,
      METRICS_STORAGE_KEY,
      UNLOCK_STATE_STORAGE_KEY,
    ]);
    this.settings = sanitizeSettings(stored[SETTINGS_STORAGE_KEY]);
    this.cache = sanitizeCache(stored[CACHE_STORAGE_KEY], this.maxCacheEntries);
    this.channelStrikes = sanitizeChannelVideoMap(stored[CHANNEL_STRIKES_STORAGE_KEY]);
    this.englishChannelHits = sanitizeChannelVideoMap(stored[ENGLISH_HITS_STORAGE_KEY]);
    this.topicCache = sanitizeTopicCache(stored[TOPIC_CACHE_STORAGE_KEY]);
    this.recentReplacements = sanitizeRecentReplacements(stored[RECENT_REPLACEMENTS_STORAGE_KEY]);
    this.metrics = sanitizeMetricsState(stored[METRICS_STORAGE_KEY]);
    this.unlockState = sanitizeUnlockState(stored[UNLOCK_STATE_STORAGE_KEY]);
    this.dirtySettings = false;
    this.dirtyCache = false;
    this.dirtyStrikes = false;
    this.dirtyEnglishHits = false;
    this.dirtyTopics = false;
    this.dirtyRecentReplacements = false;
    this.dirtyMetrics = false;
    this.dirtyUnlockState = false;
    return {
      settings: this.settings,
      cache: this.cache,
    };
  }

  applyExternalChanges(changes: Record<string, { newValue?: unknown }>): {
    settingsChanged: boolean;
    cacheChanged: boolean;
    cacheCleared: boolean;
    learnedChanged: boolean;
    topicsChanged: boolean;
    metricsChanged: boolean;
    unlockStateChanged: boolean;
  } {
    let settingsChanged = false;
    let cacheChanged = false;
    let cacheCleared = false;
    let learnedChanged = false;
    let topicsChanged = false;
    let metricsChanged = false;
    let unlockStateChanged = false;
    const now = Date.now();

    const isSelfEcho = (key: string): boolean => {
      const ts = this.selfEchoPending.get(key);
      if (ts === undefined) {
        return false;
      }
      this.selfEchoPending.delete(key);
      return now - ts < 1500;
    };

    if (SETTINGS_STORAGE_KEY in changes) {
      this.selfEchoPending.delete(SETTINGS_STORAGE_KEY);
      this.settings = sanitizeSettings(changes[SETTINGS_STORAGE_KEY]?.newValue);
      this.dirtySettings = false;
      settingsChanged = true;
    }
    if (CACHE_STORAGE_KEY in changes) {
      const nextVal = changes[CACHE_STORAGE_KEY]?.newValue;
      const isExplicitEmpty =
        !nextVal || (typeof nextVal === 'object' && Object.keys(nextVal as object).length === 0);
      if (isExplicitEmpty || !isSelfEcho(CACHE_STORAGE_KEY)) {
        const prevSize = this.cache.size;
        this.cache = sanitizeCache(nextVal, this.maxCacheEntries);
        this.dirtyCache = false;
        cacheChanged = true;
        cacheCleared = this.cache.size < prevSize;
      }
    }
    if (CHANNEL_STRIKES_STORAGE_KEY in changes && !isSelfEcho(CHANNEL_STRIKES_STORAGE_KEY)) {
      this.channelStrikes = sanitizeChannelVideoMap(changes[CHANNEL_STRIKES_STORAGE_KEY]?.newValue);
      this.dirtyStrikes = false;
    }
    if (ENGLISH_HITS_STORAGE_KEY in changes) {
      const nextMap = sanitizeChannelVideoMap(changes[ENGLISH_HITS_STORAGE_KEY]?.newValue);
      const shrunk = nextMap.size < this.englishChannelHits.size;
      if (shrunk || !isSelfEcho(ENGLISH_HITS_STORAGE_KEY)) {
        this.englishChannelHits = nextMap;
        this.dirtyEnglishHits = false;
        learnedChanged = true;
      }
    }
    if (TOPIC_CACHE_STORAGE_KEY in changes) {
      const nextVal = changes[TOPIC_CACHE_STORAGE_KEY]?.newValue;
      const isExplicitEmpty =
        !nextVal || (typeof nextVal === 'object' && Object.keys(nextVal as object).length === 0);
      if (isExplicitEmpty || !isSelfEcho(TOPIC_CACHE_STORAGE_KEY)) {
        this.topicCache = sanitizeTopicCache(nextVal);
        this.dirtyTopics = false;
        topicsChanged = true;
      }
    }
    if (RECENT_REPLACEMENTS_STORAGE_KEY in changes && !isSelfEcho(RECENT_REPLACEMENTS_STORAGE_KEY)) {
      this.recentReplacements = sanitizeRecentReplacements(
        changes[RECENT_REPLACEMENTS_STORAGE_KEY]?.newValue,
      );
      this.dirtyRecentReplacements = false;
    }
    if (METRICS_STORAGE_KEY in changes) {
      const nextMetrics = sanitizeMetricsState(changes[METRICS_STORAGE_KEY]?.newValue);
      const cleared = nextMetrics.days.length === 0 && this.metrics.days.length > 0;
      if (cleared || !isSelfEcho(METRICS_STORAGE_KEY)) {
        this.metrics = nextMetrics;
        this.dirtyMetrics = false;
        metricsChanged = true;
      }
    }
    if (UNLOCK_STATE_STORAGE_KEY in changes) {
      this.selfEchoPending.delete(UNLOCK_STATE_STORAGE_KEY);
      this.unlockState = sanitizeUnlockState(changes[UNLOCK_STATE_STORAGE_KEY]?.newValue);
      this.dirtyUnlockState = false;
      unlockStateChanged = true;
    }

    return {
      settingsChanged,
      cacheChanged,
      cacheCleared,
      learnedChanged,
      topicsChanged,
      metricsChanged,
      unlockStateChanged,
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
    for (const key of toBlock) {
      if (this.englishChannelHits.delete(key)) {
        this.dirtyEnglishHits = true;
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

  async removeAllowedChannel(key: string): Promise<FilterPolicy> {
    const normalized = normalizeChannelKey(key);
    if (!normalized) {
      return this.settings;
    }
    const nextAllowed = this.settings.allowedChannelIds.filter((id) => id !== normalized);
    if (nextAllowed.length === this.settings.allowedChannelIds.length) {
      return this.settings;
    }
    this.settings = sanitizeSettings({
      ...this.settings,
      allowedChannelIds: nextAllowed,
    });
    this.dirtySettings = true;
    await this.flush();
    return this.settings;
  }

  async removeBlockedChannel(key: string): Promise<FilterPolicy> {
    const normalized = normalizeChannelKey(key);
    if (!normalized) {
      return this.settings;
    }
    const nextBlocked = this.settings.blockedChannelIds.filter((id) => id !== normalized);
    const strikeRemoved = this.channelStrikes.delete(normalized);
    if (nextBlocked.length === this.settings.blockedChannelIds.length && !strikeRemoved) {
      return this.settings;
    }
    if (strikeRemoved) {
      this.dirtyStrikes = true;
    }
    if (nextBlocked.length !== this.settings.blockedChannelIds.length) {
      this.settings = sanitizeSettings({
        ...this.settings,
        blockedChannelIds: nextBlocked,
      });
      this.dirtySettings = true;
    }
    await this.flush();
    return this.settings;
  }

  async removeLearnedEnglishChannel(key: string): Promise<boolean> {
    const normalized = normalizeChannelKey(key);
    if (!normalized) {
      return false;
    }
    if (!this.englishChannelHits.delete(normalized)) {
      return false;
    }
    this.dirtyEnglishHits = true;
    await this.flush();
    return true;
  }

  getLearnedEnglishChannels(): string[] {
    const blockedSet = new Set(this.settings.blockedChannelIds);
    const out: string[] = [];
    for (const [key, hits] of this.englishChannelHits.entries()) {
      if (!blockedSet.has(key) && hits.length >= LEARNED_ENGLISH_CHANNEL_THRESHOLD) {
        out.push(key);
      }
    }
    return out.sort((a, b) => a.localeCompare(b));
  }

  getCacheStats(): { videoCount: number; topicCount: number } {
    return {
      videoCount: this.cache.size,
      topicCount: this.topicCache.size,
    };
  }

  async clearVideoCache(): Promise<void> {
    this.cache.clear();
    this.dirtyCache = true;
    await this.flush();
  }

  async clearTopicCache(): Promise<void> {
    this.topicCache.clear();
    this.recentReplacements.clear();
    this.dirtyTopics = true;
    this.dirtyRecentReplacements = true;
    await this.flush();
  }

  getRecentTopicKeys(limit = 2, now = Date.now()): string[] {
    if (this.topicCache.size === 0 || limit <= 0) {
      return [];
    }
    const keys: string[] = [];
    const entries = Array.from(this.topicCache.entries()).reverse();
    for (const [key, entry] of entries) {
      if (now - entry.updatedAt <= TOPIC_CACHE_TTL_MS && entry.candidates.length > 0) {
        keys.push(key);
        if (keys.length >= limit) {
          break;
        }
      }
    }
    return keys;
  }

  getRecentReplacementEntry(videoId: string, now = Date.now()): RecentReplacementEntry | null {
    const entry = this.recentReplacements.get(videoId);
    if (!entry) {
      return null;
    }
    if (now - entry.shownAt > RECENT_SHOWN_TTL_MS) {
      this.recentReplacements.delete(videoId);
      return null;
    }
    return entry;
  }

  async markReplacementsShown(videoIds: readonly string[], now = Date.now()): Promise<void> {
    let updated = false;
    for (const videoId of videoIds) {
      if (!VIDEO_ID_PATTERN.test(videoId)) {
        continue;
      }
      this.recentReplacements.delete(videoId);
      this.recentReplacements.set(videoId, { shownAt: now });
      updated = true;
    }
    if (!updated) {
      return;
    }
    this.trimMap(this.recentReplacements, MAX_RECENT_REPLACEMENTS);
    this.dirtyRecentReplacements = true;
    await this.scheduleFlush();
  }

  getUnlockState(): DisciplineUnlockState {
    return this.unlockState;
  }

  async saveUnlockState(next: DisciplineUnlockState): Promise<void> {
    this.unlockState = sanitizeUnlockState(next);
    this.dirtyUnlockState = true;
    await this.flush();
  }

  exportBackup(nowMs = Date.now()): LocalBackupPayloadV1 {
    return {
      format: BACKUP_FORMAT,
      version: BACKUP_VERSION,
      exportedAt: new Date(nowMs).toISOString(),
      settings: sanitizeSettings(this.settings),
      englishChannelHits: Object.fromEntries(
        Array.from(this.englishChannelHits.entries()).map(([k, ids]) => [k, [...ids]]),
      ),
      metrics: sanitizeMetricsState(this.metrics),
    };
  }

  async importBackup(data: ValidatedBackupData): Promise<void> {
    // Never allow a backup file to bypass the discipline lock by setting enabled: false.
    this.settings = sanitizeSettings({
      ...data.settings,
      enabled: true,
    });
    this.englishChannelHits = sanitizeChannelVideoMap(data.englishChannelHits);
    this.metrics = sanitizeMetricsState(data.metrics);

    const allowedSet = new Set(this.settings.allowedChannelIds);
    for (const key of allowedSet) {
      if (this.channelStrikes.delete(key)) {
        this.dirtyStrikes = true;
      }
    }

    this.dirtySettings = true;
    this.dirtyEnglishHits = true;
    this.dirtyMetrics = true;
    await this.flush();
  }

  getMetricsState(): ImmersionMetricsState {
    return this.metrics;
  }

  async recordHomeVideoMetric(
    videoId: string,
    outcome: HomeMetricOutcome,
    nowMs = Date.now(),
  ): Promise<boolean> {
    const { nextState, recorded } = recordMetricInState(this.metrics, videoId, outcome, nowMs);
    if (!recorded) {
      return false;
    }
    this.metrics = nextState;
    this.dirtyMetrics = true;
    await this.scheduleFlush();
    return true;
  }

  async clearMetrics(): Promise<void> {
    this.metrics = createEmptyMetricsState();
    this.dirtyMetrics = true;
    await this.flush();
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
      if (this.englishChannelHits.delete(key)) {
        this.dirtyEnglishHits = true;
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

    this.trimMap(this.channelStrikes, MAX_CHANNEL_LIST_SIZE);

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
    } else if (strikesUpdated || this.dirtyEnglishHits) {
      await this.scheduleFlush();
    }

    return newlyBlocked.length > 0;
  }

  async recordConfirmedEnglishForChannels(
    keys: readonly string[],
    videoId: string,
  ): Promise<boolean> {
    if (!VIDEO_ID_PATTERN.test(videoId) || keys.length === 0) {
      return false;
    }

    const blockedSet = new Set(this.settings.blockedChannelIds);
    let reachedTrust = false;
    let updated = false;

    for (const rawKey of keys) {
      const key = normalizeChannelKey(rawKey);
      if (!key || blockedSet.has(key)) {
        continue;
      }
      const existing = this.englishChannelHits.get(key) ?? [];
      if (!existing.includes(videoId)) {
        const next = [...existing, videoId].slice(-4);
        this.englishChannelHits.delete(key);
        this.englishChannelHits.set(key, next);
        updated = true;
        if (next.length >= LEARNED_ENGLISH_CHANNEL_THRESHOLD) {
          reachedTrust = true;
        }
      }
    }

    this.trimMap(this.englishChannelHits, MAX_CHANNEL_LIST_SIZE);

    if (updated) {
      this.dirtyEnglishHits = true;
      await this.scheduleFlush();
    }
    return reachedTrust;
  }

  isLearnedEnglishChannel(keys: readonly string[]): boolean {
    if (this.englishChannelHits.size === 0 || keys.length === 0) {
      return false;
    }
    const blockedSet = new Set(this.settings.blockedChannelIds);
    for (const rawKey of keys) {
      const key = normalizeChannelKey(rawKey);
      if (!key || blockedSet.has(key)) {
        continue;
      }
      const hits = this.englishChannelHits.get(key);
      if (hits && hits.length >= LEARNED_ENGLISH_CHANNEL_THRESHOLD) {
        return true;
      }
    }
    return false;
  }

  getTopicCandidates(topicKey: string, now = Date.now()): ReplacementVideoCandidate[] | null {
    const entry = this.topicCache.get(topicKey);
    if (!entry) {
      return null;
    }
    if (now - entry.updatedAt > TOPIC_CACHE_TTL_MS) {
      this.topicCache.delete(topicKey);
      return null;
    }
    return entry.candidates;
  }

  async setTopicCandidates(
    topicKey: string,
    candidates: readonly ReplacementVideoCandidate[],
    now = Date.now(),
  ): Promise<void> {
    if (!topicKey || topicKey.length > 48 || candidates.length === 0) {
      return;
    }
    const clean: ReplacementVideoCandidate[] = [];
    for (const item of candidates) {
      const sanitized = sanitizeCandidate(item);
      if (sanitized) {
        clean.push(sanitized);
      }
      if (clean.length >= MAX_CANDIDATES_PER_TOPIC) {
        break;
      }
    }
    if (clean.length === 0) {
      return;
    }
    this.topicCache.delete(topicKey);
    this.topicCache.set(topicKey, { updatedAt: now, candidates: clean });
    this.trimMap(this.topicCache, MAX_TOPIC_BUCKETS);
    this.dirtyTopics = true;
    await this.scheduleFlush();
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
    topicKey: string | null = null,
  ): Promise<void> {
    if (!VIDEO_ID_PATTERN.test(videoId)) {
      return;
    }

    const existing = this.cache.get(videoId);
    const resolvedChannelId =
      typeof channelId === 'string' && channelId.length > 0
        ? channelId.slice(0, 128)
        : (existing?.channelId ?? null);
    const resolvedTopicKey =
      typeof topicKey === 'string' && topicKey.length > 0
        ? topicKey.slice(0, 48)
        : (existing?.topicKey ?? null);
    const nextRawCode =
      classification.rawCode === null ? null : classification.rawCode.slice(0, 32);

    const isUnchanged =
      existing !== undefined &&
      existing.language === classification.language &&
      existing.rawCode === nextRawCode &&
      existing.source === classification.source &&
      existing.channelId === resolvedChannelId &&
      existing.topicKey === resolvedTopicKey;

    const nextEntry: CachedVideoEntry = {
      language: classification.language,
      rawCode: nextRawCode,
      source: classification.source,
      channelId: resolvedChannelId,
      topicKey: resolvedTopicKey,
      updatedAt: now,
    };

    // Re-insert at Map tail to maintain O(1) LRU order.
    this.cache.delete(videoId);
    this.cache.set(videoId, nextEntry);
    this.trimMap(this.cache, this.maxCacheEntries);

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

    if (
      !this.dirtySettings &&
      !this.dirtyCache &&
      !this.dirtyStrikes &&
      !this.dirtyEnglishHits &&
      !this.dirtyTopics &&
      !this.dirtyRecentReplacements &&
      !this.dirtyMetrics &&
      !this.dirtyUnlockState
    ) {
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
    if (this.dirtyEnglishHits) {
      updates[ENGLISH_HITS_STORAGE_KEY] = Object.fromEntries(this.englishChannelHits.entries());
      this.dirtyEnglishHits = false;
    }
    if (this.dirtyTopics) {
      updates[TOPIC_CACHE_STORAGE_KEY] = Object.fromEntries(this.topicCache.entries());
      this.dirtyTopics = false;
    }
    if (this.dirtyRecentReplacements) {
      updates[RECENT_REPLACEMENTS_STORAGE_KEY] = Object.fromEntries(
        this.recentReplacements.entries(),
      );
      this.dirtyRecentReplacements = false;
    }
    if (this.dirtyMetrics) {
      updates[METRICS_STORAGE_KEY] = this.metrics;
      this.dirtyMetrics = false;
    }
    if (this.dirtyUnlockState) {
      updates[UNLOCK_STATE_STORAGE_KEY] = this.unlockState;
      this.dirtyUnlockState = false;
    }

    const flushTs = Date.now();
    for (const key of Object.keys(updates)) {
      this.selfEchoPending.set(key, flushTs);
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

  private trimMap<K, V>(map: Map<K, V>, maxSize: number): void {
    while (map.size > maxSize) {
      const oldestKey = map.keys().next().value;
      if (oldestKey === undefined) {
        break;
      }
      map.delete(oldestKey);
    }
  }
}
