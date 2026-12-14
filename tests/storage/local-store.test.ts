import { describe, expect, it, vi } from 'vitest';
import {
  CACHE_STORAGE_KEY,
  LocalStore,
  METRICS_STORAGE_KEY,
  SETTINGS_STORAGE_KEY,
  UNLOCK_STATE_STORAGE_KEY,
  type StorageBackend,
} from '../../src/storage/local-store';

function createMemoryBackend(initial: Record<string, unknown> = {}) {
  const data: Record<string, unknown> = { ...initial };
  const setSpy = vi.fn(async (items: Record<string, unknown>) => {
    Object.assign(data, items);
  });
  const backend: StorageBackend = {
    async get(keys: string[]) {
      const out: Record<string, unknown> = {};
      for (const k of keys) {
        if (k in data) {
          out[k] = data[k];
        }
      }
      return out;
    },
    set: setSpy,
  };
  return { backend, setSpy };
}

describe('LocalStore', () => {
  it('persists and reloads settings, channel lists, and cached video classifications', async () => {
    const { backend } = createMemoryBackend();
    const store = new LocalStore(backend, { maxCacheEntries: 10, flushDelayMs: 0 });
    await store.load();

    await store.addAllowedChannels(['UCWv7vMbMWH4-V0ZXdmDpPBA']);
    await store.addBlockedChannels(['/@CanalBR']);
    await store.setCachedClassification(
      'd56mG7DezGs',
      {
        language: 'english',
        rawCode: 'en-US',
        source: 'audio_track_original',
        isReliableAudioSignal: true,
      },
      1000,
      'UCWv7vMbMWH4-V0ZXdmDpPBA',
    );

    const reloaded = new LocalStore(backend, { maxCacheEntries: 10, flushDelayMs: 0 });
    await reloaded.load();
    expect(reloaded.getSettings().allowedChannelIds).toEqual(['UCWv7vMbMWH4-V0ZXdmDpPBA']);
    expect(reloaded.getSettings().blockedChannelIds).toEqual(['@canalbr']);
    expect(reloaded.getCachedEntry('d56mG7DezGs')?.channelId).toBe('UCWv7vMbMWH4-V0ZXdmDpPBA');
    expect(reloaded.getCachedClassification('d56mG7DezGs')).toEqual({
      language: 'english',
      rawCode: 'en-US',
      source: 'audio_track_original',
      isReliableAudioSignal: true,
    });
  });

  it('coalesces rapid cache writes into a single storage flush and skips unchanged rewrites', async () => {
    const { backend, setSpy } = createMemoryBackend();
    const store = new LocalStore(backend, { maxCacheEntries: 10, flushDelayMs: 50 });
    await store.load();

    const sample = {
      language: 'english' as const,
      rawCode: 'en',
      source: 'caption_asr_single' as const,
      isReliableAudioSignal: true,
    };

    await store.setCachedClassification('aaaaaaaaaaa', sample, 100, 'UC1');
    await store.setCachedClassification('bbbbbbbbbbb', sample, 200, 'UC2');
    await store.setCachedClassification('ccccccccccc', sample, 300, 'UC3');

    // Immediately readable in memory before disk flush.
    expect(store.getCachedClassification('ccccccccccc')?.language).toBe('english');
    expect(setSpy).not.toHaveBeenCalled();

    await store.flush();
    expect(setSpy).toHaveBeenCalledTimes(1);

    // Writing the exact same classification again skips disk I/O.
    await store.setCachedClassification('aaaaaaaaaaa', sample, 400, 'UC1');
    await store.flush();
    expect(setSpy).toHaveBeenCalledTimes(1);
  });

  it('auto-blocks a channel after 2 distinct confirmed non-English videos unless allowlisted', async () => {
    const { backend } = createMemoryBackend();
    const store = new LocalStore(backend, { maxCacheEntries: 10, flushDelayMs: 0 });
    await store.load();

    expect(
      await store.recordConfirmedNonEnglishForChannels(
        ['/@CanalBR', 'UC0000000000000000000002'],
        'aaaaaaaaaaa',
      ),
    ).toBe(false);
    expect(
      await store.recordConfirmedNonEnglishForChannels(['/@CanalBR'], 'aaaaaaaaaaa'),
    ).toBe(false);
    expect(store.getSettings().blockedChannelIds).toEqual([]);

    expect(
      await store.recordConfirmedNonEnglishForChannels(
        ['/@CanalBR', 'UC0000000000000000000002'],
        'bbbbbbbbbbb',
      ),
    ).toBe(true);
    expect(store.getSettings().blockedChannelIds).toEqual(['@canalbr', 'UC0000000000000000000002']);

    await store.addAllowedChannels(['@canalbr']);
    expect(store.getSettings().allowedChannelIds).toEqual(['@canalbr']);
    expect(store.getSettings().blockedChannelIds).toEqual(['UC0000000000000000000002']);
  });

  it('tracks learned English channels after 2 confirmed videos and respects 12h topic cache TTL', async () => {
    const { backend } = createMemoryBackend();
    const store = new LocalStore(backend, { maxCacheEntries: 10, flushDelayMs: 0 });
    await store.load();

    expect(store.isLearnedEnglishChannel(['@fireship'])).toBe(false);
    expect(await store.recordConfirmedEnglishForChannels(['@fireship'], 'aaaaaaaaaaa')).toBe(false);
    expect(store.isLearnedEnglishChannel(['@fireship'])).toBe(false);
    expect(await store.recordConfirmedEnglishForChannels(['@fireship'], 'bbbbbbbbbbb')).toBe(true);
    expect(store.isLearnedEnglishChannel(['/@Fireship'])).toBe(true);

    // Blocking manually revokes learned English trust.
    await store.addBlockedChannels(['@fireship']);
    expect(store.isLearnedEnglishChannel(['@fireship'])).toBe(false);

    await store.setTopicCandidates(
      'football',
      [
        {
          videoId: 'd56mG7DezGs',
          title: 'Football Analysis',
          channelName: 'Tifo',
          channelUrl: '/@tifo',
          channelKeys: ['@tifo'],
          avatarUrl: null,
          durationText: '10:00',
          viewsText: '10K views',
          publishedText: '1 day ago',
        },
      ],
      1_000,
    );

    expect(store.getTopicCandidates('football', 1_000 + 60_000)).toHaveLength(1);
    expect(store.getTopicCandidates('football', 1_000 + 13 * 60 * 60 * 1000)).toBeNull();
  });

  it('evicts the least-recently-updated entries in O(1) Map order when exceeding capacity', async () => {
    const { backend } = createMemoryBackend();
    const store = new LocalStore(backend, { maxCacheEntries: 2, flushDelayMs: 0 });
    await store.load();

    const sample = {
      language: 'english' as const,
      rawCode: 'en',
      source: 'caption_asr_single' as const,
      isReliableAudioSignal: true,
    };

    await store.setCachedClassification('aaaaaaaaaaa', sample, 100);
    await store.setCachedClassification('bbbbbbbbbbb', sample, 200);
    // Refresh aaaaaaaaaaa so bbbbbbbbbbb becomes the oldest entry.
    await store.setCachedClassification('aaaaaaaaaaa', sample, 250);
    await store.setCachedClassification('ccccccccccc', sample, 300);

    expect(store.getCachedClassification('bbbbbbbbbbb')).toBeNull();
    expect(store.getCachedClassification('aaaaaaaaaaa')).not.toBeNull();
    expect(store.getCachedClassification('ccccccccccc')).not.toBeNull();
  });

  it('recovers cleanly from corrupt storage payloads', async () => {
    const { backend } = createMemoryBackend({
      [SETTINGS_STORAGE_KEY]: 'corrupt-string',
      [CACHE_STORAGE_KEY]: {
        badId: { language: 'english', rawCode: 'en', source: 'caption_asr_single', updatedAt: 1 },
        d56mG7DezGs: { language: 'invalid', rawCode: 123, source: 'none', updatedAt: 'nope' },
      },
    });
    const store = new LocalStore(backend, { maxCacheEntries: 10, flushDelayMs: 0 });
    await store.load();

    expect(store.getSettings()).toEqual({
      mode: 'strict',
      enabled: true,
      enableInlineReplacements: true,
      forceOriginalEnglishAudio: true,
      autoSkipNonEnglishShorts: false,
      allowedChannelIds: [],
      blockedChannelIds: [],
    });
    expect(store.getCachedClassification('d56mG7DezGs')).toBeNull();
  });

  it('supports removing channels, clearing caches, recording metrics, and syncing external changes', async () => {
    const { backend } = createMemoryBackend();
    const store = new LocalStore(backend, { maxCacheEntries: 10, flushDelayMs: 0 });
    await store.load();

    await store.addAllowedChannels(['@veritasium']);
    await store.recordConfirmedNonEnglishForChannels(['@canalbr'], 'aaaaaaaaaaa');
    await store.recordConfirmedNonEnglishForChannels(['@canalbr'], 'bbbbbbbbbbb');
    await store.recordConfirmedEnglishForChannels(['@fireship'], 'ccccccccccc');
    await store.recordConfirmedEnglishForChannels(['@fireship'], 'ddddddddddd');

    expect(store.getSettings().blockedChannelIds).toEqual(['@canalbr']);
    expect(store.getLearnedEnglishChannels()).toEqual(['@fireship']);

    // Removing a blocked channel also clears strikes so a single future video will not re-block it.
    await store.removeBlockedChannel('@canalbr');
    expect(store.getSettings().blockedChannelIds).toEqual([]);
    expect(await store.recordConfirmedNonEnglishForChannels(['@canalbr'], 'eeeeeeeeeee')).toBe(
      false,
    );

    await store.removeAllowedChannel('@veritasium');
    expect(store.getSettings().allowedChannelIds).toEqual([]);

    expect(await store.removeLearnedEnglishChannel('@fireship')).toBe(true);
    expect(store.getLearnedEnglishChannels()).toEqual([]);

    await store.setCachedClassification(
      'aaaaaaaaaaa',
      {
        language: 'english',
        rawCode: 'en',
        source: 'audio_track_original',
        isReliableAudioSignal: true,
      },
      1000,
    );
    await store.setTopicCandidates(
      'programming',
      [
        {
          videoId: 'd56mG7DezGs',
          title: 'TypeScript Tips',
          channelName: 'Fireship',
          channelUrl: '/@fireship',
          channelKeys: ['@fireship'],
          avatarUrl: null,
          durationText: '4:00',
          viewsText: '100K views',
          publishedText: '2 days ago',
        },
      ],
      1000,
    );
    expect(store.getCacheStats()).toEqual({ videoCount: 1, topicCount: 1 });

    await store.clearVideoCache();
    expect(store.getCacheStats()).toEqual({ videoCount: 0, topicCount: 1 });
    await store.clearTopicCache();
    expect(store.getCacheStats()).toEqual({ videoCount: 0, topicCount: 0 });

    const ts = new Date(2026, 6, 15, 12, 0, 0).getTime();
    expect(await store.recordHomeVideoMetric('aaaaaaaaaaa', 'english', ts)).toBe(true);
    expect(await store.recordHomeVideoMetric('aaaaaaaaaaa', 'english', ts)).toBe(false);
    expect(store.getMetricsState().days).toHaveLength(1);

    const diff = store.applyExternalChanges({
      [SETTINGS_STORAGE_KEY]: {
        newValue: {
          mode: 'strict',
          enabled: false,
          enableInlineReplacements: false,
          forceOriginalEnglishAudio: false,
          allowedChannelIds: ['@3blue1brown'],
          blockedChannelIds: [],
        },
      },
      [METRICS_STORAGE_KEY]: {
        newValue: { days: [], seenTodayDate: null, seenTodayVideoIds: [] },
      },
    });
    expect(diff.settingsChanged).toBe(true);
    expect(diff.metricsChanged).toBe(true);
    expect(store.getSettings().enabled).toBe(false);
    expect(store.getSettings().enableInlineReplacements).toBe(false);
    expect(store.getSettings().forceOriginalEnglishAudio).toBe(false);
    expect(store.getSettings().allowedChannelIds).toEqual(['@3blue1brown']);
    expect(store.getMetricsState().days).toEqual([]);
  });

  it('tracks recent replacements with 48h TTL, recent topic keys, and exports/imports backups', async () => {
    const { backend } = createMemoryBackend();
    const store = new LocalStore(backend, { maxCacheEntries: 10, flushDelayMs: 0 });
    await store.load();

    const t0 = 1_000_000;
    await store.markReplacementsShown(['aaaaaaaaaaa'], t0);

    expect(store.getRecentReplacementEntry('aaaaaaaaaaa', t0 + 1000)?.shownAt).toBe(t0);
    expect(store.getRecentReplacementEntry('aaaaaaaaaaa', t0 + 49 * 60 * 60 * 1000)).toBeNull();

    await store.setTopicCandidates(
      'programming',
      [
        {
          videoId: 'd56mG7DezGs',
          title: 'TypeScript',
          channelName: 'Mosh',
          channelUrl: '/@mosh',
          channelKeys: ['@mosh'],
          avatarUrl: null,
          durationText: '5:00',
          viewsText: null,
          publishedText: null,
        },
      ],
      t0,
    );
    expect(store.getRecentTopicKeys(2, t0 + 1000)).toEqual(['programming']);

    await store.saveSettings({
      ...store.getSettings(),
      autoSkipNonEnglishShorts: true,
      allowedChannelIds: ['@veritasium'],
      blockedChannelIds: ['@canalbr'],
    });
    await store.recordConfirmedEnglishForChannels(['@fireship'], 'ccccccccccc');
    await store.recordConfirmedEnglishForChannels(['@fireship'], 'ddddddddddd');
    await store.recordHomeVideoMetric('aaaaaaaaaaa', 'english', new Date(2026, 6, 15, 12).getTime());

    const backup = store.exportBackup(t0);
    const { backend: freshBackend } = createMemoryBackend();
    const restored = new LocalStore(freshBackend, { maxCacheEntries: 10, flushDelayMs: 0 });
    await restored.load();
    await restored.importBackup({
      settings: backup.settings,
      englishChannelHits: backup.englishChannelHits,
      metrics: backup.metrics,
    });

    expect(restored.getSettings().autoSkipNonEnglishShorts).toBe(true);
    expect(restored.getSettings().allowedChannelIds).toEqual(['@veritasium']);
    expect(restored.getSettings().blockedChannelIds).toEqual(['@canalbr']);
    expect(restored.getLearnedEnglishChannels()).toEqual(['@fireship']);
    expect(restored.getMetricsState().days).toHaveLength(1);
  });

  it('persists discipline unlock state and prevents backup import from disabling the filter', async () => {
    const { backend } = createMemoryBackend();
    const store = new LocalStore(backend, { maxCacheEntries: 10, flushDelayMs: 0 });
    await store.load();

    const unlockUntil = 1_800_000_000_000;
    await store.saveUnlockState({
      ...store.getUnlockState(),
      pausedUntil: unlockUntil,
    });

    const reloaded = new LocalStore(backend, { maxCacheEntries: 10, flushDelayMs: 0 });
    await reloaded.load();
    expect(reloaded.getUnlockState().pausedUntil).toBe(unlockUntil);

    await reloaded.importBackup({
      settings: {
        ...reloaded.getSettings(),
        enabled: false,
      },
      englishChannelHits: {},
      metrics: { days: [], seenTodayDate: null, seenTodayVideoIds: [] },
    });
    expect(reloaded.getSettings().enabled).toBe(true);

    const diff = reloaded.applyExternalChanges({
      [UNLOCK_STATE_STORAGE_KEY]: {
        newValue: {
          stepIndex: 0,
          totalSteps: 2,
          activeChallenge: null,
          lastCategory: null,
          failedAttempts: 0,
          retryBlockedUntil: null,
          unlockReadyAt: null,
          unlockConfirmExpiresAt: null,
          pausedUntil: null,
        },
      },
    });
    expect(diff.unlockStateChanged).toBe(true);
    expect(reloaded.getUnlockState().pausedUntil).toBeNull();
  });
});
