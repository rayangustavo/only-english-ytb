import { classifyPlayerMetadata, unknownClassification } from '../core/classifier';
import { DEFAULT_FILTER_POLICY, evaluateFilterDecision } from '../core/filter';
import { normalizeChannelKey } from '../core/language';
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
import { findVideoCards } from './dom-cards';
import {
  MSG_REQUEST_METADATA,
  YOUTUBE_ORIGIN,
  parseVideoIdFromUrl,
  validateFeedVideoIdsMessage,
  validatePlayerMetadataMessage,
} from './protocol';
import { WatchMetadataFetcher } from './watch-metadata-fetcher';

const ACTIVE_VIDEO_FALLBACK_FETCH_MS = 1400;
const ACTIVE_VIDEO_FAIL_CLOSED_MS = 3000;
const MAX_LOOKAHEAD_BATCH = 24;
const INITIAL_ROUTE_LOOKUP_BUDGET = 40;
const SCROLL_BUDGET_INCREMENT = 24;
const MAX_ROUTE_LOOKUP_BUDGET = 240;
const SCROLL_GRANT_THRESHOLD_PX = 250;

export class YouTubeFilterController {
  private readonly store: LocalStore;
  private readonly fetcher: WatchMetadataFetcher;
  private policy: FilterPolicy = {
    ...DEFAULT_FILTER_POLICY,
    allowedChannelIds: [],
    blockedChannelIds: [],
  };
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
  private scanFrameId: number | null = null;
  private fallbackFetchTimer: number | null = null;
  private failClosedTimer: number | null = null;
  private observer: MutationObserver | null = null;

  constructor(
    store: LocalStore = new LocalStore(),
    fetcher: WatchMetadataFetcher = new WatchMetadataFetcher(),
  ) {
    this.store = store;
    this.fetcher = fetcher;
  }

  async start(): Promise<void> {
    await this.store.load();
    this.policy = this.store.getSettings();
    syncPausedRootClass(document, !this.effectivePolicy().enabled);

    window.addEventListener('message', this.handleMessage);
    window.addEventListener('scroll', this.handleScroll, { passive: true });
    document.addEventListener('yt-navigate-finish', this.handleRouteChange);
    document.addEventListener('play', this.handleVideoPlay, true);

    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', this.bootstrapDom, { once: true });
    } else {
      this.bootstrapDom();
    }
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
    this.observer = new MutationObserver(() => {
      if (window.location.href !== this.currentUrl) {
        this.handleRouteChange();
        return;
      }
      this.scheduleCardScan();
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

  private effectivePolicy(): FilterPolicy {
    return {
      ...this.policy,
      enabled: this.policy.enabled && !this.pausedOnPage,
    };
  }

  private isChannelAllowed(channelKeys: readonly string[]): boolean {
    if (this.policy.allowedChannelIds.length === 0 || channelKeys.length === 0) {
      return false;
    }
    const allowed = new Set(this.policy.allowedChannelIds);
    return channelKeys.some((k) => {
      const n = normalizeChannelKey(k);
      return n !== null && allowed.has(n);
    });
  }

  private isChannelBlocked(channelKeys: readonly string[]): boolean {
    if (this.policy.blockedChannelIds.length === 0 || channelKeys.length === 0) {
      return false;
    }
    const blocked = new Set(this.policy.blockedChannelIds);
    return channelKeys.some((k) => {
      const n = normalizeChannelKey(k);
      return n !== null && blocked.has(n);
    });
  }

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
      this.transientFailedVideoIds.clear();
      this.routeRequestedVideoIds.clear();
      this.cardChannelHints.clear();
      this.routeLookupBudget = INITIAL_ROUTE_LOOKUP_BUDGET;
      this.lastScrollGrantY = window.scrollY;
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
    const feedVideoIds = validateFeedVideoIdsMessage(event);
    if (feedVideoIds) {
      this.prefetchFeedVideoIds(feedVideoIds);
      return;
    }

    const expectedVideoId = this.getActiveVideoId();
    const dto = validatePlayerMetadataMessage(event, expectedVideoId);
    if (!dto) {
      return;
    }
    void this.handleResolvedActiveVideo(dto);
  };

  private prefetchFeedVideoIds(videoIds: readonly string[]): void {
    if (!this.effectivePolicy().enabled || this.fetcher.isCircuitOpen()) {
      return;
    }
    let queued = 0;
    for (const videoId of videoIds) {
      if (queued >= MAX_LOOKAHEAD_BATCH) {
        break;
      }
      if (this.enqueueCardLookup(videoId, this.cardChannelHints.get(videoId) ?? [])) {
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
    this.activeClassification = classification;
    await this.store.setCachedClassification(dto.videoId, classification, Date.now(), dto.channelId);

    if (
      dto.channelId &&
      classification.isReliableAudioSignal &&
      (classification.language === 'portuguese' || classification.language === 'other')
    ) {
      const newlyBlocked = await this.store.recordConfirmedNonEnglishForChannels(
        [dto.channelId],
        dto.videoId,
      );
      if (newlyBlocked) {
        this.policy = this.store.getSettings();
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
    const decision = evaluateFilterDecision(
      this.activeClassification,
      this.effectivePolicy(),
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

  private applyActiveVideoPolicy(videoId: string, classification: ClassificationResult): void {
    if (this.allowedOnceVideoId === videoId) {
      clearPlayerVeil(document);
      return;
    }

    const decision = evaluateFilterDecision(
      classification,
      this.effectivePolicy(),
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
          this.scanCardsNow();
        });
      },
    });
    pauseVideosInside(container);
  }

  private enqueueCardLookup(videoId: string, cardChannelKeys: readonly string[]): boolean {
    if (!this.effectivePolicy().enabled) {
      return false;
    }
    if (this.store.getCachedClassification(videoId) !== null) {
      return false;
    }
    if (this.isChannelAllowed(cardChannelKeys) || this.isChannelBlocked(cardChannelKeys)) {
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
      await this.store.setCachedClassification(videoId, classification, Date.now(), dto.channelId);

      if (
        classification.isReliableAudioSignal &&
        (classification.language === 'portuguese' || classification.language === 'other')
      ) {
        const hints = this.cardChannelHints.get(videoId) ?? cardChannelKeys;
        const allChannelKeys = dto.channelId ? [...hints, dto.channelId] : [...hints];
        const newlyBlocked = await this.store.recordConfirmedNonEnglishForChannels(
          allChannelKeys,
          videoId,
        );
        if (newlyBlocked) {
          this.policy = this.store.getSettings();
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

  private scanCardsNow(): void {
    const policy = this.effectivePolicy();
    syncPausedRootClass(document, !policy.enabled);

    const cards = findVideoCards(document);
    let activeLookahead = this.fetcher.pendingCount();

    for (const card of cards) {
      if (card.channelKeys.length > 0) {
        this.cardChannelHints.set(card.videoId, card.channelKeys);
      }

      const cachedEntry = this.store.getCachedEntry(card.videoId);
      const cached = this.store.getCachedClassification(card.videoId);
      const allChannelKeys = cachedEntry?.channelId
        ? [...card.channelKeys, cachedEntry.channelId]
        : card.channelKeys;

      const resolvedByPolicyOrCache =
        !policy.enabled ||
        this.isChannelAllowed(allChannelKeys) ||
        this.isChannelBlocked(allChannelKeys) ||
        cached !== null ||
        this.transientFailedVideoIds.has(card.videoId) ||
        this.fetcher.isCircuitOpen();

      if (resolvedByPolicyOrCache) {
        const classification = cached ?? unknownClassification();
        const decision = evaluateFilterDecision(classification, policy, allChannelKeys);
        applyCardDecision(card.element, card.videoId, decision);
        continue;
      }

      markCardUnresolved(card.element, card.videoId);

      if (activeLookahead < MAX_LOOKAHEAD_BATCH) {
        if (this.enqueueCardLookup(card.videoId, card.channelKeys)) {
          activeLookahead += 1;
        }
      }
    }

    updateEmptyShelves(document, !policy.enabled);

    if (this.currentVideoId && this.activeClassification) {
      this.applyActiveVideoPolicy(this.currentVideoId, this.activeClassification);
    }

    const canAllowActiveChannel = Boolean(
      this.currentChannelId &&
        this.activeClassification?.language === 'english' &&
        !this.isChannelAllowed([this.currentChannelId]),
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
          this.pausedOnPage = !this.pausedOnPage;
          this.scanCardsNow();
        },
        onAllowActiveChannel: () => {
          if (!this.currentChannelId) {
            return;
          }
          void this.store.addAllowedChannels([this.currentChannelId]).then((updated) => {
            this.policy = updated;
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
