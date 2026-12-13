import type {
  DailyImmersionBucket,
  DailyImmersionPoint,
  HomeMetricOutcome,
  ImmersionMetricsState,
  ImmersionPeriodStats,
  ImmersionSummary,
} from './types';

export const MAX_METRIC_DAYS = 30;
export const MAX_SEEN_TODAY_IDS = 500;
export const IMMERSION_SERIES_DAYS = 14;

const DATE_KEY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const VIDEO_ID_PATTERN = /^[A-Za-z0-9_-]{11}$/;

function pad2(n: number): string {
  return n < 10 ? `0${n}` : String(n);
}

export function toLocalDateKey(nowMs = Date.now()): string {
  const date = new Date(nowMs);
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

export function shiftLocalDateKey(dateKey: string, deltaDays: number): string {
  const [yStr, mStr, dStr] = dateKey.split('-');
  const year = Number(yStr);
  const month = Number(mStr);
  const day = Number(dStr);
  const date = new Date(year, month - 1, day + deltaDays);
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

export function createEmptyMetricsState(): ImmersionMetricsState {
  return {
    days: [],
    seenTodayDate: null,
    seenTodayVideoIds: [],
  };
}

export function sanitizeMetricsState(raw: unknown): ImmersionMetricsState {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return createEmptyMetricsState();
  }
  const obj = raw as Record<string, unknown>;

  const bucketMap = new Map<string, DailyImmersionBucket>();
  if (Array.isArray(obj.days)) {
    for (const item of obj.days) {
      if (!item || typeof item !== 'object' || Array.isArray(item)) {
        continue;
      }
      const rec = item as Record<string, unknown>;
      if (typeof rec.date !== 'string' || !DATE_KEY_PATTERN.test(rec.date)) {
        continue;
      }
      const englishCount =
        typeof rec.englishCount === 'number' && Number.isInteger(rec.englishCount) && rec.englishCount >= 0
          ? rec.englishCount
          : 0;
      const nonEnglishCount =
        typeof rec.nonEnglishCount === 'number' &&
        Number.isInteger(rec.nonEnglishCount) &&
        rec.nonEnglishCount >= 0
          ? rec.nonEnglishCount
          : 0;
      if (englishCount === 0 && nonEnglishCount === 0) {
        continue;
      }
      const existing = bucketMap.get(rec.date);
      if (existing) {
        existing.englishCount += englishCount;
        existing.nonEnglishCount += nonEnglishCount;
      } else {
        bucketMap.set(rec.date, {
          date: rec.date,
          englishCount,
          nonEnglishCount,
        });
      }
    }
  }

  const days = Array.from(bucketMap.values())
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(-MAX_METRIC_DAYS);

  const seenTodayDate =
    typeof obj.seenTodayDate === 'string' && DATE_KEY_PATTERN.test(obj.seenTodayDate)
      ? obj.seenTodayDate
      : null;

  const seenSet = new Set<string>();
  const seenTodayVideoIds: string[] = [];
  if (seenTodayDate !== null && Array.isArray(obj.seenTodayVideoIds)) {
    for (const item of obj.seenTodayVideoIds) {
      if (typeof item === 'string' && VIDEO_ID_PATTERN.test(item) && !seenSet.has(item)) {
        seenSet.add(item);
        seenTodayVideoIds.push(item);
        if (seenTodayVideoIds.length >= MAX_SEEN_TODAY_IDS) {
          break;
        }
      }
    }
  }

  return {
    days,
    seenTodayDate: seenTodayVideoIds.length > 0 ? seenTodayDate : null,
    seenTodayVideoIds,
  };
}

export function recordHomeVideoMetric(
  state: ImmersionMetricsState,
  videoId: string,
  outcome: HomeMetricOutcome,
  nowMs = Date.now(),
): { nextState: ImmersionMetricsState; recorded: boolean } {
  if (!VIDEO_ID_PATTERN.test(videoId)) {
    return { nextState: state, recorded: false };
  }

  const todayKey = toLocalDateKey(nowMs);
  const seenToday =
    state.seenTodayDate === todayKey ? [...state.seenTodayVideoIds] : [];

  if (seenToday.includes(videoId)) {
    return { nextState: state, recorded: false };
  }

  seenToday.push(videoId);
  if (seenToday.length > MAX_SEEN_TODAY_IDS) {
    seenToday.splice(0, seenToday.length - MAX_SEEN_TODAY_IDS);
  }

  const cutoffKey = shiftLocalDateKey(todayKey, -(MAX_METRIC_DAYS - 1));
  const nextDays: DailyImmersionBucket[] = [];
  let updatedToday = false;

  for (const bucket of state.days) {
    if (bucket.date < cutoffKey) {
      continue;
    }
    if (bucket.date === todayKey) {
      nextDays.push({
        date: bucket.date,
        englishCount: bucket.englishCount + (outcome === 'english' ? 1 : 0),
        nonEnglishCount: bucket.nonEnglishCount + (outcome === 'non_english' ? 1 : 0),
      });
      updatedToday = true;
    } else {
      nextDays.push({ ...bucket });
    }
  }

  if (!updatedToday) {
    nextDays.push({
      date: todayKey,
      englishCount: outcome === 'english' ? 1 : 0,
      nonEnglishCount: outcome === 'non_english' ? 1 : 0,
    });
  }

  nextDays.sort((a, b) => a.date.localeCompare(b.date));
  if (nextDays.length > MAX_METRIC_DAYS) {
    nextDays.splice(0, nextDays.length - MAX_METRIC_DAYS);
  }

  return {
    nextState: {
      days: nextDays,
      seenTodayDate: todayKey,
      seenTodayVideoIds: seenToday,
    },
    recorded: true,
  };
}

function buildPeriodStats(englishCount: number, nonEnglishCount: number): ImmersionPeriodStats {
  const total = englishCount + nonEnglishCount;
  const englishPercent = total > 0 ? Math.round((englishCount / total) * 100) : null;
  return {
    englishCount,
    nonEnglishCount,
    total,
    englishPercent,
  };
}

export function computeImmersionSummary(
  state: ImmersionMetricsState,
  nowMs = Date.now(),
): ImmersionSummary {
  const todayDate = toLocalDateKey(nowMs);
  const byDate = new Map<string, DailyImmersionBucket>();
  for (const bucket of state.days) {
    byDate.set(bucket.date, bucket);
  }

  const todayBucket = byDate.get(todayDate);
  const today = buildPeriodStats(
    todayBucket?.englishCount ?? 0,
    todayBucket?.nonEnglishCount ?? 0,
  );

  let last7En = 0;
  let last7NonEn = 0;
  let prev7En = 0;
  let prev7NonEn = 0;
  const dailySeries: DailyImmersionPoint[] = [];

  for (let offset = IMMERSION_SERIES_DAYS - 1; offset >= 0; offset--) {
    const date = shiftLocalDateKey(todayDate, -offset);
    const bucket = byDate.get(date);
    const en = bucket?.englishCount ?? 0;
    const nonEn = bucket?.nonEnglishCount ?? 0;
    const total = en + nonEn;
    dailySeries.push({
      date,
      englishCount: en,
      nonEnglishCount: nonEn,
      total,
      englishPercent: total > 0 ? Math.round((en / total) * 100) : null,
    });

    if (offset < 7) {
      last7En += en;
      last7NonEn += nonEn;
    } else {
      prev7En += en;
      prev7NonEn += nonEn;
    }
  }

  const last7Days = buildPeriodStats(last7En, last7NonEn);
  const previous7Days = buildPeriodStats(prev7En, prev7NonEn);
  const trendDeltaPercent =
    last7Days.englishPercent !== null && previous7Days.englishPercent !== null
      ? last7Days.englishPercent - previous7Days.englishPercent
      : null;

  return {
    todayDate,
    today,
    last7Days,
    previous7Days,
    trendDeltaPercent,
    dailySeries,
  };
}
