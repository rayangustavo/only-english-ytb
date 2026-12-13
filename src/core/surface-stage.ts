export type SurfaceKind =
  | 'home'
  | 'subscriptions'
  | 'search'
  | 'watch_sidebar'
  | 'channel'
  | 'other';

export interface StagedCardInput {
  index: number;
  videoId: string;
  resolved: boolean;
  decisionAction: 'show' | 'hide' | null;
}

export interface SurfaceStageState {
  committed: boolean;
  committedFrontierIndex: number;
}

export interface SurfaceStagePlan {
  shouldCommitNow: boolean;
  allInitialWindowResolved: boolean;
  revealIndices: number[];
  hideIndices: number[];
  nextFrontierIndex: number;
}

export function createInitialStageState(): SurfaceStageState {
  return {
    committed: false,
    committedFrontierIndex: 0,
  };
}

export function detectSurfaceKind(pathname: string): SurfaceKind {
  if (pathname === '/' || pathname === '') {
    return 'home';
  }
  if (pathname === '/feed/subscriptions') {
    return 'subscriptions';
  }
  if (pathname === '/results') {
    return 'search';
  }
  if (pathname === '/watch') {
    return 'watch_sidebar';
  }
  if (/^\/(?:@|channel\/|c\/|user\/)/.test(pathname)) {
    return 'channel';
  }
  return 'other';
}

export function getInitialWindowSize(surface: SurfaceKind): number {
  if (surface === 'watch_sidebar') {
    return 12;
  }
  if (surface === 'other') {
    return 12;
  }
  return 16;
}

export function supportsInlineReplacements(surface: SurfaceKind): boolean {
  return surface === 'home' || surface === 'watch_sidebar';
}

export function evaluateSurfaceStage(
  cards: readonly StagedCardInput[],
  state: SurfaceStageState,
  initialWindowSize: number,
  timedOut: boolean,
): SurfaceStagePlan {
  if (cards.length === 0) {
    return {
      shouldCommitNow: false,
      allInitialWindowResolved: false,
      revealIndices: [],
      hideIndices: [],
      nextFrontierIndex: state.committedFrontierIndex,
    };
  }

  const windowEnd = Math.min(cards.length, Math.max(1, initialWindowSize));
  let allInitialWindowResolved = true;
  for (let i = 0; i < windowEnd; i++) {
    if (!cards[i]?.resolved) {
      allInitialWindowResolved = false;
      break;
    }
  }

  if (!state.committed) {
    const shouldCommitNow = allInitialWindowResolved || timedOut;
    if (!shouldCommitNow) {
      return {
        shouldCommitNow: false,
        allInitialWindowResolved: false,
        revealIndices: [],
        hideIndices: [],
        nextFrontierIndex: 0,
      };
    }

    const revealIndices: number[] = [];
    const hideIndices: number[] = [];
    let nextFrontierIndex = 0;

    if (allInitialWindowResolved) {
      // Advance through the full contiguous resolved prefix starting at 0.
      let cursor = 0;
      while (cursor < cards.length && cards[cursor]?.resolved) {
        if (cards[cursor]?.decisionAction === 'show') {
          revealIndices.push(cursor);
        } else {
          hideIndices.push(cursor);
        }
        cursor += 1;
      }
      nextFrontierIndex = cursor;
    } else {
      // Timed out: reveal every resolved card in the initial window and lock frontier so
      // slow earlier cards never retroactively jump above already-visible cards.
      for (let i = 0; i < windowEnd; i++) {
        const card = cards[i];
        if (card?.resolved && card.decisionAction === 'show') {
          revealIndices.push(i);
        } else {
          hideIndices.push(i);
        }
      }
      nextFrontierIndex = windowEnd;
    }

    return {
      shouldCommitNow: true,
      allInitialWindowResolved,
      revealIndices,
      hideIndices,
      nextFrontierIndex,
    };
  }

  // Post-commit: strict monotonic frontier. New cards only appear below already-visible cards.
  const revealIndices: number[] = [];
  const hideIndices: number[] = [];
  let cursor = Math.min(state.committedFrontierIndex, cards.length);
  while (cursor < cards.length && cards[cursor]?.resolved) {
    if (cards[cursor]?.decisionAction === 'show') {
      revealIndices.push(cursor);
    } else {
      hideIndices.push(cursor);
    }
    cursor += 1;
  }

  return {
    shouldCommitNow: false,
    allInitialWindowResolved,
    revealIndices,
    hideIndices,
    nextFrontierIndex: cursor,
  };
}
