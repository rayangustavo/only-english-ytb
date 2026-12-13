import { describe, expect, it, vi } from 'vitest';
import { compileFilterPolicy, DEFAULT_FILTER_POLICY } from '../../src/core/filter';
import { ReplacementEngine } from '../../src/content/replacement-engine';
import { WatchMetadataFetcher, type WatchFetchImpl } from '../../src/content/watch-metadata-fetcher';
import { LocalStore, type StorageBackend } from '../../src/storage/local-store';

function createMemoryBackend(): StorageBackend {
  const data: Record<string, unknown> = {};
  return {
    async get(keys: string[]) {
      const out: Record<string, unknown> = {};
      for (const k of keys) {
        if (k in data) out[k] = data[k];
      }
      return out;
    },
    async set(items: Record<string, unknown>) {
      Object.assign(data, items);
    },
  };
}

function makeSearchHtml(entries: Array<{ id: string; title: string; channel: string; handle: string }>): string {
  const initialData = {
    contents: entries.map((e) => ({
      videoRenderer: {
        videoId: e.id,
        title: { runs: [{ text: e.title }] },
        lengthText: { simpleText: '10:00' },
        shortViewCountText: { simpleText: '50K views' },
        publishedTimeText: { simpleText: '3 days ago' },
        ownerText: {
          runs: [
            {
              text: e.channel,
              navigationEndpoint: {
                browseEndpoint: { canonicalBaseUrl: e.handle },
              },
            },
          ],
        },
      },
    })),
  };
  return `<html><script>var ytInitialData = ${JSON.stringify(initialData)};</script></html>`;
}

function makeWatchHtml(videoId: string, lang: string): string {
  const payload = {
    videoDetails: { videoId, channelId: `UC_${videoId}` },
    captions: {
      playerCaptionsTracklistRenderer: {
        defaultAudioTrackIndex: 0,
        audioTracks: [{}],
        captionTracks: [{ vssId: `a.${lang}`, languageCode: lang, kind: 'asr' }],
      },
    },
  };
  return `<html><script>var ytInitialPlayerResponse = ${JSON.stringify(payload)};</script></html>`;
}

describe('ReplacementEngine', () => {
  it('auto-decays to zero requests when native English videos already meet the page target', async () => {
    const store = new LocalStore(createMemoryBackend(), { flushDelayMs: 0 });
    await store.load();
    const searchFetch: WatchFetchImpl = vi.fn();
    const watchFetch: WatchFetchImpl = vi.fn();
    const fetcher = new WatchMetadataFetcher({ fetchImpl: watchFetch, minIntervalMs: 0 });
    const engine = new ReplacementEngine({
      store,
      fetcher,
      fetchImpl: searchFetch,
      targetVisibleEnglish: 12,
    });

    const result = await engine.resolveReplacements({
      nativeEnglishCount: 12,
      blockedTopicCounts: new Map([['football', 5]]),
      existingVideoIds: new Set(),
      compiledPolicy: compileFilterPolicy(DEFAULT_FILTER_POLICY),
    });

    expect(result).toEqual([]);
    expect(searchFetch).not.toHaveBeenCalled();
    expect(watchFetch).not.toHaveBeenCalled();
  });

  it('fetches credentials-omitted topic search once, verifies English audio, enforces channel diversity, and caches for 12h', async () => {
    const store = new LocalStore(createMemoryBackend(), { flushDelayMs: 0 });
    await store.load();

    const searchHtml = makeSearchHtml([
      { id: 'ptVid000001', title: 'English Looking Title But PT Audio', channel: 'BR Channel', handle: '/@brchan' },
      { id: 'enVid000001', title: 'Premier League Analysis', channel: 'Tifo', handle: '/@tifo' },
      { id: 'enVid000002', title: 'Second Video Same Channel', channel: 'Tifo', handle: '/@tifo' },
      { id: 'enVid000003', title: 'Champions League Breakdown', channel: 'Athletic', handle: '/@athletic' },
    ]);

    const searchFetch: WatchFetchImpl = vi.fn(async (_url, init) => {
      expect(init.credentials).toBe('omit');
      return { ok: true, status: 200, text: async () => searchHtml };
    });

    const watchFetch: WatchFetchImpl = vi.fn(async (url) => {
      const vid = new URL(url).searchParams.get('v') ?? '';
      const lang = vid.startsWith('pt') ? 'pt' : 'en';
      return { ok: true, status: 200, text: async () => makeWatchHtml(vid, lang) };
    });

    const fetcher = new WatchMetadataFetcher({ fetchImpl: watchFetch, minIntervalMs: 0 });
    const engine = new ReplacementEngine({
      store,
      fetcher,
      fetchImpl: searchFetch,
      targetVisibleEnglish: 4,
      maxReplacementsPerPage: 4,
    });

    const first = await engine.resolveReplacements({
      nativeEnglishCount: 1,
      blockedTopicCounts: new Map([['football', 3]]),
      existingVideoIds: new Set(),
      compiledPolicy: compileFilterPolicy(DEFAULT_FILTER_POLICY),
    });

    // ptVid000001 rejected after audio check; enVid000002 skipped due to duplicate @tifo channel.
    expect(first.map((c) => c.videoId)).toEqual(['enVid000001', 'enVid000003']);
    expect(searchFetch).toHaveBeenCalledTimes(1);

    // Dismissing enVid000001 reuses the 12h cached topic pool without calling searchFetch again.
    engine.dismissVideo('enVid000001');
    const second = await engine.resolveReplacements({
      nativeEnglishCount: 1,
      blockedTopicCounts: new Map([['football', 3]]),
      existingVideoIds: new Set(),
      compiledPolicy: compileFilterPolicy(DEFAULT_FILTER_POLICY),
    });
    expect(second.map((c) => c.videoId)).toEqual(['enVid000002', 'enVid000003']);
    expect(searchFetch).toHaveBeenCalledTimes(1);
  });
});
