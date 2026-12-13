import { findPreferredEnglishTrackId } from '../core/audio-track-selector';
import { classifyPlayerMetadata, unknownClassification } from '../core/classifier';
import {
  type CompiledFilterPolicy,
  DEFAULT_FILTER_POLICY,
  compileFilterPolicy,
  evaluateCompiledFilterDecision,
  matchesChannelSet,
} from '../core/filter';
import { ShortsSkipper } from '../core/shorts-skipper';
import {
  type StagedCardInput,
  type SurfaceKind,
  type SurfaceStageState,
  createInitialStageState,
  detectSurfaceKind,
  evaluateSurfaceStage,
  getInitialWindowSize,
  supportsInlineReplacements,
} from '../core/surface-stage';
import { extractEnglishTopicBucket } from '../core/topic-extractor';
import type {
  ClassificationResult,
  FilterDecision,
  FilterPolicy,
  PlayerMetadataDTO,
  ReplacementVideoCandidate,
} from '../core/types';
import { LocalStore } from '../storage/local-store';
import {
  applyCardDecision,
  clearPlayerVeil,
  findPlayerContainer,
  markCardUnresolved,
  pauseVideosInside,
  renderPlayerVeil,
  syncPausedRootClass,
  triggerNextShortNavigation,
  updateEmptyShelves,
  updateStatusPill,
} from './dom-actions';
import { type DomVideoCard, findVideoCards, hasRelevantCardMutations } from './dom-cards';
import {
  clearInlineReplacements,
  mountLockedInlineReplacements,
} from './inline-cards';
import {
  type FeedPrefetchItem,
  MSG_FORCE_ORIGINAL_AUDIO,
  MSG_NAVIGATE_VIDEO,
  MSG_REQUEST_METADATA,
  YOUTUBE_ORIGIN,
  parseVideoIdFromUrl,
  validateFeedPrefetchMessage,
  validatePlayerMetadataMessage,
} from './protocol';
import { ReplacementEngine } from './replacement-engine';
import { hideSurfaceSkeleton, showSurfaceSkeleton } from './skeletons';
import { WatchMetadataFetcher } from './watch-metadata-fetcher';

const ACTIVE_VIDEO_FALLBACK_FETCH_MS = 1400;
const ACTIVE_VIDEO_FAIL_CLOSED_MS = 3000;
const SHORTS_SKIP_RETRY_DELAYS_MS = [200, 700, 1400, 2200, 3200];
const SKELETON_SHOW_DELAY_MS = 120;
const STAGE_MAX_WAIT_MS = 2200;
const REPLACEMENT_COMMIT_CAP_MS = 1200;
const REPLACEMENT_TIMEOUT_CAP_MS = 350;
const MAX_LOOKAHEAD_BATCH = 24;
const INITIAL_ROUTE_LOOKUP_BUDGET = 40;
const SCROLL_BUDGET_INCREMENT = 24;
const MAX_ROUTE_LOOKUP_BUDGET = 240;
const SCROLL_GRANT_THRESHOLD_PX = 250;

interface CardEvaluation {
  card: DomVideoCard;
  resolved: boolean;
  decision: FilterDecision | null;
  topicKey: string | null;
  language: ClassificationResult['language'] | null;
}

export class YouTubeFilterController {
  private readonly store: LocalStore;
  private readonly fetcher: WatchMetadataFetcher;
  private readonly replacements: ReplacementEngine;
  private readonly shortsSkipper = new ShortsSkipper();
  private policy: FilterPolicy = {
    ...DEFAULT_FILTER_POLICY,
    allowedChannelIds: [],
    blockedChannelIds: [],
  };
  private compiledPolicy: CompiledFilterPolicy = compileFilterPolicy(this.policy);
  private policyVersion = 1;
  private lastAppliedPolicyVersion = 1;
  private pausedOnPage = false;
  private currentUrl = '';
  private currentSurface: SurfaceKind = 'other';
  private currentVideoId: string | null = null;
  private currentChannelId: string | null = null;
  private currentVideoTopicKey: string | null = null;
  private currentPreferredEnglishTrackId: string | null = null;
  private allowedOnceVideoId: string | null = null;
  private activeMetadataResolvedFor: string | null = null;
  private activeClassification: ClassificationResult | null = null;
  private transientFailedVideoIds = new Set<string>();
  private routeRequestedVideoIds = new Set<string>();
  private routeLookupBudget = INITIAL_ROUTE_LOOKUP_BUDGET;
  private lastScrollGrantY = 0;
  private cardChannelHints = new Map<string, string[]>();

  private routeGeneration = 0;
  private stageState: SurfaceStageState = createInitialStageState();
  private stageTimedOut = false;
  private stageCommitting = false;
  private skeletonDelayTimer: number | null = null;
  private stageMaxWaitTimer: number | null = null;

  private scanFrameId: number | null = null;
  private fallbackFetchTimer: number | null = null;
  private failClosedTimer: number | null = null;
  private shortsSkipTimers: number[] = [];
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
    if (typeof chrome !== 'undefined' && chrome.storage?.onChanged) {
      chrome.storage.onChanged.addListener(this.handleStorageChanged);
    }

    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', this.bootstrapDom, { once: true });
    } else {
      this.bootstrapDom();
    }
  }

  stop(): void {
    this.clearStageTimers();
    this.clearActiveTimers();
    this.clearShortsSkipTimer();
    if (this.scanFrameId !== null) {
      if (typeof window.cancelAnimationFrame === 'function') {
        window.cancelAnimationFrame(this.scanFrameId);
      } else {
        window.clearTimeout(this.scanFrameId);
      }
      this.scanFrameId = null;
    }
    this.observer?.disconnect();
    this.observer = null;
    window.removeEventListener('message', this.handleMessage);
    window.removeEventListener('scroll', this.handleScroll);
    window.removeEventListener('pagehide', this.handlePageFlush);
    window.removeEventListener('keydown', this.handleKeydown);
    document.removeEventListener('visibilitychange', this.handleVisibilityChange);
    document.removeEventListener('yt-navigate-finish', this.handleRouteChange);
    document.removeEventListener('play', this.handleVideoPlay, true);
    document.removeEventListener('click', this.handleHomepageChipClick, true);
    document.removeEventListener('DOMContentLoaded', this.bootstrapDom);
    if (typeof chrome !== 'undefined' && chrome.storage?.onChanged) {
      chrome.storage.onChanged.removeListener(this.handleStorageChanged);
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

  private clearStageTimers(): void {
    if (this.skeletonDelayTimer !== null) {
      window.clearTimeout(this.skeletonDelayTimer);
      this.skeletonDelayTimer = null;
    }
    if (this.stageMaxWaitTimer !== null) {
      window.clearTimeout(this.stageMaxWaitTimer);
      this.stageMaxWaitTimer = null;
    }
  }

  private resetSurfaceStage(surface: SurfaceKind): void {
    this.clearStageTimers();
    this.routeGeneration += 1;
    this.currentSurface = surface;
    this.stageState = createInitialStageState();
    this.stageTimedOut = false;
    this.stageCommitting = false;
    hideSurfaceSkeleton(document);
    clearInlineReplacements(document);

    if (!this.compiledPolicy.enabled || surface === 'other') {
      this.stageState.committed = true;
      return;
    }

    const generation = this.routeGeneration;
    this.skeletonDelayTimer = window.setTimeout(() => {
      this.skeletonDelayTimer = null;
      if (
        generation === this.routeGeneration &&
        !this.stageState.committed &&
        this.compiledPolicy.enabled
      ) {
        showSurfaceSkeleton(document, this.currentSurface);
      }
    }, SKELETON_SHOW_DELAY_MS);

    this.stageMaxWaitTimer = window.setTimeout(() => {
      this.stageMaxWaitTimer = null;
      if (generation === this.routeGeneration && !this.stageState.committed) {
        this.stageTimedOut = true;
        this.scheduleCardScan();
      }
    }, STAGE_MAX_WAIT_MS);
  }

  private readonly handleStorageChanged = (
    changes: Record<string, chrome.storage.StorageChange>,
    areaName: string,
  ): void => {
    if (areaName !== 'local') {
      return;
    }

    const prevEnabled = this.policy.enabled;
    const prevEnableInline = this.policy.enableInlineReplacements;
    const prevForceAudio = this.policy.forceOriginalEnglishAudio;
    const diff = this.store.applyExternalChanges(changes);

    if (diff.settingsChanged) {
      this.policy = this.store.getSettings();
      this.refreshCompiledPolicy();
      if (!this.policy.autoSkipNonEnglishShorts) {
        this.clearShortsSkipTimer();
      }
      if (!this.policy.enableInlineReplacements) {
        clearInlineReplacements(document);
      } else if (
        (!prevEnabled && this.policy.enabled && this.compiledPolicy.enabled) ||
        (!prevEnableInline && supportsInlineReplacements(this.currentSurface))
      ) {
        this.resetSurfaceStage(this.currentSurface);
      }
      if (
        !prevForceAudio &&
        this.policy.forceOriginalEnglishAudio &&
        this.currentVideoId &&
        this.activeClassification?.language === 'english'
      ) {
        this.maybeForceOriginalEnglishAudio(this.currentVideoId, this.activeClassification);
      }
    }

    if (diff.cacheCleared) {
      this.routeRequestedVideoIds.clear();
      this.transientFailedVideoIds.clear();
    }

    if (diff.settingsChanged || diff.learnedChanged || diff.cacheChanged) {
      this.cancelQueuedForKnownChannels();
      this.scanCardsNow();
    }
  };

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
    if (this.currentSurface !== 'home') {
      return;
    }
    const target = event.target;
    if (target instanceof HTMLElement && target.closest('yt-chip-cloud-chip-renderer')) {
      this.replacements.resetRoute();
      this.resetSurfaceStage('home');
      this.scheduleCardScan();
    }
  };

  private togglePauseOnPage(): void {
    this.pausedOnPage = !this.pausedOnPage;
    this.refreshCompiledPolicy();
    if (this.pausedOnPage) {
      this.clearStageTimers();
      hideSurfaceSkeleton(document);
      clearInlineReplacements(document);
      this.stageState.committed = true;
    } else {
      this.resetSurfaceStage(detectSurfaceKind(window.location.pathname));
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
    const nextSurface = detectSurfaceKind(window.location.pathname);
    const routeChanged = nextUrl !== this.currentUrl;
    const videoChanged = nextVideoId !== this.currentVideoId;

    this.currentUrl = nextUrl;
    this.currentVideoId = nextVideoId;

    if (routeChanged) {
      if (!window.location.pathname.startsWith('/shorts/')) {
        this.clearShortsSkipTimer();
        this.shortsSkipper.resetSession();
      }
      this.fetcher.clearQueue();
      this.replacements.resetRoute();
      this.transientFailedVideoIds.clear();
      this.routeRequestedVideoIds.clear();
      this.cardChannelHints.clear();
      this.routeLookupBudget = INITIAL_ROUTE_LOOKUP_BUDGET;
      this.lastScrollGrantY = window.scrollY;
      this.policyVersion += 1;
      this.resetSurfaceStage(nextSurface);
    }

    if (videoChanged) {
      this.clearShortsSkipTimer();
      this.allowedOnceVideoId = null;
      this.currentChannelId = null;
      this.currentVideoTopicKey = null;
      this.currentPreferredEnglishTrackId = null;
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
        this.currentVideoTopicKey = cachedEntry?.topicKey ?? null;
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
    this.currentVideoTopicKey = topicBucket?.key ?? null;
    this.currentPreferredEnglishTrackId = findPreferredEnglishTrackId(dto);
    this.activeClassification = classification;
    await this.store.setCachedClassification(
      dto.videoId,
      classification,
      Date.now(),
      dto.channelId,
      this.currentVideoTopicKey,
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

  private clearShortsSkipTimer(): void {
    for (const id of this.shortsSkipTimers) {
      window.clearTimeout(id);
    }
    this.shortsSkipTimers = [];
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

  private maybeForceOriginalEnglishAudio(
    videoId: string,
    classification: ClassificationResult,
  ): void {
    if (!this.policy.forceOriginalEnglishAudio || classification.language !== 'english') {
      return;
    }
    window.postMessage(
      {
        type: MSG_FORCE_ORIGINAL_AUDIO,
        videoId,
        preferredTrackId: this.currentPreferredEnglishTrackId,
      },
      YOUTUBE_ORIGIN,
    );
  }

  private applyActiveVideoPolicy(videoId: string, classification: ClassificationResult): void {
    if (this.allowedOnceVideoId === videoId) {
      this.clearShortsSkipTimer();
      clearPlayerVeil(document);
      return;
    }

    const decision = evaluateCompiledFilterDecision(
      classification,
      this.compiledPolicy,
      this.currentChannelId ? [this.currentChannelId] : [],
    );

    if (decision.action === 'show') {
      this.clearShortsSkipTimer();
      if (window.location.pathname.startsWith('/shorts/')) {
        this.shortsSkipper.recordEnglishShown();
      }
      clearPlayerVeil(document);
      if (classification.language === 'english') {
        this.maybeForceOriginalEnglishAudio(videoId, classification);
      }
      return;
    }

    const container = findPlayerContainer(document, window.location.pathname);
    const renderVeil = (extraNote: string | null = null): void => {
      const targetContainer = findPlayerContainer(document, window.location.pathname) ?? container;
      if (!targetContainer) {
        return;
      }
      renderPlayerVeil(document, targetContainer, videoId, classification, {
        channelId: this.currentChannelId,
        extraNote,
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
      pauseVideosInside(targetContainer);
    };

    let extraNote: string | null = null;
    if (window.location.pathname.startsWith('/shorts/') && this.policy.autoSkipNonEnglishShorts) {
      if (this.shortsSkipTimers.length > 0) {
        if (container) {
          pauseVideosInside(container);
        }
        return;
      }
      const skip = this.shortsSkipper.decideSkip(videoId);
      if (skip.shouldSkip) {
        if (container) {
          pauseVideosInside(container);
        }
        clearPlayerVeil(document);
        const lastIndex = SHORTS_SKIP_RETRY_DELAYS_MS.length - 1;
        SHORTS_SKIP_RETRY_DELAYS_MS.forEach((delay, index) => {
          const isFinal = index === lastIndex;
          const timerId = window.setTimeout(() => {
            if (
              this.getActiveVideoId() !== videoId ||
              this.currentVideoId !== videoId ||
              !window.location.pathname.startsWith('/shorts/')
            ) {
              this.clearShortsSkipTimer();
              return;
            }
            const clicked = triggerNextShortNavigation(document);
            if (isFinal) {
              if (!clicked) {
                this.clearShortsSkipTimer();
                renderVeil();
              } else {
                const verifyId = window.setTimeout(() => {
                  this.clearShortsSkipTimer();
                  if (
                    this.getActiveVideoId() === videoId &&
                    this.currentVideoId === videoId &&
                    window.location.pathname.startsWith('/shorts/')
                  ) {
                    renderVeil();
                  }
                }, 400);
                this.shortsSkipTimers.push(verifyId);
              }
            }
          }, delay);
          this.shortsSkipTimers.push(timerId);
        });
        return;
      }
      if (skip.pausedByLimit) {
        extraNote = 'Auto-skip paused after 5 consecutive non-English Shorts.';
      }
    }

    renderVeil(extraNote);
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

  private readonly handleNavigateReplacement = (videoId: string): void => {
    window.postMessage({ type: MSG_NAVIGATE_VIDEO, videoId }, YOUTUBE_ORIGIN);
  };

  private recordHomeMetrics(
    evaluations: readonly CardEvaluation[],
    indices: readonly number[],
  ): void {
    if (this.currentSurface !== 'home') {
      return;
    }
    for (const idx of indices) {
      const ev = evaluations[idx];
      if (!ev) {
        continue;
      }
      if (ev.language === 'english') {
        void this.store.recordHomeVideoMetric(ev.card.videoId, 'english');
      } else if (
        ev.language === 'portuguese' ||
        ev.language === 'other' ||
        ev.decision?.reason === 'blocked_channel'
      ) {
        void this.store.recordHomeVideoMetric(ev.card.videoId, 'non_english');
      }
    }
  }

  private async commitStageWithReplacements(
    generation: number,
    evaluations: readonly CardEvaluation[],
    revealIndices: readonly number[],
    hideIndices: readonly number[],
    nextFrontierIndex: number,
  ): Promise<void> {
    this.stageCommitting = true;
    this.clearStageTimers();

    const blockedTopicCounts = new Map<string, number>();
    const existingVideoIds = new Set<string>();
    if (this.currentVideoId) {
      existingVideoIds.add(this.currentVideoId);
    }
    if (this.currentSurface === 'watch_sidebar' && this.currentVideoTopicKey) {
      blockedTopicCounts.set(this.currentVideoTopicKey, 2);
    }

    for (const ev of evaluations) {
      existingVideoIds.add(ev.card.videoId);
      if (
        ev.decision?.action === 'hide' &&
        (ev.language === 'portuguese' ||
          ev.language === 'other' ||
          ev.decision.reason === 'blocked_channel')
      ) {
        const topicKey =
          ev.topicKey ??
          (ev.card.titleText
            ? (extractEnglishTopicBucket({ title: ev.card.titleText })?.key ?? null)
            : null);
        if (topicKey) {
          blockedTopicCounts.set(topicKey, (blockedTopicCounts.get(topicKey) ?? 0) + 1);
        }
      }
    }

    if (blockedTopicCounts.size === 0 && hideIndices.length > 0) {
      for (const recentKey of this.store.getRecentTopicKeys(2)) {
        blockedTopicCounts.set(recentKey, 1);
      }
    }

    const capMs = this.stageTimedOut ? REPLACEMENT_TIMEOUT_CAP_MS : REPLACEMENT_COMMIT_CAP_MS;
    const replacementPromise = this.replacements.resolveReplacements({
      nativeEnglishCount: revealIndices.length,
      blockedTopicCounts,
      existingVideoIds,
      compiledPolicy: this.compiledPolicy,
    });

    const resolvedCandidates = await Promise.race<ReplacementVideoCandidate[]>([
      replacementPromise,
      new Promise<ReplacementVideoCandidate[]>((resolve) => {
        window.setTimeout(() => resolve([]), capMs);
      }),
    ]);

    if (generation !== this.routeGeneration || !this.compiledPolicy.enabled) {
      this.stageCommitting = false;
      return;
    }

    const maxToMount = this.currentSurface === 'watch_sidebar' ? 6 : 8;
    const toMount = resolvedCandidates.slice(0, maxToMount);

    // If cold-topic replacement search finishes after the commit deadline, append cleanly without shifting visible cards.
    if (toMount.length === 0) {
      void replacementPromise.then((lateCandidates) => {
        if (
          lateCandidates.length === 0 ||
          generation !== this.routeGeneration ||
          !this.compiledPolicy.enabled ||
          !this.policy.enableInlineReplacements
        ) {
          return;
        }
        const lateToMount = lateCandidates.slice(0, maxToMount);
        const mountLate = (): void => {
          if (
            generation !== this.routeGeneration ||
            !this.compiledPolicy.enabled ||
            !this.policy.enableInlineReplacements
          ) {
            return;
          }
          const mountedCount = mountLockedInlineReplacements(
            document,
            this.currentSurface,
            lateToMount,
            this.handleNavigateReplacement,
            true,
          );
          if (mountedCount > 0) {
            void this.store.markReplacementsShown(lateToMount.map((item) => item.videoId));
          }
        };
        if (typeof window.requestAnimationFrame === 'function') {
          window.requestAnimationFrame(mountLate);
        } else {
          mountLate();
        }
      });
    }

    // Atomic single-frame reveal: apply native cards, mount locked replacements, remove skeleton.
    const commitInFrame = (): void => {
      if (generation !== this.routeGeneration || !this.compiledPolicy.enabled) {
        this.stageCommitting = false;
        return;
      }

      for (const idx of revealIndices) {
        const ev = evaluations[idx];
        if (ev?.decision) {
          applyCardDecision(ev.card.element, ev.card.videoId, ev.decision);
        }
      }
      for (const idx of hideIndices) {
        const ev = evaluations[idx];
        if (ev) {
          const decision = ev.decision ?? {
            action: 'hide' as const,
            reason: 'hidden_language' as const,
            language: 'unknown' as const,
          };
          applyCardDecision(ev.card.element, ev.card.videoId, decision);
        }
      }

      if (toMount.length > 0) {
        const mountedCount = mountLockedInlineReplacements(
          document,
          this.currentSurface,
          toMount,
          this.handleNavigateReplacement,
        );
        if (mountedCount > 0) {
          void this.store.markReplacementsShown(toMount.map((item) => item.videoId));
        }
      }

      this.recordHomeMetrics(evaluations, revealIndices);
      this.recordHomeMetrics(evaluations, hideIndices);

      hideSurfaceSkeleton(document);
      updateEmptyShelves(document, false);
      this.stageState.committed = true;
      this.stageState.committedFrontierIndex = nextFrontierIndex;
      this.stageCommitting = false;
      this.lastAppliedPolicyVersion = this.policyVersion;
    };

    if (typeof window.requestAnimationFrame === 'function') {
      window.requestAnimationFrame(commitInFrame);
    } else {
      commitInFrame();
    }
  }

  private scanCardsNow(): void {
    const compiled = this.compiledPolicy;
    const version = this.policyVersion;
    const policyChangedSinceLastApply = version !== this.lastAppliedPolicyVersion;
    syncPausedRootClass(document, !compiled.enabled);

    const cards = findVideoCards(document);

    if (!compiled.enabled) {
      this.clearStageTimers();
      hideSurfaceSkeleton(document);
      clearInlineReplacements(document);
      for (const card of cards) {
        applyCardDecision(card.element, card.videoId, {
          action: 'show',
          reason: 'filter_disabled',
          language: 'unknown',
        });
      }
      updateEmptyShelves(document, true);
      this.stageState.committed = true;
      this.lastAppliedPolicyVersion = version;
      this.refreshActiveAndPill(compiled);
      return;
    }

    let activeLookahead = this.fetcher.pendingCount();
    const evaluations: CardEvaluation[] = [];
    const stagedInputs: StagedCardInput[] = [];

    for (let i = 0; i < cards.length; i++) {
      const card = cards[i]!;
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

      let resolved =
        isAllowedChannel ||
        isBlockedChannel ||
        isLearnedEnglish ||
        cached !== null ||
        this.transientFailedVideoIds.has(card.videoId) ||
        this.fetcher.isCircuitOpen();

      let decision: FilterDecision | null = null;
      let language: ClassificationResult['language'] | null = null;

      if (resolved) {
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
        decision = evaluateCompiledFilterDecision(classification, compiled, allChannelKeys);
        language = classification.language;
      } else {
        // Enqueue within lookahead budget; if budget is already exhausted, treat as resolved hide
        // only when past the committed frontier so scrolling doesn't stall permanently.
        if (activeLookahead < MAX_LOOKAHEAD_BATCH) {
          if (this.enqueueCardLookup(card.videoId, card.channelKeys)) {
            activeLookahead += 1;
          }
        }
        const isQueuedOrInFlight = this.routeRequestedVideoIds.has(card.videoId);
        if (!isQueuedOrInFlight && this.routeRequestedVideoIds.size >= this.routeLookupBudget) {
          resolved = true;
          decision = {
            action: 'hide',
            reason: 'hidden_language',
            language: 'unknown',
          };
          language = 'unknown';
        }
      }

      evaluations.push({
        card,
        resolved,
        decision,
        topicKey: cachedEntry?.topicKey ?? null,
        language,
      });
      stagedInputs.push({
        index: i,
        videoId: card.videoId,
        resolved,
        decisionAction: decision?.action ?? null,
      });
    }

    // If user explicitly updated channel allow/block lists after commit, re-apply already-committed cards.
    if (this.stageState.committed && policyChangedSinceLastApply) {
      const limit = Math.min(this.stageState.committedFrontierIndex, evaluations.length);
      for (let i = 0; i < limit; i++) {
        const ev = evaluations[i];
        if (ev?.resolved && ev.decision) {
          applyCardDecision(ev.card.element, ev.card.videoId, ev.decision);
        }
      }
      this.lastAppliedPolicyVersion = version;
    }

    const plan = evaluateSurfaceStage(
      stagedInputs,
      this.stageState,
      getInitialWindowSize(this.currentSurface),
      this.stageTimedOut,
    );

    if (!this.stageState.committed) {
      if (this.stageCommitting) {
        this.refreshActiveAndPill(compiled);
        return;
      }

      if (!plan.shouldCommitNow) {
        for (const ev of evaluations) {
          if (!ev.resolved) {
            markCardUnresolved(ev.card.element, ev.card.videoId);
          }
        }
        this.refreshActiveAndPill(compiled);
        return;
      }

      if (this.policy.enableInlineReplacements && supportsInlineReplacements(this.currentSurface)) {
        void this.commitStageWithReplacements(
          this.routeGeneration,
          evaluations,
          plan.revealIndices,
          plan.hideIndices,
          plan.nextFrontierIndex,
        );
      } else {
        this.clearStageTimers();
        for (const idx of plan.revealIndices) {
          const ev = evaluations[idx];
          if (ev?.decision) {
            applyCardDecision(ev.card.element, ev.card.videoId, ev.decision);
          }
        }
        for (const idx of plan.hideIndices) {
          const ev = evaluations[idx];
          if (ev) {
            applyCardDecision(
              ev.card.element,
              ev.card.videoId,
              ev.decision ?? {
                action: 'hide',
                reason: 'hidden_language',
                language: 'unknown',
              },
            );
          }
        }
        this.recordHomeMetrics(evaluations, plan.revealIndices);
        this.recordHomeMetrics(evaluations, plan.hideIndices);
        hideSurfaceSkeleton(document);
        updateEmptyShelves(document, false);
        this.stageState.committed = true;
        this.stageState.committedFrontierIndex = plan.nextFrontierIndex;
        this.lastAppliedPolicyVersion = version;
      }

      this.refreshActiveAndPill(compiled);
      return;
    }

    // Post-commit monotonic reveal: only append resolved cards in sequential order below the frontier.
    if (plan.revealIndices.length > 0 || plan.hideIndices.length > 0) {
      for (const idx of plan.revealIndices) {
        const ev = evaluations[idx];
        if (ev?.decision) {
          applyCardDecision(ev.card.element, ev.card.videoId, ev.decision);
        }
      }
      for (const idx of plan.hideIndices) {
        const ev = evaluations[idx];
        if (ev?.decision) {
          applyCardDecision(ev.card.element, ev.card.videoId, ev.decision);
        }
      }
      this.recordHomeMetrics(evaluations, plan.revealIndices);
      this.recordHomeMetrics(evaluations, plan.hideIndices);
      this.stageState.committedFrontierIndex = plan.nextFrontierIndex;
      updateEmptyShelves(document, false);
    }

    this.refreshActiveAndPill(compiled);
  }

  private refreshActiveAndPill(compiled: CompiledFilterPolicy): void {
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

if (
  typeof document !== 'undefined' &&
  typeof window !== 'undefined' &&
  (globalThis as Record<string, unknown>).__OEY_DISABLE_AUTO_START__ !== true
) {
  const controller = new YouTubeFilterController();
  void controller.start();
}
