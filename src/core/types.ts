export type LanguageClass = 'english' | 'portuguese' | 'other' | 'unknown';

export type SignalSource =
  | 'audio_track_original'
  | 'audio_track_default_index'
  | 'caption_asr_single'
  | 'none';

export interface PlayerAudioTrackInput {
  id: string;
  audioIsDefault?: boolean;
  isAutoDubbed?: boolean;
}

export interface CaptionAudioTrackInput {
  audioTrackId?: string;
}

export interface CaptionTrackInput {
  languageCode?: string;
  kind?: string;
  vssId?: string;
}

export interface PlayerMetadataDTO {
  videoId: string;
  channelId: string | null;
  defaultAudioTrackIndex: number | null;
  captionAudioTracks: readonly CaptionAudioTrackInput[];
  streamingAudioTracks: readonly PlayerAudioTrackInput[];
  captionTracks: readonly CaptionTrackInput[];
  title?: string | null;
  category?: string | null;
  keywords?: readonly string[];
}

export interface TopicBucket {
  key: string;
  query: string;
}

export interface ReplacementVideoCandidate {
  videoId: string;
  title: string;
  channelName: string;
  channelUrl: string | null;
  channelKeys: readonly string[];
  avatarUrl: string | null;
  durationText: string | null;
  viewsText: string | null;
  publishedText: string | null;
}

export interface AudioLanguageSignal {
  rawCode: string | null;
  source: SignalSource;
}

export interface ClassificationResult {
  language: LanguageClass;
  rawCode: string | null;
  source: SignalSource;
  isReliableAudioSignal: boolean;
}

export interface FilterPolicy {
  mode: 'strict';
  enabled: boolean;
  enableInlineReplacements: boolean;
  forceOriginalEnglishAudio: boolean;
  autoSkipNonEnglishShorts: boolean;
  allowedChannelIds: readonly string[];
  blockedChannelIds: readonly string[];
}

export interface RecentReplacementEntry {
  shownAt: number;
}

export interface LocalBackupPayloadV1 {
  format: 'only-english-ytb-backup';
  version: 1;
  exportedAt: string;
  settings: FilterPolicy;
  englishChannelHits: Record<string, string[]>;
  metrics: ImmersionMetricsState;
}

export interface ValidatedBackupData {
  settings: FilterPolicy;
  englishChannelHits: Record<string, string[]>;
  metrics: ImmersionMetricsState;
}

export type ChallengeCategory =
  | 'formal_verification'
  | 'blockchain'
  | 'cryptography'
  | 'calculus';

export type ChallengeKind = 'choice' | 'numeric';

export interface ActiveChallenge {
  id: string;
  kind: ChallengeKind;
  category: ChallengeCategory;
  prompt: string;
  hint?: string;
  options?: string[];
  expectedAnswer: string;
}

export type DisciplinePhase =
  | 'locked'
  | 'challenging'
  | 'cooling_off'
  | 'ready_to_confirm'
  | 'temp_paused';

export interface DisciplineUnlockState {
  stepIndex: number;
  totalSteps: number;
  activeChallenge: ActiveChallenge | null;
  lastCategory: ChallengeCategory | null;
  failedAttempts: number;
  retryBlockedUntil: number | null;
  unlockReadyAt: number | null;
  unlockConfirmExpiresAt: number | null;
  pausedUntil: number | null;
}

export type HomeMetricOutcome = 'english' | 'non_english';

export interface DailyImmersionBucket {
  date: string;
  englishCount: number;
  nonEnglishCount: number;
}

export interface ImmersionMetricsState {
  days: DailyImmersionBucket[];
  seenTodayDate: string | null;
  seenTodayVideoIds: string[];
}

export interface ImmersionPeriodStats {
  englishCount: number;
  nonEnglishCount: number;
  total: number;
  englishPercent: number | null;
}

export interface DailyImmersionPoint {
  date: string;
  englishCount: number;
  nonEnglishCount: number;
  total: number;
  englishPercent: number | null;
}

export interface ImmersionSummary {
  todayDate: string;
  today: ImmersionPeriodStats;
  last7Days: ImmersionPeriodStats;
  previous7Days: ImmersionPeriodStats;
  trendDeltaPercent: number | null;
  dailySeries: DailyImmersionPoint[];
}

export type FilterDecisionReason =
  | 'allowed_english'
  | 'allowed_channel'
  | 'blocked_channel'
  | 'filter_disabled'
  | 'hidden_language';

export interface FilterDecision {
  action: 'show' | 'hide';
  reason: FilterDecisionReason;
  language: LanguageClass;
}
