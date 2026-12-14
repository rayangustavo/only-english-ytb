import { describe, expect, it } from 'vitest';
import {
  CONFIRM_WINDOW_MS,
  COOLING_OFF_MS,
  TEMP_PAUSE_DURATION_MS,
  WRONG_ANSWER_PENALTY_MS,
  cancelOrRelock,
  confirmTemporaryPause,
  createLockedUnlockState,
  getDisciplinePhase,
  isFilterEffectivelyEnabled,
  sanitizeUnlockState,
  startUnlockChallenge,
  submitChallengeAnswer,
} from '../../src/core/discipline';

function fixedRng(values: number[]): () => number {
  let i = 0;
  return () => {
    const v = values[i % values.length]!;
    i += 1;
    return v;
  };
}

describe('discipline state machine', () => {
  it('enforces 2-step challenge, 45s wrong-answer penalty, rotation after 3 failures, 8m cooling-off, and 30m auto-relock', () => {
    const t0 = 1_700_000_000_000;
    const rng = fixedRng([0.1, 0.4, 0.7, 0.2, 0.85, 0.55]);

    let state = createLockedUnlockState();
    expect(getDisciplinePhase(state, t0)).toBe('locked');
    expect(isFilterEffectivelyEnabled(state, t0)).toBe(true);

    // Start challenge -> step 0
    state = startUnlockChallenge(state, t0, rng);
    expect(getDisciplinePhase(state, t0)).toBe('challenging');
    expect(state.stepIndex).toBe(0);
    const firstId = state.activeChallenge!.id;

    // Starting again while challenging preserves exact same challenge (no re-rolling).
    const same = startUnlockChallenge(state, t0 + 1000, rng);
    expect(same.activeChallenge?.id).toBe(firstId);

    // Wrong answer 1 -> 45s retry block
    const wrong1 = submitChallengeAnswer(state, '999', t0 + 2000, rng);
    expect(wrong1.status).toBe('wrong');
    expect(wrong1.nextState.failedAttempts).toBe(1);
    expect(wrong1.nextState.retryBlockedUntil).toBe(t0 + 2000 + WRONG_ANSWER_PENALTY_MS);

    // Immediate retry during penalty is rejected
    const blocked = submitChallengeAnswer(wrong1.nextState, state.activeChallenge!.expectedAnswer, t0 + 10_000, rng);
    expect(blocked.status).toBe('retry_blocked');

    // Wrong answer 2 and 3 after penalties -> rotates challenge
    const wrong2 = submitChallengeAnswer(wrong1.nextState, '999', t0 + 50_000, rng);
    expect(wrong2.status).toBe('wrong');
    const wrong3 = submitChallengeAnswer(wrong2.nextState, '999', t0 + 100_000, rng);
    expect(wrong3.status).toBe('rotated');
    expect(wrong3.nextState.activeChallenge?.id).not.toBe(firstId);
    expect(wrong3.nextState.failedAttempts).toBe(0);

    // Solve step 0 after penalty expires -> advances to step 1 in a different category
    const step0Category = wrong3.nextState.activeChallenge!.category;
    const step1 = submitChallengeAnswer(
      wrong3.nextState,
      wrong3.nextState.activeChallenge!.expectedAnswer,
      t0 + 150_000,
      rng,
    );
    expect(step1.status).toBe('step_passed');
    expect(step1.nextState.stepIndex).toBe(1);
    expect(step1.nextState.activeChallenge?.category).not.toBe(step0Category);
    expect(isFilterEffectivelyEnabled(step1.nextState, t0 + 150_000)).toBe(true);

    // Solve step 1 -> enters 8-minute cooling-off (filter MUST stay enabled!)
    const cooled = submitChallengeAnswer(
      step1.nextState,
      step1.nextState.activeChallenge!.expectedAnswer,
      t0 + 160_000,
      rng,
    );
    expect(cooled.status).toBe('cooling_off_started');
    expect(getDisciplinePhase(cooled.nextState, t0 + 160_000)).toBe('cooling_off');
    expect(isFilterEffectivelyEnabled(cooled.nextState, t0 + 160_000)).toBe(true);
    expect(confirmTemporaryPause(cooled.nextState, t0 + 160_000 + COOLING_OFF_MS - 1000)).toBeNull();

    // After 8 minutes -> ready_to_confirm (filter STILL enabled until user confirms!)
    const readyAt = t0 + 160_000 + COOLING_OFF_MS;
    expect(getDisciplinePhase(cooled.nextState, readyAt)).toBe('ready_to_confirm');
    expect(isFilterEffectivelyEnabled(cooled.nextState, readyAt)).toBe(true);

    // If user ignores confirmation window (> 10 min), expires back to locked.
    expect(getDisciplinePhase(cooled.nextState, readyAt + CONFIRM_WINDOW_MS + 1)).toBe('locked');

    // Confirming within window enters 30-minute temp_paused
    const paused = confirmTemporaryPause(cooled.nextState, readyAt + 5000);
    expect(paused).not.toBeNull();
    expect(getDisciplinePhase(paused!, readyAt + 5000)).toBe('temp_paused');
    expect(isFilterEffectivelyEnabled(paused!, readyAt + 5000)).toBe(false);

    // Auto-relocks automatically after 30 minutes
    expect(getDisciplinePhase(paused!, readyAt + 5000 + TEMP_PAUSE_DURATION_MS)).toBe('locked');
    expect(isFilterEffectivelyEnabled(paused!, readyAt + 5000 + TEMP_PAUSE_DURATION_MS)).toBe(true);

    // Instant 1-click relock works anytime
    const relocked = cancelOrRelock(paused!, readyAt + 10_000);
    expect(getDisciplinePhase(relocked, readyAt + 10_000)).toBe('locked');
    expect(isFilterEffectivelyEnabled(relocked, readyAt + 10_000)).toBe(true);
  });

  it('recovers cleanly from corrupt unlock state payloads', () => {
    expect(sanitizeUnlockState('corrupt')).toEqual(createLockedUnlockState());
    expect(
      sanitizeUnlockState({
        stepIndex: 99,
        activeChallenge: { id: 'bad', category: 'blockchain', prompt: 'x', options: ['a'], expectedAnswer: '5' },
        pausedUntil: -10,
      }),
    ).toEqual(createLockedUnlockState());
  });

  it('rehydrates stale localized challenge text in storage to current English text while preserving challenge id and answer index', () => {
    const sanitized = sanitizeUnlockState({
      stepIndex: 0,
      totalSteps: 2,
      activeChallenge: {
        id: 'fv-rice-theorem',
        category: 'formal_verification',
        prompt: 'Qual é o enunciado preciso do Teorema de Rice?',
        options: ['A', 'B', 'Correta', 'D', 'E'],
        expectedAnswer: '2',
      },
      lastCategory: null,
      failedAttempts: 1,
      retryBlockedUntil: 1_700_000_045_000,
      unlockReadyAt: null,
      unlockConfirmExpiresAt: null,
      pausedUntil: null,
    });

    expect(sanitized.activeChallenge?.id).toBe('fv-rice-theorem');
    expect(sanitized.activeChallenge?.prompt).toContain("Rice's Theorem");
    expect(sanitized.activeChallenge?.expectedAnswer).toBe('2');
    expect(sanitized.activeChallenge?.options).toHaveLength(5);
    expect(sanitized.activeChallenge?.options[2]).toContain('Every non-trivial semantic property');
    expect(sanitized.failedAttempts).toBe(1);
    expect(sanitized.retryBlockedUntil).toBe(1_700_000_045_000);
  });
});
