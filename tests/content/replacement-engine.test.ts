import { describe, expect, it, vi } from 'vitest';
import { compileFilterPolicy, DEFAULT_FILTER_POLICY } from '../../src/core/filter';
import { ReplacementEngine } from '../../src/content/replacement-engine';
import {
  WatchMetadataFetcher,
  type WatchFetchImpl,
  type WatchFetchResponseLike,
} from '../../src/content/watch-metadata-fetcher';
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

  it('rotates unseen candidates ahead of recently shown ones and falls back to oldest shown first', async () => {
    const now = 1_700_000_000_000;
    const store = new LocalStore(createMemoryBackend(), { flushDelayMs: 0 });
    await store.load();

    const searchHtml = makeSearchHtml([
      { id: 'enVidA00001', title: 'Video A', channel: 'Chan A', handle: '/@chana' },
      { id: 'enVidB00002', title: 'Video B', channel: 'Chan B', handle: '/@chanb' },
      { id: 'enVidC00003', title: 'Video C', channel: 'Chan C', handle: '/@chanc' },
    ]);

    const searchFetch: WatchFetchImpl = vi.fn(async () => ({
      ok: true,
      status: 200,
      text: async () => searchHtml,
    }));
    const watchFetch: WatchFetchImpl = vi.fn(async (url) => {
      const vid = new URL(url).searchParams.get('v') ?? '';
      return { ok: true, status: 200, text: async () => makeWatchHtml(vid, 'en') };
    });

    await store.markReplacementsShown(['enVidA00001'], now - 10_000);
    await store.markReplacementsShown(['enVidB00002'], now - 50_000);

    const fetcher = new WatchMetadataFetcher({ fetchImpl: watchFetch, minIntervalMs: 0 });
    const engine = new ReplacementEngine({
      store,
      fetcher,
      fetchImpl: searchFetch,
      targetVisibleEnglish: 2,
      maxReplacementsPerPage: 2,
      now: () => now,
    });

    const selected = await engine.resolveReplacements({
      nativeEnglishCount: 0,
      blockedTopicCounts: new Map([['football', 2]]),
      existingVideoIds: new Set(),
      compiledPolicy: compileFilterPolicy(DEFAULT_FILTER_POLICY),
    });

    // enVidC00003 is unseen so it comes first; enVidB00002 was shown earlier than enVidA00001 so it is the fallback.
    expect(selected.map((c) => c.videoId)).toEqual(['enVidC00003', 'enVidB00002']);
  });

  it('persists dismissed replacement videos across new ReplacementEngine instances via LocalStore', async () => {
    const now = 1_700_000_000_000;
    const backend = createMemoryBackend();
    const store1 = new LocalStore(backend, { flushDelayMs: 0 });
    await store1.load();

    const searchHtml = makeSearchHtml([
      { id: 'enVidD00001', title: 'Dismissed Video', channel: 'Chan D', handle: '/@chand' },
      { id: 'enVidE00002', title: 'Fresh Video', channel: 'Chan E', handle: '/@chane' },
    ]);

    const searchFetch: WatchFetchImpl = vi.fn(async () => ({
      ok: true,
      status: 200,
      text: async () => searchHtml,
    }));
    const watchFetch: WatchFetchImpl = vi.fn(async (url) => {
      const vid = new URL(url).searchParams.get('v') ?? '';
      return { ok: true, status: 200, text: async () => makeWatchHtml(vid, 'en') };
    });

    const engine1 = new ReplacementEngine({
      store: store1,
      fetcher: new WatchMetadataFetcher({ fetchImpl: watchFetch, minIntervalMs: 0 }),
      fetchImpl: searchFetch,
      targetVisibleEnglish: 2,
      maxReplacementsPerPage: 2,
      now: () => now,
    });

    engine1.dismissVideo('enVidD00001');
    await store1.flush();

    const store2 = new LocalStore(backend, { flushDelayMs: 0 });
    await store2.load();
    const engine2 = new ReplacementEngine({
      store: store2,
      fetcher: new WatchMetadataFetcher({ fetchImpl: watchFetch, minIntervalMs: 0 }),
      fetchImpl: searchFetch,
      targetVisibleEnglish: 2,
      maxReplacementsPerPage: 2,
      now: () => now + 60_000,
    });

    expect(engine2.isDismissed('enVidD00001')).toBe(true);
    const selected = await engine2.resolveReplacements({
      nativeEnglishCount: 0,
      blockedTopicCounts: new Map([['football', 2]]),
      existingVideoIds: new Set(),
      compiledPolicy: compileFilterPolicy(DEFAULT_FILTER_POLICY),
    });
    expect(selected.map((c) => c.videoId)).toEqual(['enVidE00002']);
  });

  it('verifies candidate batches in parallel instead of strictly sequentially', async () => {
    const store = new LocalStore(createMemoryBackend(), { flushDelayMs: 0 });
    await store.load();

    const searchHtml = makeSearchHtml([
      { id: 'enPar000001', title: 'Parallel 1', channel: 'Chan 1', handle: '/@chan1' },
      { id: 'enPar000002', title: 'Parallel 2', channel: 'Chan 2', handle: '/@chan2' },
      { id: 'enPar000003', title: 'Parallel 3', channel: 'Chan 3', handle: '/@chan3' },
    ]);

    const searchFetch: WatchFetchImpl = vi.fn(async () => ({
      ok: true,
      status: 200,
      text: async () => searchHtml,
    }));

    let inFlight = 0;
    let peakInFlight = 0;
    const resolvers: Array<() => void> = [];
    const watchFetch: WatchFetchImpl = vi.fn((url) => {
      const vid = new URL(url).searchParams.get('v') ?? '';
      inFlight += 1;
      peakInFlight = Math.max(peakInFlight, inFlight);
      return new Promise<WatchFetchResponseLike>((resolve) => {
        const finish = (): void => {
          inFlight -= 1;
          resolve({ ok: true, status: 200, text: async () => makeWatchHtml(vid, 'en') });
        };
        resolvers.push(finish);
        if (resolvers.length === 3) {
          for (const done of resolvers.splice(0)) {
            done();
          }
        }
      });
    });

    const fetcher = new WatchMetadataFetcher({
      fetchImpl: watchFetch,
      maxConcurrent: 3,
      minIntervalMs: 0,
    });
    const engine = new ReplacementEngine({
      store,
      fetcher,
      fetchImpl: searchFetch,
      targetVisibleEnglish: 3,
      maxReplacementsPerPage: 3,
    });

    const selected = await engine.resolveReplacements({
      nativeEnglishCount: 0,
      blockedTopicCounts: new Map([['football', 3]]),
      existingVideoIds: new Set(),
      compiledPolicy: compileFilterPolicy(DEFAULT_FILTER_POLICY),
    });

    expect(peakInFlight).toBe(3);
    expect(selected.map((c) => c.videoId)).toEqual(['enPar000001', 'enPar000002', 'enPar000003']);
  });
});
