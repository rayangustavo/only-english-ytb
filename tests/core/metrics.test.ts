import { describe, expect, it } from 'vitest';
import {
  MAX_METRIC_DAYS,
  computeImmersionSummary,
  createEmptyMetricsState,
  recordHomeVideoMetric,
  sanitizeMetricsState,
  shiftLocalDateKey,
  toLocalDateKey,
} from '../../src/core/metrics';

function localNoon(year: number, month: number, day: number): number {
  return new Date(year, month - 1, day, 12, 0, 0).getTime();
}

describe('metrics', () => {
  it('deduplicates repeated videoIds on the same day and resets seen list on date rollover', () => {
    const day1 = localNoon(2026, 6, 10);
    const day2 = localNoon(2026, 6, 11);

    let state = createEmptyMetricsState();
    const r1 = recordHomeVideoMetric(state, 'aaaaaaaaaaa', 'english', day1);
    expect(r1.recorded).toBe(true);
    state = r1.nextState;

    const dup = recordHomeVideoMetric(state, 'aaaaaaaaaaa', 'english', day1);
    expect(dup.recorded).toBe(false);

    const r2 = recordHomeVideoMetric(state, 'bbbbbbbbbbb', 'non_english', day1);
    expect(r2.recorded).toBe(true);
    state = r2.nextState;

    const r3 = recordHomeVideoMetric(state, 'aaaaaaaaaaa', 'english', day2);
    expect(r3.recorded).toBe(true);
    state = r3.nextState;

    expect(state.days).toEqual([
      { date: '2026-06-10', englishCount: 1, nonEnglishCount: 1 },
      { date: '2026-06-11', englishCount: 1, nonEnglishCount: 0 },
    ]);
  });

  it('prunes buckets older than 30 days', () => {
    const today = localNoon(2026, 6, 30);
    const todayKey = toLocalDateKey(today);
    const oldDate = shiftLocalDateKey(todayKey, -MAX_METRIC_DAYS);
    const keptDate = shiftLocalDateKey(todayKey, -(MAX_METRIC_DAYS - 1));

    const initial = sanitizeMetricsState({
      days: [
        { date: oldDate, englishCount: 5, nonEnglishCount: 5 },
        { date: keptDate, englishCount: 3, nonEnglishCount: 1 },
      ],
      seenTodayDate: null,
      seenTodayVideoIds: [],
    });

    const { nextState } = recordHomeVideoMetric(initial, 'aaaaaaaaaaa', 'english', today);
    expect(nextState.days.map((d) => d.date)).toEqual([keptDate, todayKey]);
  });

  it('computes today percentage, 7-day averages, positive trend delta, and 14-day series', () => {
    const today = localNoon(2026, 6, 20);
    const state = sanitizeMetricsState({
      days: [
        { date: '2026-06-10', englishCount: 2, nonEnglishCount: 8 }, // 20% (previous 7d)
        { date: '2026-06-15', englishCount: 6, nonEnglishCount: 4 }, // last 7d
        { date: '2026-06-20', englishCount: 8, nonEnglishCount: 2 }, // today: 80%
      ],
      seenTodayDate: '2026-06-20',
      seenTodayVideoIds: ['aaaaaaaaaaa'],
    });

    const summary = computeImmersionSummary(state, today);
    expect(summary.todayDate).toBe('2026-06-20');
    expect(summary.today).toEqual({
      englishCount: 8,
      nonEnglishCount: 2,
      total: 10,
      englishPercent: 80,
    });
    expect(summary.last7Days).toEqual({
      englishCount: 14,
      nonEnglishCount: 6,
      total: 20,
      englishPercent: 70,
    });
    expect(summary.previous7Days).toEqual({
      englishCount: 2,
      nonEnglishCount: 8,
      total: 10,
      englishPercent: 20,
    });
    expect(summary.trendDeltaPercent).toBe(50);
    expect(summary.dailySeries).toHaveLength(14);
    expect(summary.dailySeries[13]?.date).toBe('2026-06-20');
  });

  it('recovers cleanly from corrupt storage payloads', () => {
    const sanitized = sanitizeMetricsState({
      days: [
        { date: 'invalid', englishCount: 1, nonEnglishCount: 1 },
        { date: '2026-06-20', englishCount: -5, nonEnglishCount: 2 },
      ],
      seenTodayDate: '2026-06-20',
      seenTodayVideoIds: ['bad', 'aaaaaaaaaaa', 'aaaaaaaaaaa'],
    });
    expect(sanitized).toEqual({
      days: [{ date: '2026-06-20', englishCount: 0, nonEnglishCount: 2 }],
      seenTodayDate: '2026-06-20',
      seenTodayVideoIds: ['aaaaaaaaaaa'],
    });
  });
});
