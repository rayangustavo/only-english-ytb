import { describe, expect, it } from 'vitest';
import {
  CATEGORY_LABELS,
  CONCEPTUAL_QUESTIONS,
  generateConceptualChallenge,
  generateStepChallenge,
  verifyChallengeAnswer,
} from '../../src/core/challenges';

function seededRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (1664525 * state + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

describe('challenges', () => {
  it('contains 60 well-formed English conceptual questions across formal verification, blockchain, and cryptography', () => {
    expect(CONCEPTUAL_QUESTIONS).toHaveLength(60);
    const ptAccents = /[áàâãéêíóôõúçÁÀÂÃÉÊÍÓÔÕÚÇ]/;
    for (const label of Object.values(CATEGORY_LABELS)) {
      expect(ptAccents.test(label)).toBe(false);
    }

    const ids = new Set<string>();
    const counts = { formal_verification: 0, blockchain: 0, cryptography: 0 };

    for (const q of CONCEPTUAL_QUESTIONS) {
      expect(ids.has(q.id)).toBe(false);
      ids.add(q.id);
      counts[q.category] += 1;
      expect(q.prompt.length).toBeGreaterThan(30);
      expect(q.correctOption.length).toBeGreaterThan(15);
      expect(q.distractors).toHaveLength(4);
      expect(ptAccents.test(q.prompt)).toBe(false);
      expect(ptAccents.test(q.correctOption)).toBe(false);
      for (const d of q.distractors) {
        expect(ptAccents.test(d)).toBe(false);
      }
      const allOptions = new Set([q.correctOption, ...q.distractors]);
      expect(allOptions.size).toBe(5);
    }

    expect(counts.formal_verification).toBe(20);
    expect(counts.blockchain).toBe(20);
    expect(counts.cryptography).toBe(20);
  });

  it('generates shuffled conceptual challenges and verifies answers strictly', () => {
    const rng = seededRng(42);
    const ch = generateConceptualChallenge(rng);
    expect(ch.options).toHaveLength(5);
    expect(verifyChallengeAnswer(ch, ch.expectedAnswer)).toBe(true);
    const wrongIdx = String((Number(ch.expectedAnswer) + 1) % 5);
    expect(verifyChallengeAnswer(ch, wrongIdx)).toBe(false);
    expect(verifyChallengeAnswer(ch, '')).toBe(false);
  });

  it('generates conceptual challenges on both unlock steps and avoids repeating step 0 category', () => {
    const rng = seededRng(12345);
    for (let i = 0; i < 40; i++) {
      const step0 = generateStepChallenge(0, rng);
      expect(step0.options).toHaveLength(5);

      const step1 = generateStepChallenge(1, rng, [step0.id], step0.category);
      expect(step1.options).toHaveLength(5);
      expect(step1.id).not.toBe(step0.id);
      expect(step1.category).not.toBe(step0.category);
    }
  });
});
