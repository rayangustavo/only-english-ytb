import { describe, expect, it, vi } from 'vitest';
import {
  WatchMetadataFetcher,
  type WatchFetchImpl,
  type WatchFetchResponseLike,
} from '../../src/content/watch-metadata-fetcher';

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
    expect(calls[0]?.url).toBe('https://www.youtube.com/watch?v=d56mG7DezGs&hl=en');
    expect(calls[0]?.init.credentials).toBe('omit');
    expect(r1?.videoId).toBe('d56mG7DezGs');
    expect(r2).toEqual(r1);
  });

  it('streams HTML and cancels the stream immediately after ytInitialPlayerResponse closes', async () => {
    const encoder = new TextEncoder();
    const chunks = [
      encoder.encode('<html><head></head><script>var ytInitialPlayerResponse = '),
      encoder.encode(
        JSON.stringify({
          videoDetails: { videoId: 'd56mG7DezGs', channelId: 'UCWv7vMbMWH4-V0ZXdmDpPBA' },
          captions: {
            playerCaptionsTracklistRenderer: {
              defaultAudioTrackIndex: 0,
              audioTracks: [{}],
              captionTracks: [{ vssId: 'a.en', languageCode: 'en', kind: 'asr' }],
            },
          },
        }),
      ),
      encoder.encode(';</script><script>var ytInitialData = {"tail": 1};</script>'),
      encoder.encode('<div>trailing chunk that should never be pulled</div>'),
    ];

    let pulledChunks = 0;
    let streamCancelled = false;
    const body = new ReadableStream<Uint8Array>({
      pull(controller) {
        const next = chunks[pulledChunks];
        if (next) {
          pulledChunks += 1;
          controller.enqueue(next);
        } else {
          controller.close();
        }
      },
      cancel() {
        streamCancelled = true;
      },
    });

    const fetchImpl: WatchFetchImpl = vi.fn(async () => ({
      ok: true,
      status: 200,
      body,
      text: async () => {
        throw new Error('Should not fall back to text() when streaming body is available');
      },
    }));

    const fetcher = new WatchMetadataFetcher({ fetchImpl, minIntervalMs: 0 });
    const dto = await fetcher.fetchVideoMetadata('d56mG7DezGs');

    expect(dto?.videoId).toBe('d56mG7DezGs');
    expect(streamCancelled).toBe(true);
    expect(pulledChunks).toBeLessThan(chunks.length);
    expect(fetcher.isCircuitOpen()).toBe(false);
  });

  it('aborts in-flight requests on clearQueue without tripping the circuit breaker', async () => {
    let observedAbort = false;
    const fetchImpl: WatchFetchImpl = vi.fn(
      (_url: string, init: RequestInit) =>
        new Promise<WatchFetchResponseLike>((_resolve, reject) => {
          init.signal?.addEventListener('abort', () => {
            observedAbort = true;
            reject(new DOMException('Aborted', 'AbortError'));
          });
        }),
    );

    const fetcher = new WatchMetadataFetcher({ fetchImpl, maxConcurrent: 2, minIntervalMs: 0 });
    const p1 = fetcher.fetchVideoMetadata('aaaaaaaaaaa');
    const p2 = fetcher.fetchVideoMetadata('bbbbbbbbbbb');
    const p3 = fetcher.fetchVideoMetadata('ccccccccccc');

    fetcher.clearQueue();
    const results = await Promise.all([p1, p2, p3]);
    expect(results).toEqual([null, null, null]);
    expect(observedAbort).toBe(true);
    expect(fetcher.isCircuitOpen()).toBe(false);
  });

  it('cancels queued videos matching a predicate before they start fetching', async () => {
    let releaseFirst: () => void = () => {};
    const started: string[] = [];

    const fetchImpl: WatchFetchImpl = vi.fn(async (url) => {
      const vid = new URL(url).searchParams.get('v') ?? '';
      started.push(vid);
      if (vid === 'aaaaaaaaaaa') {
        await new Promise<void>((r) => {
          releaseFirst = r;
        });
      }
      return {
        ok: true,
        status: 200,
        text: async () => makeWatchHtml(vid, 'en'),
      };
    });

    const fetcher = new WatchMetadataFetcher({ fetchImpl, maxConcurrent: 1, minIntervalMs: 0 });
    const p1 = fetcher.fetchVideoMetadata('aaaaaaaaaaa');
    const p2 = fetcher.fetchVideoMetadata('bbbbbbbbbbb');
    const p3 = fetcher.fetchVideoMetadata('ccccccccccc');

    const cancelled = fetcher.cancelQueued((vid) => vid === 'bbbbbbbbbbb');
    expect(cancelled).toBe(1);

    releaseFirst();
    const [r1, r2, r3] = await Promise.all([p1, p2, p3]);
    expect(r1?.videoId).toBe('aaaaaaaaaaa');
    expect(r2).toBeNull();
    expect(r3?.videoId).toBe('ccccccccccc');
    expect(started).toEqual(['aaaaaaaaaaa', 'ccccccccccc']);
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
      maxConcurrent: 3,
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
    ]);

    expect(peak).toBeLessThanOrEqual(3);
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
