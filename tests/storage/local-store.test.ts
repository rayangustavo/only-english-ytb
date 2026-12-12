import { describe, expect, it } from 'vitest';
import {
  CACHE_STORAGE_KEY,
  LocalStore,
  SETTINGS_STORAGE_KEY,
  type StorageBackend,
} from '../../src/storage/local-store';

function createMemoryBackend(initial: Record<string, unknown> = {}): StorageBackend {
  const data: Record<string, unknown> = { ...initial };
  return {
    async get(keys: string[]) {
      const out: Record<string, unknown> = {};
      for (const k of keys) {
        if (k in data) {
          out[k] = data[k];
        }
      }
      return out;
    },
    async set(items: Record<string, unknown>) {
      Object.assign(data, items);
    },
  };
}

describe('LocalStore', () => {
  it('persists and reloads settings, channel lists, and cached video classifications', async () => {
    const backend = createMemoryBackend();
    const store = new LocalStore(backend, 10);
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

    const reloaded = new LocalStore(backend, 10);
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

  it('auto-blocks a channel after 2 distinct confirmed non-English videos unless allowlisted', async () => {
    const backend = createMemoryBackend();
    const store = new LocalStore(backend, 10);
    await store.load();

    expect(
      await store.recordConfirmedNonEnglishForChannels(['/@CanalBR', 'UC0000000000000000000002'], 'aaaaaaaaaaa'),
    ).toBe(false);
    // Duplicate videoId does not trigger a second strike.
    expect(
      await store.recordConfirmedNonEnglishForChannels(['/@CanalBR'], 'aaaaaaaaaaa'),
    ).toBe(false);
    expect(store.getSettings().blockedChannelIds).toEqual([]);

    expect(
      await store.recordConfirmedNonEnglishForChannels(['/@CanalBR', 'UC0000000000000000000002'], 'bbbbbbbbbbb'),
    ).toBe(true);
    expect(store.getSettings().blockedChannelIds).toEqual(['@canalbr', 'UC0000000000000000000002']);

    // Allowing the channel later removes it from blockedChannelIds.
    await store.addAllowedChannels(['@canalbr']);
    expect(store.getSettings().allowedChannelIds).toEqual(['@canalbr']);
    expect(store.getSettings().blockedChannelIds).toEqual(['UC0000000000000000000002']);
  });

  it('evicts the oldest entries when exceeding max cache capacity', async () => {
    const backend = createMemoryBackend();
    const store = new LocalStore(backend, 2);
    await store.load();

    const sample = {
      language: 'english' as const,
      rawCode: 'en',
      source: 'caption_asr_single' as const,
      isReliableAudioSignal: true,
    };

    await store.setCachedClassification('aaaaaaaaaaa', sample, 100);
    await store.setCachedClassification('bbbbbbbbbbb', sample, 200);
    await store.setCachedClassification('ccccccccccc', sample, 300);

    expect(store.getCachedClassification('aaaaaaaaaaa')).toBeNull();
    expect(store.getCachedClassification('bbbbbbbbbbb')).not.toBeNull();
    expect(store.getCachedClassification('ccccccccccc')).not.toBeNull();
  });

  it('recovers cleanly from corrupt storage payloads', async () => {
    const backend = createMemoryBackend({
      [SETTINGS_STORAGE_KEY]: 'corrupt-string',
      [CACHE_STORAGE_KEY]: {
        badId: { language: 'english', rawCode: 'en', source: 'caption_asr_single', updatedAt: 1 },
        d56mG7DezGs: { language: 'invalid', rawCode: 123, source: 'none', updatedAt: 'nope' },
      },
    });
    const store = new LocalStore(backend, 10);
    await store.load();

    expect(store.getSettings()).toEqual({
      mode: 'strict',
      enabled: true,
      allowedChannelIds: [],
      blockedChannelIds: [],
    });
    expect(store.getCachedClassification('d56mG7DezGs')).toBeNull();
  });
});
