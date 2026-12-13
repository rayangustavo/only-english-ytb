import { describe, expect, it } from 'vitest';
import {
  type StagedCardInput,
  createInitialStageState,
  detectSurfaceKind,
  evaluateSurfaceStage,
  supportsInlineReplacements,
} from '../../src/core/surface-stage';

function makeCards(
  specs: Array<{ resolved: boolean; action?: 'show' | 'hide' }>,
): StagedCardInput[] {
  return specs.map((s, index) => ({
    index,
    videoId: `vid${String(index).padStart(8, '0')}`,
    resolved: s.resolved,
    decisionAction: s.resolved ? (s.action ?? 'show') : null,
  }));
}

describe('surface-stage', () => {
  it('detects YouTube surface kinds and replacement eligibility accurately', () => {
    expect(detectSurfaceKind('/')).toBe('home');
    expect(detectSurfaceKind('/feed/subscriptions')).toBe('subscriptions');
    expect(detectSurfaceKind('/results')).toBe('search');
    expect(detectSurfaceKind('/watch')).toBe('watch_sidebar');
    expect(detectSurfaceKind('/@Fireship/videos')).toBe('channel');
    expect(detectSurfaceKind('/shorts/77QG4eYW9s0')).toBe('other');

    expect(supportsInlineReplacements('home')).toBe(true);
    expect(supportsInlineReplacements('watch_sidebar')).toBe(true);
    expect(supportsInlineReplacements('subscriptions')).toBe(false);
    expect(supportsInlineReplacements('search')).toBe(false);
  });

  it('holds back cached later cards during staging until the entire initial window resolves, then commits atomically', () => {
    const state = createInitialStageState();
    const initialCards = makeCards([
      { resolved: false },
      { resolved: true, action: 'show' },
      { resolved: true, action: 'hide' },
      { resolved: true, action: 'show' },
    ]);

    const pendingPlan = evaluateSurfaceStage(initialCards, state, 4, false);
    expect(pendingPlan.shouldCommitNow).toBe(false);
    expect(pendingPlan.revealIndices).toEqual([]);

    const resolvedCards = makeCards([
      { resolved: true, action: 'show' },
      { resolved: true, action: 'show' },
      { resolved: true, action: 'hide' },
      { resolved: true, action: 'show' },
      { resolved: true, action: 'show' },
      { resolved: false },
    ]);

    const commitPlan = evaluateSurfaceStage(resolvedCards, state, 4, false);
    expect(commitPlan.shouldCommitNow).toBe(true);
    expect(commitPlan.revealIndices).toEqual([0, 1, 3, 4]);
    expect(commitPlan.hideIndices).toEqual([2]);
    expect(commitPlan.nextFrontierIndex).toBe(5);
  });

  it('enforces strict monotonic frontier after commit so out-of-order later cards never jump above earlier ones', () => {
    const committedState = { committed: true, committedFrontierIndex: 3 };
    const cardsWithGap = makeCards([
      { resolved: true, action: 'show' },
      { resolved: true, action: 'show' },
      { resolved: true, action: 'hide' },
      { resolved: false }, // index 3 still pending
      { resolved: true, action: 'show' }, // index 4 resolved early — must wait
    ]);

    const holdPlan = evaluateSurfaceStage(cardsWithGap, committedState, 3, false);
    expect(holdPlan.revealIndices).toEqual([]);
    expect(holdPlan.nextFrontierIndex).toBe(3);

    const cardsFilled = makeCards([
      { resolved: true, action: 'show' },
      { resolved: true, action: 'show' },
      { resolved: true, action: 'hide' },
      { resolved: true, action: 'show' },
      { resolved: true, action: 'show' },
    ]);

    const advancePlan = evaluateSurfaceStage(cardsFilled, committedState, 3, false);
    expect(advancePlan.revealIndices).toEqual([3, 4]);
    expect(advancePlan.nextFrontierIndex).toBe(5);
  });

  it('locks frontier on timeout so slow cards above already-visible items never retroactively pop in', () => {
    const state = createInitialStageState();
    const partialCards = makeCards([
      { resolved: true, action: 'show' },
      { resolved: false }, // slow card at index 1
      { resolved: true, action: 'show' },
      { resolved: true, action: 'hide' },
    ]);

    const timeoutPlan = evaluateSurfaceStage(partialCards, state, 4, true);
    expect(timeoutPlan.shouldCommitNow).toBe(true);
    expect(timeoutPlan.revealIndices).toEqual([0, 2]);
    expect(timeoutPlan.nextFrontierIndex).toBe(4);

    // Even when index 1 resolves later, frontier is already at 4 so index 1 never shifts index 2.
    const postTimeoutState = { committed: true, committedFrontierIndex: 4 };
    const laterCards = makeCards([
      { resolved: true, action: 'show' },
      { resolved: true, action: 'show' },
      { resolved: true, action: 'show' },
      { resolved: true, action: 'hide' },
    ]);
    const postPlan = evaluateSurfaceStage(laterCards, postTimeoutState, 4, true);
    expect(postPlan.revealIndices).toEqual([]);
  });
});
