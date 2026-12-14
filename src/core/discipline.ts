import { generateStepChallenge, verifyChallengeAnswer } from './challenges';
import type {
  ActiveChallenge,
  ChallengeCategory,
  DisciplinePhase,
  DisciplineUnlockState,
} from './types';

export const TOTAL_UNLOCK_STEPS = 2;
export const COOLING_OFF_MS = 8 * 60 * 1000;
export const CONFIRM_WINDOW_MS = 10 * 60 * 1000;
export const TEMP_PAUSE_DURATION_MS = 30 * 60 * 1000;
export const WRONG_ANSWER_PENALTY_MS = 45 * 1000;
export const MAX_ATTEMPTS_PER_CHALLENGE = 3;

const VALID_CATEGORIES = new Set<ChallengeCategory>([
  'formal_verification',
  'blockchain',
  'cryptography',
  'calculus',
]);

export function createLockedUnlockState(): DisciplineUnlockState {
  return {
    stepIndex: 0,
    totalSteps: TOTAL_UNLOCK_STEPS,
    activeChallenge: null,
    lastCategory: null,
    failedAttempts: 0,
    retryBlockedUntil: null,
    unlockReadyAt: null,
    unlockConfirmExpiresAt: null,
    pausedUntil: null,
  };
}

function sanitizeChallenge(raw: unknown): ActiveChallenge | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return null;
  }
  const obj = raw as Record<string, unknown>;
  if (
    typeof obj.id !== 'string' ||
    obj.id.length === 0 ||
    obj.id.length > 80 ||
    (obj.kind !== 'choice' && obj.kind !== 'numeric') ||
    typeof obj.category !== 'string' ||
    !VALID_CATEGORIES.has(obj.category as ChallengeCategory) ||
    typeof obj.prompt !== 'string' ||
    obj.prompt.length === 0 ||
    obj.prompt.length > 600 ||
    typeof obj.expectedAnswer !== 'string' ||
    obj.expectedAnswer.length === 0 ||
    obj.expectedAnswer.length > 32
  ) {
    return null;
  }

  let options: string[] | undefined;
  if (obj.kind === 'choice') {
    if (!Array.isArray(obj.options) || obj.options.length < 2 || obj.options.length > 6) {
      return null;
    }
    options = [];
    for (const opt of obj.options) {
      if (typeof opt !== 'string' || opt.length === 0 || opt.length > 400) {
        return null;
      }
      options.push(opt);
    }
    const idx = Number(obj.expectedAnswer);
    if (!Number.isInteger(idx) || idx < 0 || idx >= options.length) {
      return null;
    }
  }

  const out: ActiveChallenge = {
    id: obj.id,
    kind: obj.kind,
    category: obj.category as ChallengeCategory,
    prompt: obj.prompt,
    expectedAnswer: obj.expectedAnswer,
  };
  if (typeof obj.hint === 'string' && obj.hint.length > 0 && obj.hint.length <= 240) {
    out.hint = obj.hint;
  }
  if (options) {
    out.options = options;
  }
  return out;
}

function sanitizeTimestamp(raw: unknown): number | null {
  return typeof raw === 'number' && Number.isFinite(raw) && raw > 0 ? raw : null;
}

export function sanitizeUnlockState(raw: unknown): DisciplineUnlockState {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return createLockedUnlockState();
  }
  const obj = raw as Record<string, unknown>;
  const stepIndex =
    typeof obj.stepIndex === 'number' &&
    Number.isInteger(obj.stepIndex) &&
    obj.stepIndex >= 0 &&
    obj.stepIndex < TOTAL_UNLOCK_STEPS
      ? obj.stepIndex
      : 0;
  const failedAttempts =
    typeof obj.failedAttempts === 'number' &&
    Number.isInteger(obj.failedAttempts) &&
    obj.failedAttempts >= 0 &&
    obj.failedAttempts <= MAX_ATTEMPTS_PER_CHALLENGE
      ? obj.failedAttempts
      : 0;
  const lastCategory =
    typeof obj.lastCategory === 'string' && VALID_CATEGORIES.has(obj.lastCategory as ChallengeCategory)
      ? (obj.lastCategory as ChallengeCategory)
      : null;

  return {
    stepIndex,
    totalSteps: TOTAL_UNLOCK_STEPS,
    activeChallenge: sanitizeChallenge(obj.activeChallenge),
    lastCategory,
    failedAttempts,
    retryBlockedUntil: sanitizeTimestamp(obj.retryBlockedUntil),
    unlockReadyAt: sanitizeTimestamp(obj.unlockReadyAt),
    unlockConfirmExpiresAt: sanitizeTimestamp(obj.unlockConfirmExpiresAt),
    pausedUntil: sanitizeTimestamp(obj.pausedUntil),
  };
}

export function getDisciplinePhase(
  state: DisciplineUnlockState,
  nowMs = Date.now(),
): DisciplinePhase {
  if (state.pausedUntil !== null && nowMs < state.pausedUntil) {
    return 'temp_paused';
  }
  if (state.unlockReadyAt !== null) {
    if (nowMs < state.unlockReadyAt) {
      return 'cooling_off';
    }
    const expiresAt = state.unlockConfirmExpiresAt ?? state.unlockReadyAt + CONFIRM_WINDOW_MS;
    if (nowMs < expiresAt) {
      return 'ready_to_confirm';
    }
    return 'locked';
  }
  if (state.activeChallenge !== null) {
    return 'challenging';
  }
  return 'locked';
}

export function isFilterEffectivelyEnabled(
  state: DisciplineUnlockState,
  nowMs = Date.now(),
): boolean {
  return getDisciplinePhase(state, nowMs) !== 'temp_paused';
}

export function startUnlockChallenge(
  state: DisciplineUnlockState,
  nowMs = Date.now(),
  rng: () => number = Math.random,
): DisciplineUnlockState {
  const phase = getDisciplinePhase(state, nowMs);
  // Keep any already-active challenge, cooling-off, ready confirmation, or active pause intact.
  if (phase !== 'locked') {
    return state;
  }

  const firstChallenge = generateStepChallenge(0, rng);
  return {
    stepIndex: 0,
    totalSteps: TOTAL_UNLOCK_STEPS,
    activeChallenge: firstChallenge,
    lastCategory: null,
    failedAttempts: 0,
    retryBlockedUntil:
      state.retryBlockedUntil !== null && nowMs < state.retryBlockedUntil
        ? state.retryBlockedUntil
        : null,
    unlockReadyAt: null,
    unlockConfirmExpiresAt: null,
    pausedUntil: null,
  };
}

export interface ChallengeSubmitResult {
  nextState: DisciplineUnlockState;
  status: 'retry_blocked' | 'wrong' | 'rotated' | 'step_passed' | 'cooling_off_started' | 'invalid';
}

export function submitChallengeAnswer(
  state: DisciplineUnlockState,
  rawAnswer: string,
  nowMs = Date.now(),
  rng: () => number = Math.random,
): ChallengeSubmitResult {
  if (getDisciplinePhase(state, nowMs) !== 'challenging' || !state.activeChallenge) {
    return { nextState: state, status: 'invalid' };
  }

  if (state.retryBlockedUntil !== null && nowMs < state.retryBlockedUntil) {
    return { nextState: state, status: 'retry_blocked' };
  }

  const isCorrect = verifyChallengeAnswer(state.activeChallenge, rawAnswer);
  if (!isCorrect) {
    const nextFailed = state.failedAttempts + 1;
    const retryBlockedUntil = nowMs + WRONG_ANSWER_PENALTY_MS;
    if (nextFailed >= MAX_ATTEMPTS_PER_CHALLENGE) {
      const rotatedChallenge = generateStepChallenge(
        state.stepIndex,
        rng,
        [state.activeChallenge.id],
        state.lastCategory,
      );
      return {
        nextState: {
          ...state,
          activeChallenge: rotatedChallenge,
          failedAttempts: 0,
          retryBlockedUntil,
        },
        status: 'rotated',
      };
    }

    return {
      nextState: {
        ...state,
        failedAttempts: nextFailed,
        retryBlockedUntil,
      },
      status: 'wrong',
    };
  }

  const nextStepIndex = state.stepIndex + 1;
  if (nextStepIndex < state.totalSteps) {
    const nextChallenge = generateStepChallenge(
      nextStepIndex,
      rng,
      [state.activeChallenge.id],
      state.activeChallenge.category,
    );
    return {
      nextState: {
        ...state,
        stepIndex: nextStepIndex,
        activeChallenge: nextChallenge,
        lastCategory: state.activeChallenge.category,
        failedAttempts: 0,
        retryBlockedUntil: null,
      },
      status: 'step_passed',
    };
  }

  const unlockReadyAt = nowMs + COOLING_OFF_MS;
  return {
    nextState: {
      stepIndex: 0,
      totalSteps: TOTAL_UNLOCK_STEPS,
      activeChallenge: null,
      lastCategory: null,
      failedAttempts: 0,
      retryBlockedUntil: null,
      unlockReadyAt,
      unlockConfirmExpiresAt: unlockReadyAt + CONFIRM_WINDOW_MS,
      pausedUntil: null,
    },
    status: 'cooling_off_started',
  };
}

export function confirmTemporaryPause(
  state: DisciplineUnlockState,
  nowMs = Date.now(),
): DisciplineUnlockState | null {
  if (getDisciplinePhase(state, nowMs) !== 'ready_to_confirm') {
    return null;
  }
  return {
    ...createLockedUnlockState(),
    pausedUntil: nowMs + TEMP_PAUSE_DURATION_MS,
  };
}

export function cancelOrRelock(state?: DisciplineUnlockState, nowMs = Date.now()): DisciplineUnlockState {
  // Preserve any active wrong-answer penalty so cancelling and restarting cannot bypass penalty cooldown.
  const retryBlockedUntil =
    state?.retryBlockedUntil !== null &&
    state?.retryBlockedUntil !== undefined &&
    nowMs < state.retryBlockedUntil
      ? state.retryBlockedUntil
      : null;

  return {
    ...createLockedUnlockState(),
    retryBlockedUntil,
  };
}
