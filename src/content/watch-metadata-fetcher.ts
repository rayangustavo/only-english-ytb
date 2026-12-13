import {
  IncrementalPlayerResponseScanner,
  extractPlayerResponseFromWatchHtml,
} from '../core/html-player-parser';
import type { PlayerMetadataDTO } from '../core/types';
import { VIDEO_ID_REGEX, YOUTUBE_ORIGIN } from './protocol';

export interface WatchFetchResponseLike {
  ok: boolean;
  status: number;
  body?: ReadableStream<Uint8Array> | null;
  text(): Promise<string>;
}

export type WatchFetchImpl = (
  input: string,
  init: RequestInit,
) => Promise<WatchFetchResponseLike>;

export interface WatchMetadataFetcherOptions {
  fetchImpl?: WatchFetchImpl;
  maxConcurrent?: number;
  minIntervalMs?: number;
  circuitBreakerMs?: number;
  now?: () => number;
}

interface QueueItem {
  videoId: string;
  resolve: (value: PlayerMetadataDTO | null) => void;
}

const DEFAULT_MAX_CONCURRENT = 3;
const DEFAULT_MIN_INTERVAL_MS = 120;
const DEFAULT_CIRCUIT_BREAKER_MS = 60_000;
const MAX_CONSECUTIVE_FAILURES = 3;

export class WatchMetadataFetcher {
  private readonly fetchImpl: WatchFetchImpl;
  private readonly maxConcurrent: number;
  private readonly minIntervalMs: number;
  private readonly circuitBreakerMs: number;
  private readonly now: () => number;

  private readonly inFlight = new Map<string, Promise<PlayerMetadataDTO | null>>();
  private readonly activeControllers = new Set<AbortController>();
  private readonly queue: QueueItem[] = [];
  private activeCount = 0;
  private lastStartMs = 0;
  private consecutiveFailures = 0;
  private circuitOpenUntil = 0;
  private paceTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(options: WatchMetadataFetcherOptions = {}) {
    this.fetchImpl = options.fetchImpl ?? ((url, init) => fetch(url, init));
    this.maxConcurrent = Math.max(1, options.maxConcurrent ?? DEFAULT_MAX_CONCURRENT);
    this.minIntervalMs = Math.max(0, options.minIntervalMs ?? DEFAULT_MIN_INTERVAL_MS);
    this.circuitBreakerMs = Math.max(1000, options.circuitBreakerMs ?? DEFAULT_CIRCUIT_BREAKER_MS);
    this.now = options.now ?? (() => Date.now());
  }

  isCircuitOpen(): boolean {
    return this.now() < this.circuitOpenUntil;
  }

  pendingCount(): number {
    return this.inFlight.size;
  }

  cancelQueued(shouldCancel: (videoId: string) => boolean): number {
    let cancelled = 0;
    for (let i = this.queue.length - 1; i >= 0; i--) {
      const item = this.queue[i];
      if (item && shouldCancel(item.videoId)) {
        this.queue.splice(i, 1);
        this.inFlight.delete(item.videoId);
        item.resolve(null);
        cancelled += 1;
      }
    }
    return cancelled;
  }

  clearQueue(): void {
    if (this.paceTimer !== null) {
      clearTimeout(this.paceTimer);
      this.paceTimer = null;
    }
    while (this.queue.length > 0) {
      const item = this.queue.shift();
      if (item) {
        this.inFlight.delete(item.videoId);
        item.resolve(null);
      }
    }
    for (const controller of this.activeControllers) {
      controller.abort();
    }
    this.activeControllers.clear();
  }

  fetchVideoMetadata(videoId: string): Promise<PlayerMetadataDTO | null> {
    if (!VIDEO_ID_REGEX.test(videoId) || this.isCircuitOpen()) {
      return Promise.resolve(null);
    }

    const existing = this.inFlight.get(videoId);
    if (existing) {
      return existing;
    }

    const promise = new Promise<PlayerMetadataDTO | null>((resolve) => {
      this.queue.push({ videoId, resolve });
      this.drain();
    });

    this.inFlight.set(videoId, promise);
    return promise;
  }

  private drain(): void {
    if (this.isCircuitOpen()) {
      this.clearQueue();
      return;
    }

    while (this.activeCount < this.maxConcurrent && this.queue.length > 0) {
      const elapsed = this.now() - this.lastStartMs;
      if (this.lastStartMs > 0 && elapsed < this.minIntervalMs) {
        if (this.paceTimer === null) {
          this.paceTimer = setTimeout(() => {
            this.paceTimer = null;
            this.drain();
          }, this.minIntervalMs - elapsed);
        }
        return;
      }

      const item = this.queue.shift();
      if (!item) {
        return;
      }

      this.activeCount += 1;
      this.lastStartMs = this.now();
      void this.runItem(item);
    }
  }

  private async runItem(item: QueueItem): Promise<void> {
    let result: PlayerMetadataDTO | null = null;
    const abortController = typeof AbortController !== 'undefined' ? new AbortController() : null;
    let abortedEarly = false;

    if (abortController) {
      this.activeControllers.add(abortController);
    }

    try {
      const url = `${YOUTUBE_ORIGIN}/watch?v=${item.videoId}&hl=en`;
      const init: RequestInit = {
        method: 'GET',
        credentials: 'omit',
        cache: 'force-cache',
      };
      if (abortController) {
        init.signal = abortController.signal;
      }

      const response = await this.fetchImpl(url, init);

      if (response.status === 429 || response.status === 403) {
        this.tripCircuit();
      } else if (!response.ok) {
        this.recordFailure();
      } else {
        this.consecutiveFailures = 0;
        if (response.body && typeof response.body.getReader === 'function') {
          result = await this.readStreamUntilPlayerResponse(
            response.body,
            item.videoId,
            () => {
              abortedEarly = true;
              abortController?.abort();
            },
          );
        } else {
          const html = await response.text();
          result = extractPlayerResponseFromWatchHtml(html, item.videoId);
        }
      }
    } catch {
      if (!abortedEarly && !abortController?.signal.aborted) {
        this.recordFailure();
      }
    } finally {
      if (abortController) {
        this.activeControllers.delete(abortController);
      }
      this.activeCount -= 1;
      this.inFlight.delete(item.videoId);
      item.resolve(result);
      this.drain();
    }
  }

  private async readStreamUntilPlayerResponse(
    body: ReadableStream<Uint8Array>,
    videoId: string,
    onEarlyComplete: () => void,
  ): Promise<PlayerMetadataDTO | null> {
    const reader = body.getReader();
    const decoder = new TextDecoder('utf-8');
    const scanner = new IncrementalPlayerResponseScanner(videoId);

    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) {
          const finalChunk = decoder.decode();
          if (finalChunk.length > 0) {
            scanner.push(finalChunk);
          }
          break;
        }
        if (value && value.byteLength > 0) {
          const text = decoder.decode(value, { stream: true });
          const dto = scanner.push(text);
          if (dto !== null && scanner.isDone()) {
            onEarlyComplete();
            await reader.cancel().catch(() => {});
            return dto;
          }
        }
      }
    } finally {
      try {
        reader.releaseLock();
      } catch {
        // Ignore already-released reader locks.
      }
    }

    return scanner.getResult();
  }

  private recordFailure(): void {
    this.consecutiveFailures += 1;
    if (this.consecutiveFailures >= MAX_CONSECUTIVE_FAILURES) {
      this.tripCircuit();
    }
  }

  private tripCircuit(): void {
    this.circuitOpenUntil = this.now() + this.circuitBreakerMs;
    this.consecutiveFailures = 0;
    this.clearQueue();
  }
}
