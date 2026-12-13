export const MAX_CONSECUTIVE_SHORTS_SKIPS = 5;

export interface ShortsSkipDecision {
  shouldSkip: boolean;
  pausedByLimit: boolean;
}

export class ShortsSkipper {
  private readonly maxConsecutiveSkips: number;
  private consecutiveSkips = 0;
  private readonly skippedVideoIds = new Set<string>();

  constructor(maxConsecutiveSkips = MAX_CONSECUTIVE_SHORTS_SKIPS) {
    this.maxConsecutiveSkips = Math.max(1, maxConsecutiveSkips);
  }

  decideSkip(videoId: string): ShortsSkipDecision {
    if (this.skippedVideoIds.has(videoId)) {
      return {
        shouldSkip: false,
        pausedByLimit: this.consecutiveSkips >= this.maxConsecutiveSkips,
      };
    }

    if (this.consecutiveSkips >= this.maxConsecutiveSkips) {
      return { shouldSkip: false, pausedByLimit: true };
    }

    this.consecutiveSkips += 1;
    this.skippedVideoIds.add(videoId);
    return { shouldSkip: true, pausedByLimit: false };
  }

  recordEnglishShown(): void {
    this.consecutiveSkips = 0;
  }

  resetSession(): void {
    this.consecutiveSkips = 0;
    this.skippedVideoIds.clear();
  }

  getConsecutiveSkips(): number {
    return this.consecutiveSkips;
  }
}
