import { classifyPlayerMetadata } from '../core/classifier';
import { type CompiledFilterPolicy, matchesChannelSet } from '../core/filter';
import { extractSearchCandidatesFromHtml } from '../core/search-results-parser';
import { getTopicBucketByKey } from '../core/topic-extractor';
import type { ReplacementVideoCandidate } from '../core/types';
import type { LocalStore } from '../storage/local-store';
import { YOUTUBE_ORIGIN } from './protocol';
import type { WatchFetchImpl, WatchMetadataFetcher } from './watch-metadata-fetcher';

export interface ReplacementEngineOptions {
  store: LocalStore;
  fetcher: WatchMetadataFetcher;
  fetchImpl?: WatchFetchImpl;
  targetVisibleEnglish?: number;
  maxReplacementsPerPage?: number;
  maxSearchesPerRoute?: number;
  cooldownMs?: number;
  now?: () => number;
}

export interface ReplacementPageContext {
  nativeEnglishCount: number;
  blockedTopicCounts: ReadonlyMap<string, number>;
  existingVideoIds: ReadonlySet<string>;
  compiledPolicy: CompiledFilterPolicy;
}

const DEFAULT_TARGET_VISIBLE_ENGLISH = 12;
const DEFAULT_MAX_REPLACEMENTS_PER_PAGE = 8;
const DEFAULT_MAX_SEARCHES_PER_ROUTE = 2;
const DEFAULT_COOLDOWN_MS = 60_000;
const VERIFY_BATCH_SIZE = 3;
// YouTube search filter "sp=EgIIBA==" restricts results to videos uploaded this month.
const RECENT_VIDEOS_SP_FILTER = 'EgIIBA==';

export class ReplacementEngine {
  private readonly store: LocalStore;
  private readonly fetcher: WatchMetadataFetcher;
  private readonly fetchImpl: WatchFetchImpl;
  private readonly targetVisibleEnglish: number;
  private readonly maxReplacementsPerPage: number;
  private readonly maxSearchesPerRoute: number;
  private readonly cooldownMs: number;
  private readonly now: () => number;

  private readonly dismissedVideoIds = new Set<string>();
  private readonly inFlightSearches = new Map<string, Promise<ReplacementVideoCandidate[]>>();
  private searchesThisRoute = 0;
  private cooldownUntil = 0;

  constructor(options: ReplacementEngineOptions) {
    this.store = options.store;
    this.fetcher = options.fetcher;
    this.fetchImpl = options.fetchImpl ?? ((url, init) => fetch(url, init));
    this.targetVisibleEnglish = options.targetVisibleEnglish ?? DEFAULT_TARGET_VISIBLE_ENGLISH;
    this.maxReplacementsPerPage =
      options.maxReplacementsPerPage ?? DEFAULT_MAX_REPLACEMENTS_PER_PAGE;
    this.maxSearchesPerRoute = options.maxSearchesPerRoute ?? DEFAULT_MAX_SEARCHES_PER_ROUTE;
    this.cooldownMs = options.cooldownMs ?? DEFAULT_COOLDOWN_MS;
    this.now = options.now ?? (() => Date.now());
  }

  resetRoute(): void {
    this.searchesThisRoute = 0;
    this.inFlightSearches.clear();
  }

  dismissVideo(videoId: string): void {
    this.dismissedVideoIds.add(videoId);
    void this.store.markReplacementDismissed(videoId, this.now());
  }

  isDismissed(videoId: string): boolean {
    return (
      this.dismissedVideoIds.has(videoId) || this.store.isReplacementDismissed(videoId, this.now())
    );
  }

  private isRateLimited(): boolean {
    return this.fetcher.isCircuitOpen() || this.now() < this.cooldownUntil;
  }

  async resolveReplacements(context: ReplacementPageContext): Promise<ReplacementVideoCandidate[]> {
    if (!context.compiledPolicy.enabled) {
      return [];
    }

    // Auto-decay: once the user's native feed already has enough English videos, inject zero replacements.
    const deficit = Math.min(
      Math.max(0, this.targetVisibleEnglish - context.nativeEnglishCount),
      this.maxReplacementsPerPage,
    );
    if (deficit === 0 || context.blockedTopicCounts.size === 0) {
      return [];
    }

    const sortedTopics = Array.from(context.blockedTopicCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 2);

    const now = this.now();
    const pools: ReplacementVideoCandidate[][] = [];
    for (const [topicKey] of sortedTopics) {
      const candidates = await this.getOrFetchTopicCandidates(topicKey);
      if (candidates.length > 0) {
        const unseen: ReplacementVideoCandidate[] = [];
        const seen: Array<{ candidate: ReplacementVideoCandidate; shownAt: number }> = [];
        for (const candidate of candidates) {
          if (this.isDismissed(candidate.videoId)) {
            continue;
          }
          const recent = this.store.getRecentReplacementEntry(candidate.videoId, now);
          if (recent === null) {
            unseen.push(candidate);
          } else {
            seen.push({ candidate, shownAt: recent.shownAt });
          }
        }
        seen.sort((a, b) => a.shownAt - b.shownAt);
        const ordered = [...unseen, ...seen.map((entry) => entry.candidate)];
        if (ordered.length > 0) {
          pools.push(ordered);
        }
      }
    }

    if (pools.length === 0) {
      return [];
    }

    // Interleave pools round-robin across top topics so replacements stay diverse.
    const interleaved: ReplacementVideoCandidate[] = [];
    const maxLen = Math.max(...pools.map((p) => p.length));
    for (let i = 0; i < maxLen; i++) {
      for (const pool of pools) {
        const item = pool[i];
        if (item) {
          interleaved.push(item);
        }
      }
    }

    const verified: ReplacementVideoCandidate[] = [];
    const usedVideoIds = new Set<string>(context.existingVideoIds);
    const usedChannelKeys = new Set<string>();
    let cursor = 0;

    while (verified.length < deficit && cursor < interleaved.length) {
      const batchLimit = Math.min(VERIFY_BATCH_SIZE, deficit - verified.length);
      const batch: ReplacementVideoCandidate[] = [];
      const batchChannelKeys = new Set<string>();

      while (batch.length < batchLimit && cursor < interleaved.length) {
        const candidate = interleaved[cursor]!;
        cursor += 1;

        if (usedVideoIds.has(candidate.videoId) || this.isDismissed(candidate.videoId)) {
          continue;
        }
        if (matchesChannelSet(context.compiledPolicy.blockedSet, candidate.channelKeys)) {
          continue;
        }
        if (candidate.channelKeys.some((k) => usedChannelKeys.has(k) || batchChannelKeys.has(k))) {
          continue;
        }

        usedVideoIds.add(candidate.videoId);
        for (const key of candidate.channelKeys) {
          batchChannelKeys.add(key);
        }
        batch.push(candidate);
      }

      if (batch.length === 0) {
        break;
      }

      const results = await Promise.all(
        batch.map((candidate) => this.verifyCandidateEnglish(candidate, context.compiledPolicy)),
      );

      for (let i = 0; i < batch.length; i++) {
        const candidate = batch[i]!;
        if (!results[i]) {
          continue;
        }
        for (const key of candidate.channelKeys) {
          usedChannelKeys.add(key);
        }
        verified.push(candidate);
      }
    }

    return verified;
  }

  private async verifyCandidateEnglish(
    candidate: ReplacementVideoCandidate,
    compiledPolicy: CompiledFilterPolicy,
  ): Promise<boolean> {
    const cached = this.store.getCachedClassification(candidate.videoId);
    if (cached !== null) {
      return cached.language === 'english';
    }

    if (
      matchesChannelSet(compiledPolicy.allowedSet, candidate.channelKeys) ||
      this.store.isLearnedEnglishChannel(candidate.channelKeys)
    ) {
      return true;
    }

    if (this.fetcher.isCircuitOpen()) {
      return false;
    }

    const dto = await this.fetcher.fetchVideoMetadata(candidate.videoId);
    if (!dto) {
      return false;
    }

    const classification = classifyPlayerMetadata(dto);
    await this.store.setCachedClassification(
      candidate.videoId,
      classification,
      this.now(),
      dto.channelId,
    );

    const allKeys = dto.channelId ? [...candidate.channelKeys, dto.channelId] : candidate.channelKeys;
    if (classification.language === 'english' && classification.isReliableAudioSignal) {
      await this.store.recordConfirmedEnglishForChannels(allKeys, candidate.videoId);
      return true;
    }

    if (
      classification.isReliableAudioSignal &&
      (classification.language === 'portuguese' || classification.language === 'other')
    ) {
      await this.store.recordConfirmedNonEnglishForChannels(allKeys, candidate.videoId);
    }

    return false;
  }

  private async getOrFetchTopicCandidates(topicKey: string): Promise<ReplacementVideoCandidate[]> {
    const cached = this.store.getTopicCandidates(topicKey, this.now());
    if (cached && cached.length > 0) {
      return cached;
    }

    const existingPromise = this.inFlightSearches.get(topicKey);
    if (existingPromise) {
      return existingPromise;
    }

    if (this.isRateLimited() || this.searchesThisRoute >= this.maxSearchesPerRoute) {
      return [];
    }

    const bucket = getTopicBucketByKey(topicKey);
    if (!bucket) {
      return [];
    }

    this.searchesThisRoute += 1;
    const searchPromise = this.fetchTopicSearch(bucket.key, bucket.query);
    this.inFlightSearches.set(topicKey, searchPromise);
    try {
      return await searchPromise;
    } finally {
      this.inFlightSearches.delete(topicKey);
    }
  }

  private async fetchTopicSearch(
    topicKey: string,
    query: string,
  ): Promise<ReplacementVideoCandidate[]> {
    try {
      const params = new URLSearchParams({
        search_query: query,
        hl: 'en',
        gl: 'US',
        sp: RECENT_VIDEOS_SP_FILTER,
      });
      const url = `${YOUTUBE_ORIGIN}/results?${params.toString()}`;
      const response = await this.fetchImpl(url, {
        method: 'GET',
        credentials: 'omit',
        cache: 'force-cache',
      });

      if (response.status === 429 || response.status === 403) {
        this.cooldownUntil = this.now() + this.cooldownMs;
        return [];
      }
      if (!response.ok) {
        return [];
      }

      const html = await response.text();
      const candidates = extractSearchCandidatesFromHtml(html, 15);
      if (candidates.length > 0) {
        await this.store.setTopicCandidates(topicKey, candidates, this.now());
      }
      return candidates;
    } catch {
      return [];
    }
  }
}
