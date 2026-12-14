// @vitest-environment happy-dom
// @vitest-environment-options { "url": "https://www.youtube.com/" }
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  MSG_FORCE_ORIGINAL_AUDIO,
  MSG_PLAYER_METADATA,
  YOUTUBE_ORIGIN,
} from '../../src/content/protocol';
import { WatchMetadataFetcher } from '../../src/content/watch-metadata-fetcher';
import { createLockedUnlockState } from '../../src/core/discipline';
import {
  LocalStore,
  SETTINGS_STORAGE_KEY,
  UNLOCK_STATE_STORAGE_KEY,
  type StorageBackend,
} from '../../src/storage/local-store';
import { enMultiAudioPtLocale, ptSingleAudioAsr } from '../fixtures/player-metadata';

(globalThis as Record<string, unknown>).__OEY_DISABLE_AUTO_START__ = true;
const { YouTubeFilterController } = await import('../../src/content/controller');

type StorageChangeListener = (
  changes: Record<string, { oldValue?: unknown; newValue?: unknown }>,
  areaName: string,
) => void;

function createMemoryBackend(initial: Record<string, unknown> = {}) {
  const data: Record<string, unknown> = { ...initial };
  const listeners = new Set<StorageChangeListener>();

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
    async set(items: Record<string, unknown>) {
      const changes: Record<string, { oldValue?: unknown; newValue?: unknown }> = {};
      for (const [k, v] of Object.entries(items)) {
        changes[k] = { oldValue: data[k], newValue: v };
        data[k] = v;
      }
      for (const listener of listeners) {
        listener(changes, 'local');
      }
    },
  };

  return { backend, data, listeners };
}

function makeWatchHtml(videoId: string, lang: 'en' | 'pt', channelId: string, title = 'Football Tactics'): string {
  const payload = {
    videoDetails: {
      videoId,
      channelId,
      title,
      keywords: [lang === 'pt' ? 'futebol' : 'football', 'tactics'],
    },
    captions: {
      playerCaptionsTracklistRenderer: {
        defaultAudioTrackIndex: 0,
        audioTracks: [{}],
        captionTracks: [{ languageCode: lang, kind: 'asr', vssId: `a.${lang}` }],
      },
    },
  };
  return `<html><script>var ytInitialPlayerResponse = ${JSON.stringify(payload)};</script></html>`;
}

function buildHomeCard(videoId: string, handle: string, title: string): HTMLElement {
  const item = document.createElement('ytd-rich-item-renderer');
  const videoLink = document.createElement('a');
  videoLink.id = 'video-title-link';
  videoLink.href = `/watch?v=${videoId}`;
  videoLink.textContent = title;
  const channelLink = document.createElement('a');
  channelLink.href = `/${handle}`;
  channelLink.textContent = handle;
  item.append(videoLink, channelLink);
  return item;
}

async function waitTicks(ms = 40): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, ms));
}

describe('YouTubeFilterController integration', () => {
  let activeController: InstanceType<typeof YouTubeFilterController> | null = null;
  const originalChrome = (globalThis as Record<string, unknown>).chrome;

  beforeEach(() => {
    document.body.replaceChildren();
    document.documentElement.className = '';
    window.history.replaceState({}, '', 'https://www.youtube.com/');
  });

  afterEach(() => {
    activeController?.stop();
    activeController = null;
    (globalThis as Record<string, unknown>).chrome = originalChrome;
    vi.restoreAllMocks();
  });

  it('stages Homepage cards atomically, records deduplicated metrics, and reacts live to storage changes', async () => {
    const { backend, listeners } = createMemoryBackend();
    (globalThis as Record<string, unknown>).chrome = {
      storage: {
        onChanged: {
          addListener: (fn: StorageChangeListener) => listeners.add(fn),
          removeListener: (fn: StorageChangeListener) => listeners.delete(fn),
        },
      },
    };

    const store = new LocalStore(backend, { flushDelayMs: 0 });
    await store.load();
    await store.setTopicCandidates('football', [
      {
        videoId: 'repEnVid001',
        title: 'Premier League Tactical Breakdown',
        channelName: 'Tifo Football',
        channelUrl: '/@tifofootball',
        channelKeys: ['@tifofootball'],
        avatarUrl: null,
        durationText: '10:20',
        viewsText: '200K views',
        publishedText: '2 days ago',
      },
    ]);
    await store.setCachedClassification(
      'repEnVid001',
      {
        language: 'english',
        rawCode: 'en',
        source: 'audio_track_original',
        isReliableAudioSignal: true,
      },
      Date.now(),
      'UCtifo000000000000000001',
    );

    const app = document.createElement('ytd-app');
    const browse = document.createElement('ytd-browse');
    browse.setAttribute('page-subtype', 'home');
    const grid = document.createElement('ytd-rich-grid-renderer');
    const contents = document.createElement('div');
    contents.id = 'contents';

    const enCard = buildHomeCard('enHome00001', '@englishchan', 'TypeScript Advanced Guide');
    const ptCard = buildHomeCard('ptHome00002', '@canalbr', 'Análise de Futebol Brasileiro');
    contents.append(enCard, ptCard);
    grid.appendChild(contents);
    browse.appendChild(grid);
    app.appendChild(browse);
    document.body.appendChild(app);

    const fetcher = new WatchMetadataFetcher({
      minIntervalMs: 0,
      fetchImpl: async (url) => {
        const vid = new URL(url).searchParams.get('v') ?? '';
        if (vid === 'enHome00001') {
          return { ok: true, status: 200, text: async () => makeWatchHtml(vid, 'en', 'UCen001') };
        }
        return { ok: true, status: 200, text: async () => makeWatchHtml(vid, 'pt', 'UCpt002') };
      },
    });

    activeController = new YouTubeFilterController(store, fetcher);
    await activeController.start();
    await waitTicks(80);

    expect(enCard.dataset.oeyVisible).toBe('true');
    expect(ptCard.dataset.oeyVisible).toBeUndefined();
    expect(ptCard.classList.contains('oey-hidden')).toBe(true);
    expect(contents.querySelector('[data-oey-replacement="true"]')).not.toBeNull();

    const metrics = store.getMetricsState();
    expect(metrics.days).toHaveLength(1);
    expect(metrics.days[0]?.englishCount).toBe(1);
    expect(metrics.days[0]?.nonEnglishCount).toBe(1);

    // Popup disables inline replacements live -> replacement cards removed immediately.
    await backend.set({
      [SETTINGS_STORAGE_KEY]: {
        ...store.getSettings(),
        enableInlineReplacements: false,
      },
    });
    expect(contents.querySelector('[data-oey-replacement="true"]')).toBeNull();

    // Popup activates temporary discipline pause -> Portuguese card becomes visible.
    await backend.set({
      [UNLOCK_STATE_STORAGE_KEY]: {
        ...createLockedUnlockState(),
        pausedUntil: Date.now() + 60_000,
      },
    });
    expect(ptCard.dataset.oeyVisible).toBe('true');
    expect(document.documentElement.classList.contains('oey-paused')).toBe(true);

    // Popup relocks filter + re-enables inline replacements -> re-hides PT card and remounts replacements.
    await backend.set({
      [SETTINGS_STORAGE_KEY]: {
        ...store.getSettings(),
        enableInlineReplacements: true,
      },
      [UNLOCK_STATE_STORAGE_KEY]: createLockedUnlockState(),
    });
    await waitTicks(80);
    expect(ptCard.classList.contains('oey-hidden')).toBe(true);
    expect(contents.querySelector('[data-oey-replacement="true"]')).not.toBeNull();

    // Short temporary pause auto-relocks when pausedUntil expires without page reload.
    await backend.set({
      [UNLOCK_STATE_STORAGE_KEY]: {
        ...createLockedUnlockState(),
        pausedUntil: Date.now() + 80,
      },
    });
    expect(document.documentElement.classList.contains('oey-paused')).toBe(true);
    expect(ptCard.dataset.oeyVisible).toBe('true');

    await waitTicks(190);
    expect(document.documentElement.classList.contains('oey-paused')).toBe(false);
    expect(ptCard.classList.contains('oey-hidden')).toBe(true);
  });

  it('handles Watch English anti-autodub, Watch Portuguese veil without bypasses, and ignores Alt+Shift+E', async () => {
    const { backend } = createMemoryBackend();
    const store = new LocalStore(backend, { flushDelayMs: 0 });
    const fetcher = new WatchMetadataFetcher({ minIntervalMs: 0 });

    const player = document.createElement('div');
    player.id = 'movie_player';
    const video = document.createElement('video');
    const pauseSpy = vi.spyOn(video, 'pause').mockImplementation(() => {});
    Object.defineProperty(video, 'paused', { value: false, configurable: true });
    player.appendChild(video);
    document.body.appendChild(player);

    const postSpy = vi.spyOn(window, 'postMessage');
    window.history.replaceState({}, '', 'https://www.youtube.com/watch?v=d56mG7DezGs');

    activeController = new YouTubeFilterController(store, fetcher);
    await activeController.start();

    // Deliver English multi-audio metadata from MAIN world.
    window.dispatchEvent(
      new MessageEvent('message', {
        origin: YOUTUBE_ORIGIN,
        source: window,
        data: { type: MSG_PLAYER_METADATA, payload: enMultiAudioPtLocale },
      }),
    );
    await waitTicks(40);

    expect(document.getElementById('oey-player-veil')).toBeNull();
    expect(postSpy).toHaveBeenCalledWith(
      {
        type: MSG_FORCE_ORIGINAL_AUDIO,
        videoId: 'd56mG7DezGs',
        preferredTrackId: 'en-US.4',
      },
      YOUTUBE_ORIGIN,
    );

    // Navigate via SPA to a Portuguese video.
    window.history.replaceState({}, '', 'https://www.youtube.com/watch?v=-VeVq64Fgw0');
    document.dispatchEvent(new Event('yt-navigate-finish'));
    window.dispatchEvent(
      new MessageEvent('message', {
        origin: YOUTUBE_ORIGIN,
        source: window,
        data: { type: MSG_PLAYER_METADATA, payload: ptSingleAudioAsr },
      }),
    );
    await waitTicks(40);

    const veil = document.getElementById('oey-player-veil');
    expect(veil).not.toBeNull();
    expect(veil?.textContent).toContain('Hidden: Portuguese');
    expect(veil?.textContent).not.toContain('Show this video');
    expect(document.getElementById('oey-status-pill')).toBeNull();
    expect(pauseSpy).toHaveBeenCalled();

    // Alt+Shift+E no longer pauses the page.
    window.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'E', altKey: true, shiftKey: true, bubbles: true }),
    );
    expect(document.documentElement.classList.contains('oey-paused')).toBe(false);
    expect(document.getElementById('oey-player-veil')).not.toBeNull();
  });

  it('auto-skips up to 5 consecutive non-English Shorts and pauses with veil on the 6th', async () => {
    const { backend } = createMemoryBackend({
      [SETTINGS_STORAGE_KEY]: {
        mode: 'strict',
        enabled: true,
        enableInlineReplacements: true,
        forceOriginalEnglishAudio: true,
        autoSkipNonEnglishShorts: true,
        allowedChannelIds: [],
        blockedChannelIds: [],
      },
    });
    const store = new LocalStore(backend, { flushDelayMs: 0 });
    const fetcher = new WatchMetadataFetcher({ minIntervalMs: 0 });

    const shortsRoot = document.createElement('ytd-shorts');
    const shortsPlayer = document.createElement('div');
    shortsPlayer.id = 'shorts-player';
    const navDown = document.createElement('div');
    navDown.id = 'navigation-button-down';
    const nextBtn = document.createElement('button');
    let nextStep = 1;
    const clickSpy = vi.fn(() => {
      nextStep += 1;
      window.history.replaceState({}, '', `https://www.youtube.com/shorts/ptShort000${nextStep}`);
      document.dispatchEvent(new Event('yt-navigate-finish'));
    });
    nextBtn.addEventListener('click', clickSpy);
    navDown.appendChild(nextBtn);
    shortsRoot.append(shortsPlayer, navDown);
    document.body.appendChild(shortsRoot);

    activeController = new YouTubeFilterController(store, fetcher);
    await activeController.start();

    window.history.replaceState({}, '', 'https://www.youtube.com/shorts/ptShort0001');
    document.dispatchEvent(new Event('yt-navigate-finish'));

    for (let i = 1; i <= 5; i++) {
      const vid = `ptShort000${i}`;
      window.dispatchEvent(
        new MessageEvent('message', {
          origin: YOUTUBE_ORIGIN,
          source: window,
          data: {
            type: MSG_PLAYER_METADATA,
            payload: { ...ptSingleAudioAsr, videoId: vid, channelId: `UCptShort0${i}` },
          },
        }),
      );
      await waitTicks(260);
    }

    expect(clickSpy).toHaveBeenCalledTimes(5);

    // 6th consecutive non-English Short stops auto-skipping and renders veil with explanation.
    const sixthId = 'ptShort0006';
    window.dispatchEvent(
      new MessageEvent('message', {
        origin: YOUTUBE_ORIGIN,
        source: window,
        data: {
          type: MSG_PLAYER_METADATA,
          payload: { ...ptSingleAudioAsr, videoId: sixthId, channelId: 'UCptShort06' },
        },
      }),
    );
    await waitTicks(260);

    expect(clickSpy).toHaveBeenCalledTimes(5);
    const veil = document.getElementById('oey-player-veil');
    expect(veil).not.toBeNull();
    expect(veil?.textContent).toContain('Auto-skip paused after 5 consecutive non-English Shorts.');
  });
});
