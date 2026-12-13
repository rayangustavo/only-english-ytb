import { classifyPlayerMetadata, unknownClassification } from '../core/classifier';
import {
  type CompiledFilterPolicy,
  DEFAULT_FILTER_POLICY,
  compileFilterPolicy,
  evaluateCompiledFilterDecision,
  matchesChannelSet,
} from '../core/filter';
import { extractEnglishTopicBucket } from '../core/topic-extractor';
import type { ClassificationResult, FilterPolicy, PlayerMetadataDTO } from '../core/types';
import { LocalStore } from '../storage/local-store';
import {
  applyCardDecision,
  clearPlayerVeil,
  findPlayerContainer,
  markCardUnresolved,
  pauseVideosInside,
  renderPlayerVeil,
  syncPausedRootClass,
  updateEmptyShelves,
  updateStatusPill,
} from './dom-actions';
import { findVideoCards, hasRelevantCardMutations } from './dom-cards';
import { clearInlineReplacements, syncInlineReplacements } from './inline-cards';
import {
  type FeedPrefetchItem,
  MSG_REQUEST_METADATA,
  YOUTUBE_ORIGIN,
  parseVideoIdFromUrl,
  validateFeedPrefetchMessage,
  validatePlayerMetadataMessage,
} from './protocol';
import { ReplacementEngine } from './replacement-engine';
import { WatchMetadataFetcher } from './watch-metadata-fetcher';

const ACTIVE_VIDEO_FALLBACK_FETCH_MS = 1400;
const ACTIVE_VIDEO_FAIL_CLOSED_MS = 3000;
const REPLACEMENT_DEBOUNCE_MS = 350;
const MAX_LOOKAHEAD_BATCH = 24;
const INITIAL_ROUTE_LOOKUP_BUDGET = 40;
const SCROLL_BUDGET_INCREMENT = 24;
const MAX_ROUTE_LOOKUP_BUDGET = 240;
const SCROLL_GRANT_THRESHOLD_PX = 250;

interface AppliedCardRecord {
  videoId: string;
  policyVersion: number;
  resolved: boolean;
}

export class YouTubeFilterController {
  private readonly store: LocalStore;
  private readonly fetcher: WatchMetadataFetcher;
  private readonly replacements: ReplacementEngine;
  private policy: FilterPolicy = {
    ...DEFAULT_FILTER_POLICY,
    allowedChannelIds: [],
    blockedChannelIds: [],
  };
  private compiledPolicy: CompiledFilterPolicy = compileFilterPolicy(this.policy);
  private policyVersion = 1;
  private lastShelfPolicyVersion = 0;
  private pausedOnPage = false;
  private currentUrl = '';
  private currentVideoId: string | null = null;
  private currentChannelId: string | null = null;
  private allowedOnceVideoId: string | null = null;
  private activeMetadataResolvedFor: string | null = null;
  private activeClassification: ClassificationResult | null = null;
  private transientFailedVideoIds = new Set<string>();
  private routeRequestedVideoIds = new Set<string>();
  private routeLookupBudget = INITIAL_ROUTE_LOOKUP_BUDGET;
  private lastScrollGrantY = 0;
  private cardChannelHints = new Map<string, string[]>();
  private appliedCards = new WeakMap<HTMLElement, AppliedCardRecord>();
  private scanFrameId: number | null = null;
  private replacementTimer: number | null = null;
  private replacementGeneration = 0;
  private fallbackFetchTimer: number | null = null;
  private failClosedTimer: number | null = null;
  private observer: MutationObserver | null = null;

  constructor(
    store: LocalStore = new LocalStore(),
    fetcher: WatchMetadataFetcher = new WatchMetadataFetcher(),
  ) {
    this.store = store;
    this.fetcher = fetcher;
    this.replacements = new ReplacementEngine({ store: this.store, fetcher: this.fetcher });
  }

  async start(): Promise<void> {
    await this.store.load();
    this.policy = this.store.getSettings();
    this.refreshCompiledPolicy();
    syncPausedRootClass(document, !this.compiledPolicy.enabled);

    window.addEventListener('message', this.handleMessage);
    window.addEventListener('scroll', this.handleScroll, { passive: true });
    window.addEventListener('pagehide', this.handlePageFlush);
    window.addEventListener('keydown', this.handleKeydown);
    document.addEventListener('visibilitychange', this.handleVisibilityChange);
    document.addEventListener('yt-navigate-finish', this.handleRouteChange);
    document.addEventListener('play', this.handleVideoPlay, true);
    document.addEventListener('click', this.handleHomepageChipClick, true);

    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', this.bootstrapDom, { once: true });
    } else {
      this.bootstrapDom();
    }
  }

  private refreshCompiledPolicy(): void {
    this.compiledPolicy = compileFilterPolicy({
      ...this.policy,
      enabled: this.policy.enabled && !this.pausedOnPage,
    });
    this.policyVersion += 1;
  }

  private cancelQueuedForKnownChannels(): void {
    this.fetcher.cancelQueued((videoId) => {
      const hints = this.cardChannelHints.get(videoId);
      if (!hints || hints.length === 0) {
        return false;
      }
      return (
        matchesChannelSet(this.compiledPolicy.blockedSet, hints) ||
        matchesChannelSet(this.compiledPolicy.allowedSet, hints) ||
        this.store.isLearnedEnglishChannel(hints)
      );
    });
  }

  private readonly handlePageFlush = (): void => {
    void this.store.flush();
  };

  private readonly handleVisibilityChange = (): void => {
    if (document.visibilityState === 'hidden') {
      void this.store.flush();
    }
  };

  private readonly handleKeydown = (event: KeyboardEvent): void => {
    if (!event.altKey || !event.shiftKey || event.key.toLowerCase() !== 'e') {
      return;
    }
    const target = event.target;
    if (
      target instanceof HTMLInputElement ||
      target instanceof HTMLTextAreaElement ||
      (target instanceof HTMLElement && target.isContentEditable)
    ) {
      return;
    }
    event.preventDefault();
    this.togglePauseOnPage();
  };

  private readonly handleHomepageChipClick = (event: Event): void => {
    if (window.location.pathname !== '/') {
      return;
    }
    const target = event.target;
    if (target instanceof HTMLElement && target.closest('yt-chip-cloud-chip-renderer')) {
      this.replacementGeneration += 1;
      clearInlineReplacements(document);
      this.scheduleReplacementSync();
    }
  };

  private togglePauseOnPage(): void {
    this.pausedOnPage = !this.pausedOnPage;
    this.refreshCompiledPolicy();
    if (this.pausedOnPage) {
      clearInlineReplacements(document);
    }
    this.scanCardsNow();
  }

  private readonly bootstrapDom = (): void => {
    this.attachObserver();
    this.handleRouteChange();
  };

  private attachObserver(): void {
    if (this.observer) {
      return;
    }
    const target = document.querySelector('ytd-app') ?? document.body;
    if (!target) {
      return;
    }
    this.observer = new MutationObserver((records) => {
      if (window.location.href !== this.currentUrl) {
        this.handleRouteChange();
        return;
      }
      if (hasRelevantCardMutations(records)) {
        this.scheduleCardScan();
      }
    });
    this.observer.observe(target, { childList: true, subtree: true });
  }

  private readonly handleScroll = (): void => {
    const currentY = window.scrollY;
    if (Math.abs(currentY - this.lastScrollGrantY) >= SCROLL_GRANT_THRESHOLD_PX) {
      this.lastScrollGrantY = currentY;
      this.routeLookupBudget = Math.min(
        MAX_ROUTE_LOOKUP_BUDGET,
        this.routeLookupBudget + SCROLL_BUDGET_INCREMENT,
      );
      this.scheduleCardScan();
    }
  };

  private readonly handleRouteChange = (): void => {
    this.attachObserver();
    const nextUrl = window.location.href;
    const nextVideoId = this.getActiveVideoId();
    const routeChanged = nextUrl !== this.currentUrl;
    const videoChanged = nextVideoId !== this.currentVideoId;

    this.currentUrl = nextUrl;
    this.currentVideoId = nextVideoId;

    if (routeChanged) {
      this.fetcher.clearQueue();
      this.replacements.resetRoute();
      this.replacementGeneration += 1;
      this.clearReplacementTimer();
      clearInlineReplacements(document);
      this.transientFailedVideoIds.clear();
      this.routeRequestedVideoIds.clear();
      this.cardChannelHints.clear();
      this.routeLookupBudget = INITIAL_ROUTE_LOOKUP_BUDGET;
      this.lastScrollGrantY = window.scrollY;
      this.policyVersion += 1;
    }

    if (videoChanged) {
      this.allowedOnceVideoId = null;
      this.currentChannelId = null;
      this.activeMetadataResolvedFor = null;
      this.activeClassification = null;
      this.clearActiveTimers();
      clearPlayerVeil(document);
    }

    if (nextVideoId) {
      const cachedEntry = this.store.getCachedEntry(nextVideoId);
      const cached = this.store.getCachedClassification(nextVideoId);
      if (cached) {
        this.currentChannelId = cachedEntry?.channelId ?? null;
        this.activeClassification = cached;
        this.applyActiveVideoPolicy(nextVideoId, cached);
      } else {
        this.scheduleActiveVideoTimers(nextVideoId);
      }
    } else {
      clearPlayerVeil(document);
    }

    window.postMessage({ type: MSG_REQUEST_METADATA }, YOUTUBE_ORIGIN);
    this.scanCardsNow();
  };

  private readonly handleMessage = (event: MessageEvent): void => {
    const feedItems = validateFeedPrefetchMessage(event);
    if (feedItems) {
      this.prefetchFeedItems(feedItems);
      return;
    }

    const expectedVideoId = this.getActiveVideoId();
    const dto = validatePlayerMetadataMessage(event, expectedVideoId);
    if (!dto) {
      return;
    }
    void this.handleResolvedActiveVideo(dto);
  };

  private prefetchFeedItems(items: readonly FeedPrefetchItem[]): void {
    if (!this.compiledPolicy.enabled || this.fetcher.isCircuitOpen()) {
      return;
    }
    let queued = 0;
    for (const item of items) {
      if (queued >= MAX_LOOKAHEAD_BATCH) {
        break;
      }
      if (item.videoId === this.currentVideoId) {
        continue;
      }
      if (item.channelKeys.length > 0 && !this.cardChannelHints.has(item.videoId)) {
        this.cardChannelHints.set(item.videoId, item.channelKeys);
      }
      const hints = this.cardChannelHints.get(item.videoId) ?? item.channelKeys;
      if (this.enqueueCardLookup(item.videoId, hints)) {
        queued += 1;
      }
    }
  }

  private async handleResolvedActiveVideo(dto: PlayerMetadataDTO): Promise<void> {
    if (this.getActiveVideoId() !== dto.videoId) {
      return;
    }

    this.clearActiveTimers();
    this.currentVideoId = dto.videoId;
    this.currentChannelId = dto.channelId;
    this.activeMetadataResolvedFor = dto.videoId;

    const classification = classifyPlayerMetadata(dto);
    const topicBucket = extractEnglishTopicBucket(dto);
    this.activeClassification = classification;
    await this.store.setCachedClassification(
      dto.videoId,
      classification,
      Date.now(),
      dto.channelId,
      topicBucket?.key ?? null,
    );

    if (dto.channelId && classification.isReliableAudioSignal) {
      if (classification.language === 'english') {
        await this.store.recordConfirmedEnglishForChannels([dto.channelId], dto.videoId);
      } else if (classification.language === 'portuguese' || classification.language === 'other') {
        const newlyBlocked = await this.store.recordConfirmedNonEnglishForChannels(
          [dto.channelId],
          dto.videoId,
        );
        if (newlyBlocked) {
          this.policy = this.store.getSettings();
          this.refreshCompiledPolicy();
          this.cancelQueuedForKnownChannels();
        }
      }
    }

    this.applyActiveVideoPolicy(dto.videoId, classification);
    this.scanCardsNow();
  }

  private readonly handleVideoPlay = (event: Event): void => {
    if (!this.currentVideoId || this.allowedOnceVideoId === this.currentVideoId) {
      return;
    }
    const target = event.target;
    if (!(target instanceof HTMLVideoElement)) {
      return;
    }
    if (!this.activeClassification) {
      return;
    }
    const decision = evaluateCompiledFilterDecision(
      this.activeClassification,
      this.compiledPolicy,
      this.currentChannelId ? [this.currentChannelId] : [],
    );
    if (decision.action === 'hide') {
      try {
        target.pause();
      } catch {
        // Ignore pause failure.
      }
    }
  };

  private scheduleActiveVideoTimers(videoId: string): void {
    this.clearActiveTimers();

    this.fallbackFetchTimer = window.setTimeout(() => {
      this.fallbackFetchTimer = null;
      if (this.currentVideoId !== videoId || this.activeMetadataResolvedFor === videoId) {
        return;
      }
      void this.fetcher.fetchVideoMetadata(videoId).then((dto) => {
        if (dto && this.currentVideoId === videoId && this.activeMetadataResolvedFor !== videoId) {
          void this.handleResolvedActiveVideo(dto);
        }
      });
    }, ACTIVE_VIDEO_FALLBACK_FETCH_MS);

    this.failClosedTimer = window.setTimeout(() => {
      this.failClosedTimer = null;
      if (this.currentVideoId !== videoId || this.activeMetadataResolvedFor === videoId) {
        return;
      }
      const fallback = unknownClassification();
      this.activeClassification = fallback;
      this.applyActiveVideoPolicy(videoId, fallback);
      this.scanCardsNow();
    }, ACTIVE_VIDEO_FAIL_CLOSED_MS);
  }

  private clearActiveTimers(): void {
    if (this.fallbackFetchTimer !== null) {
      window.clearTimeout(this.fallbackFetchTimer);
      this.fallbackFetchTimer = null;
    }
    if (this.failClosedTimer !== null) {
      window.clearTimeout(this.failClosedTimer);
      this.failClosedTimer = null;
    }
  }

  private clearReplacementTimer(): void {
    if (this.replacementTimer !== null) {
      window.clearTimeout(this.replacementTimer);
      this.replacementTimer = null;
    }
  }

  private applyActiveVideoPolicy(videoId: string, classification: ClassificationResult): void {
    if (this.allowedOnceVideoId === videoId) {
      clearPlayerVeil(document);
      return;
    }

    const decision = evaluateCompiledFilterDecision(
      classification,
      this.compiledPolicy,
      this.currentChannelId ? [this.currentChannelId] : [],
    );

    if (decision.action === 'show') {
      clearPlayerVeil(document);
      return;
    }

    const container = findPlayerContainer(document, window.location.pathname);
    if (!container) {
      return;
    }

    renderPlayerVeil(document, container, videoId, classification, {
      channelId: this.currentChannelId,
      onAllowOnce: (allowedId) => {
        this.allowedOnceVideoId = allowedId;
        clearPlayerVeil(document);
      },
      onHideChannel: (channelId) => {
        void this.store.addBlockedChannels([channelId]).then((updated) => {
          this.policy = updated;
          this.refreshCompiledPolicy();
          this.cancelQueuedForKnownChannels();
          this.scanCardsNow();
        });
      },
    });
    pauseVideosInside(container);
  }

  private enqueueCardLookup(videoId: string, cardChannelKeys: readonly string[]): boolean {
    if (!this.compiledPolicy.enabled) {
      return false;
    }
    if (this.store.getCachedClassification(videoId) !== null) {
      return false;
    }
    if (
      matchesChannelSet(this.compiledPolicy.allowedSet, cardChannelKeys) ||
      matchesChannelSet(this.compiledPolicy.blockedSet, cardChannelKeys) ||
      this.store.isLearnedEnglishChannel(cardChannelKeys)
    ) {
      return false;
    }
    if (this.transientFailedVideoIds.has(videoId) || this.fetcher.isCircuitOpen()) {
      return false;
    }
    if (this.routeRequestedVideoIds.has(videoId)) {
      return false;
    }
    if (this.routeRequestedVideoIds.size >= this.routeLookupBudget) {
      return false;
    }

    this.routeRequestedVideoIds.add(videoId);
    if (cardChannelKeys.length > 0) {
      this.cardChannelHints.set(videoId, [...cardChannelKeys]);
    }

    void this.fetcher.fetchVideoMetadata(videoId).then(async (dto) => {
      if (dto === null) {
        this.transientFailedVideoIds.add(videoId);
        this.scheduleCardScan();
        return;
      }

      const classification = classifyPlayerMetadata(dto);
      const topicBucket = extractEnglishTopicBucket(dto);
      await this.store.setCachedClassification(
        videoId,
        classification,
        Date.now(),
        dto.channelId,
        topicBucket?.key ?? null,
      );

      const hints = this.cardChannelHints.get(videoId) ?? cardChannelKeys;
      const allChannelKeys = dto.channelId ? [...hints, dto.channelId] : [...hints];

      if (classification.isReliableAudioSignal) {
        if (classification.language === 'english') {
          const learned = await this.store.recordConfirmedEnglishForChannels(
            allChannelKeys,
            videoId,
          );
          if (learned) {
            this.cancelQueuedForKnownChannels();
          }
        } else if (classification.language === 'portuguese' || classification.language === 'other') {
          const newlyBlocked = await this.store.recordConfirmedNonEnglishForChannels(
            allChannelKeys,
            videoId,
          );
          if (newlyBlocked) {
            this.policy = this.store.getSettings();
            this.refreshCompiledPolicy();
            this.cancelQueuedForKnownChannels();
          }
        }
      }

      this.scheduleCardScan();
    });

    return true;
  }

  private readonly scheduleCardScan = (): void => {
    if (this.scanFrameId !== null) {
      return;
    }
    if (typeof window.requestAnimationFrame === 'function') {
      this.scanFrameId = window.requestAnimationFrame(() => {
        this.scanFrameId = null;
        this.scanCardsNow();
      });
    } else {
      this.scanFrameId = window.setTimeout(() => {
        this.scanFrameId = null;
        this.scanCardsNow();
      }, 16);
    }
  };

  private scheduleReplacementSync(delayMs = REPLACEMENT_DEBOUNCE_MS): void {
    if (window.location.pathname !== '/' || !this.compiledPolicy.enabled) {
      return;
    }
    this.clearReplacementTimer();
    this.replacementTimer = window.setTimeout(() => {
      this.replacementTimer = null;
      void this.runHomepageReplacementSync();
    }, delayMs);
  }

  private async runHomepageReplacementSync(): Promise<void> {
    if (window.location.pathname !== '/' || !this.compiledPolicy.enabled) {
      clearInlineReplacements(document);
      return;
    }

    const generation = this.replacementGeneration;
    const cards = findVideoCards(document);
    let nativeEnglishCount = 0;
    const blockedTopicCounts = new Map<string, number>();
    const existingVideoIds = new Set<string>();

    for (const card of cards) {
      existingVideoIds.add(card.videoId);
      if (card.element.dataset.oeyVisible === 'true') {
        nativeEnglishCount += 1;
        continue;
      }
      const entry = this.store.getCachedEntry(card.videoId);
      if (entry?.topicKey && (entry.language === 'portuguese' || entry.language === 'other')) {
        blockedTopicCounts.set(entry.topicKey, (blockedTopicCounts.get(entry.topicKey) ?? 0) + 1);
      }
    }

    const replacements = await this.replacements.resolveReplacements({
      nativeEnglishCount,
      blockedTopicCounts,
      existingVideoIds,
      compiledPolicy: this.compiledPolicy,
    });

    if (
      generation !== this.replacementGeneration ||
      window.location.pathname !== '/' ||
      !this.compiledPolicy.enabled
    ) {
      return;
    }

    syncInlineReplacements(document, replacements, !this.compiledPolicy.enabled, (dismissedId) => {
      this.replacements.dismissVideo(dismissedId);
      this.scheduleReplacementSync(0);
    });
  }

  private scanCardsNow(): void {
    const compiled = this.compiledPolicy;
    const version = this.policyVersion;
    syncPausedRootClass(document, !compiled.enabled);

    const cards = findVideoCards(document);
    let activeLookahead = this.fetcher.pendingCount();
    let anyCardChanged = false;

    for (const card of cards) {
      const prev = this.appliedCards.get(card.element);
      if (prev && prev.resolved && prev.videoId === card.videoId && prev.policyVersion === version) {
        continue;
      }

      if (card.channelKeys.length > 0) {
        this.cardChannelHints.set(card.videoId, card.channelKeys);
      }

      const cachedEntry = this.store.getCachedEntry(card.videoId);
      const cached = this.store.getCachedClassification(card.videoId);
      const allChannelKeys = cachedEntry?.channelId
        ? [...card.channelKeys, cachedEntry.channelId]
        : card.channelKeys;

      const isAllowedChannel = matchesChannelSet(compiled.allowedSet, allChannelKeys);
      const isBlockedChannel = matchesChannelSet(compiled.blockedSet, allChannelKeys);
      const isLearnedEnglish =
        !isBlockedChannel && this.store.isLearnedEnglishChannel(allChannelKeys);

      const resolvedByPolicyOrCache =
        !compiled.enabled ||
        isAllowedChannel ||
        isBlockedChannel ||
        isLearnedEnglish ||
        cached !== null ||
        this.transientFailedVideoIds.has(card.videoId) ||
        this.fetcher.isCircuitOpen();

      if (resolvedByPolicyOrCache) {
        const classification: ClassificationResult =
          cached ??
          (isLearnedEnglish
            ? {
                language: 'english',
                rawCode: 'en',
                source: 'audio_track_original',
                isReliableAudioSignal: true,
              }
            : unknownClassification());
        const decision = evaluateCompiledFilterDecision(classification, compiled, allChannelKeys);
        applyCardDecision(card.element, card.videoId, decision);
        this.appliedCards.set(card.element, {
          videoId: card.videoId,
          policyVersion: version,
          resolved: true,
        });
        anyCardChanged = true;
        continue;
      }

      if (!prev || prev.videoId !== card.videoId || prev.resolved) {
        markCardUnresolved(card.element, card.videoId);
        this.appliedCards.set(card.element, {
          videoId: card.videoId,
          policyVersion: version,
          resolved: false,
        });
        anyCardChanged = true;
      }

      if (activeLookahead < MAX_LOOKAHEAD_BATCH) {
        if (this.enqueueCardLookup(card.videoId, card.channelKeys)) {
          activeLookahead += 1;
        }
      }
    }

    if (anyCardChanged || this.lastShelfPolicyVersion !== version) {
      updateEmptyShelves(document, !compiled.enabled);
      this.lastShelfPolicyVersion = version;
      if (window.location.pathname === '/' && compiled.enabled) {
        this.scheduleReplacementSync();
      }
    }

    if (this.currentVideoId && this.activeClassification) {
      this.applyActiveVideoPolicy(this.currentVideoId, this.activeClassification);
    }

    const canAllowActiveChannel = Boolean(
      this.currentChannelId &&
        this.activeClassification?.language === 'english' &&
        !matchesChannelSet(compiled.allowedSet, [this.currentChannelId]),
    );

    updateStatusPill(
      document,
      {
        canAllowActiveChannel,
        pausedOnPage: this.pausedOnPage,
        rateLimited: this.fetcher.isCircuitOpen(),
      },
      {
        onTogglePause: () => {
          this.togglePauseOnPage();
        },
        onAllowActiveChannel: () => {
          if (!this.currentChannelId) {
            return;
          }
          void this.store.addAllowedChannels([this.currentChannelId]).then((updated) => {
            this.policy = updated;
            this.refreshCompiledPolicy();
            this.cancelQueuedForKnownChannels();
            this.scanCardsNow();
          });
        },
      },
    );
  }

  private getActiveVideoId(): string | null {
    try {
      return parseVideoIdFromUrl(new URL(window.location.href));
    } catch {
      return null;
    }
  }
}

const controller = new YouTubeFilterController();
void controller.start();
