import { describe, expect, it, vi } from 'vitest';
import { WatchMetadataFetcher, type WatchFetchImpl } from '../../src/content/watch-metadata-fetcher';

function makeWatchHtml(videoId: string, lang = 'en'): string {
  const payload = {
    videoDetails: { videoId, channelId: 'UCWv7vMbMWH4-V0ZXdmDpPBA' },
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

describe('WatchMetadataFetcher', () => {
  it('fetches same-origin watch URL with credentials omit and deduplicates in-flight requests', async () => {
    const calls: Array<{ url: string; init: RequestInit }> = [];
    const fetchImpl: WatchFetchImpl = vi.fn(async (url, init) => {
      calls.push({ url, init });
      return {
        ok: true,
        status: 200,
        text: async () => makeWatchHtml('d56mG7DezGs', 'en'),
      };
    });

    const fetcher = new WatchMetadataFetcher({ fetchImpl, minIntervalMs: 0 });
    const [r1, r2] = await Promise.all([
      fetcher.fetchVideoMetadata('d56mG7DezGs'),
      fetcher.fetchVideoMetadata('d56mG7DezGs'),
    ]);

    expect(calls).toHaveLength(1);
    expect(calls[0]?.url).toBe('https://www.youtube.com/watch?v=d56mG7DezGs');
    expect(calls[0]?.init.credentials).toBe('omit');
    expect(r1?.videoId).toBe('d56mG7DezGs');
    expect(r2).toEqual(r1);
  });

  it('enforces max concurrency cap and rejects invalid videoIds without calling fetch', async () => {
    let active = 0;
    let peak = 0;
    const fetchImpl: WatchFetchImpl = vi.fn(async (url) => {
      active += 1;
      peak = Math.max(peak, active);
      await new Promise((r) => setTimeout(r, 15));
      active -= 1;
      const vid = new URL(url).searchParams.get('v') ?? '';
      return {
        ok: true,
        status: 200,
        text: async () => makeWatchHtml(vid, 'pt'),
      };
    });

    const fetcher = new WatchMetadataFetcher({
      fetchImpl,
      maxConcurrent: 4,
      minIntervalMs: 0,
    });

    expect(await fetcher.fetchVideoMetadata('invalid!')).toBeNull();
    expect(fetchImpl).not.toHaveBeenCalled();

    const results = await Promise.all([
      fetcher.fetchVideoMetadata('aaaaaaaaaaa'),
      fetcher.fetchVideoMetadata('bbbbbbbbbbb'),
      fetcher.fetchVideoMetadata('ccccccccccc'),
      fetcher.fetchVideoMetadata('ddddddddddd'),
      fetcher.fetchVideoMetadata('eeeeeeeeeee'),
      fetcher.fetchVideoMetadata('fffffffffff'),
    ]);

    expect(peak).toBeLessThanOrEqual(4);
    expect(results.every((r) => r !== null)).toBe(true);
  });

  it('trips circuit breaker on HTTP 429 and skips further requests during cooldown', async () => {
    let currentTime = 1000;
    const fetchImpl: WatchFetchImpl = vi.fn(async () => ({
      ok: false,
      status: 429,
      text: async () => '',
    }));

    const fetcher = new WatchMetadataFetcher({
      fetchImpl,
      minIntervalMs: 0,
      circuitBreakerMs: 60_000,
      now: () => currentTime,
    });

    expect(await fetcher.fetchVideoMetadata('aaaaaaaaaaa')).toBeNull();
    expect(fetcher.isCircuitOpen()).toBe(true);

    expect(await fetcher.fetchVideoMetadata('bbbbbbbbbbb')).toBeNull();
    expect(fetchImpl).toHaveBeenCalledTimes(1);

    currentTime += 61_000;
    expect(fetcher.isCircuitOpen()).toBe(false);
  });
});
