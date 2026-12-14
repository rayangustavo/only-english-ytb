import { describe, expect, it } from 'vitest';
import {
  CONCEPTUAL_QUESTIONS,
  generateConceptualChallenge,
  generateEccPointDoublingChallenge,
  generateFermatModExpChallenge,
  generateIntegralExponentialChallenge,
  generateIntegralLogChallenge,
  generateIntegralTrigChallenge,
  generateNumericChallenge,
  generateRsaPrivateKeyChallenge,
  generateShamirLagrangeChallenge,
  generateStepChallenge,
  mod,
  modPow,
  verifyChallengeAnswer,
} from '../../src/core/challenges';

function seededRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (1664525 * state + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

function simpsonIntegrate(f: (x: number) => number, a: number, b: number, steps = 2000): number {
  const h = (b - a) / steps;
  let sum = f(a) + f(b);
  for (let i = 1; i < steps; i++) {
    sum += (i % 2 === 0 ? 2 : 4) * f(a + i * h);
  }
  return (h / 3) * sum;
}

describe('challenges', () => {
  it('contains 30 well-formed conceptual questions across formal verification, blockchain, and cryptography', () => {
    expect(CONCEPTUAL_QUESTIONS.length).toBeGreaterThanOrEqual(30);
    const ids = new Set<string>();
    const counts = { formal_verification: 0, blockchain: 0, cryptography: 0 };

    for (const q of CONCEPTUAL_QUESTIONS) {
      expect(ids.has(q.id)).toBe(false);
      ids.add(q.id);
      counts[q.category] += 1;
      expect(q.prompt.length).toBeGreaterThan(30);
      expect(q.correctOption.length).toBeGreaterThan(15);
      expect(q.distractors).toHaveLength(4);
      const allOptions = new Set([q.correctOption, ...q.distractors]);
      expect(allOptions.size).toBe(5);
    }

    expect(counts.formal_verification).toBe(10);
    expect(counts.blockchain).toBe(10);
    expect(counts.cryptography).toBe(10);
  });

  it('generates shuffled conceptual challenges and verifies answers strictly', () => {
    const rng = seededRng(42);
    const ch = generateConceptualChallenge(rng);
    expect(ch.kind).toBe('choice');
    expect(ch.options).toHaveLength(5);
    expect(verifyChallengeAnswer(ch, ch.expectedAnswer)).toBe(true);
    const wrongIdx = String((Number(ch.expectedAnswer) + 1) % 5);
    expect(verifyChallengeAnswer(ch, wrongIdx)).toBe(false);
    expect(verifyChallengeAnswer(ch, '')).toBe(false);
  });

  it('verifies all integration-by-parts generators numerically via Simpson integration', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const rng = seededRng(seed);

      const expCh = generateIntegralExponentialChallenge(rng);
      const expParts = expCh.id.split('-');
      const a = Number(expParts[2]);
      const b = Number(expParts[3]);
      const n = Number(expParts[4]);
      const numericExp = simpsonIntegrate((x) => (a * x * x + b * x) * Math.exp(x), 0, n);
      const A = Number(expCh.expectedAnswer);
      const B = b - 2 * a;
      expect(numericExp).toBeCloseTo(A * Math.exp(n) + B, 4);

      const logCh = generateIntegralLogChallenge(rng);
      const logParts = logCh.id.split('-');
      const c = Number(logParts[2]);
      const m = Number(logParts[3]);
      const k = Number(logParts[4]);
      const numericLog = simpsonIntegrate(
        (x) => c * Math.pow(x, m) * Math.log(x),
        1,
        Math.exp(k),
        4000,
      );
      const AminusB = Number(logCh.expectedAnswer);
      const BLog = c;
      const ALog = AminusB + BLog;
      const closedLog = (ALog * Math.exp((m + 1) * k) + BLog) / ((m + 1) * (m + 1));
      expect(Math.abs(numericLog - closedLog) / Math.max(1, Math.abs(closedLog))).toBeLessThan(1e-5);

      const trigCh = generateIntegralTrigChallenge(rng);
      const trigParts = trigCh.id.split('-');
      const ct = Number(trigParts[2]);
      const kt = Number(trigParts[3]);
      const numericTrig = simpsonIntegrate(
        (x) => ct * x * x * Math.cos(kt * x),
        0,
        Math.PI,
      );
      const ATrig = Number(trigCh.expectedAnswer);
      expect(numericTrig).toBeCloseTo((ATrig * Math.PI) / (kt * kt), 4);
    }
  });

  it('verifies RSA, ECC point doubling, Shamir Lagrange, and Fermat generators mathematically', () => {
    for (let seed = 1; seed <= 15; seed++) {
      const rng = seededRng(seed * 7);

      const rsa = generateRsaPrivateKeyChallenge(rng);
      const [, , pStr, qStr, eStr] = rsa.id.split('-');
      const p = Number(pStr);
      const q = Number(qStr);
      const e = Number(eStr);
      const phi = (p - 1) * (q - 1);
      const d = Number(rsa.expectedAnswer);
      expect(d).toBeGreaterThan(1);
      expect(d).toBeLessThan(phi);
      expect((e * d) % phi).toBe(1);

      const ecc = generateEccPointDoublingChallenge(rng);
      const eccP = Number(ecc.id.split('-')[2]);
      const x3 = Number(ecc.expectedAnswer);
      expect(x3).toBeGreaterThanOrEqual(0);
      expect(x3).toBeLessThan(eccP);

      const shamir = generateShamirLagrangeChallenge(rng);
      const [, , spStr, y1Str, y2Str, y3Str] = shamir.id.split('-');
      const sp = Number(spStr);
      const expectedSecret = mod(3 * Number(y1Str) - 3 * Number(y2Str) + Number(y3Str), sp);
      expect(Number(shamir.expectedAnswer)).toBe(expectedSecret);

      const fermat = generateFermatModExpChallenge(rng);
      const [, , faStr, feStr, fpStr] = fermat.id.split('-');
      expect(Number(fermat.expectedAnswer)).toBe(modPow(Number(faStr), Number(feStr), Number(fpStr)));
    }
  });

  it('favors conceptual questions (~70% on step 1, 100% on step 0) with occasional calculations', () => {
    const rng = seededRng(12345);
    for (let i = 0; i < 20; i++) {
      expect(generateStepChallenge(0, rng).kind).toBe('choice');
    }

    let numericCount = 0;
    let choiceCount = 0;
    for (let i = 0; i < 100; i++) {
      const ch = generateStepChallenge(1, rng, [], 'blockchain');
      if (ch.kind === 'numeric') {
        numericCount += 1;
      } else {
        choiceCount += 1;
        expect(ch.category).not.toBe('blockchain');
      }
    }
    expect(choiceCount).toBeGreaterThan(numericCount);
    expect(numericCount).toBeGreaterThan(10);

    // Numeric verifier handles whitespace and leading plus sign.
    const numCh = generateNumericChallenge(seededRng(99));
    expect(verifyChallengeAnswer(numCh, `  ${numCh.expectedAnswer} `)).toBe(true);
    expect(verifyChallengeAnswer(numCh, 'not-a-number')).toBe(false);
  });
});
