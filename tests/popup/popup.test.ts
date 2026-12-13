// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from 'vitest';
import { initPopup } from '../../src/popup/popup';
import {
  LocalStore,
  METRICS_STORAGE_KEY,
  type StorageBackend,
} from '../../src/storage/local-store';

function createMemoryBackend(initial: Record<string, unknown> = {}) {
  const data: Record<string, unknown> = { ...initial };
  const backend: StorageBackend = {
    async get(keys: string[]) {
      const out: Record<string, unknown> = {};
      for (const key of keys) {
        if (key in data) {
          out[key] = data[key];
        }
      }
      return out;
    },
    async set(items: Record<string, unknown>) {
      Object.assign(data, items);
    },
  };
  return { backend, data };
}

async function flushMicrotasks(): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, 0));
}

function mountRoot(): HTMLElement {
  document.body.replaceChildren();
  const root = document.createElement('main');
  root.id = 'oey-popup-root';
  root.dataset.autoInit = 'false';
  document.body.append(root);
  return root;
}

describe('popup UI', () => {
  beforeEach(() => {
    mountRoot();
  });

  it('renders immersion metrics, 7-day average, trend delta, and 14 daily bars', async () => {
    const fixedNow = new Date(2026, 4, 20, 12, 0, 0).getTime();
    const { backend } = createMemoryBackend({
      [METRICS_STORAGE_KEY]: {
        days: [
          { date: '2026-05-10', englishCount: 5, nonEnglishCount: 5 }, // prev7: 50%
          { date: '2026-05-18', englishCount: 7, nonEnglishCount: 3 },
          { date: '2026-05-20', englishCount: 8, nonEnglishCount: 2 }, // today: 80%, last7: 15/20 = 75% (+25 pp)
        ],
        seenTodayDate: '2026-05-20',
        seenTodayVideoIds: ['aaaaaaaaaaa'],
      },
    });
    const store = new LocalStore(backend, { flushDelayMs: 0 });

    await initPopup(document, store, () => fixedNow);

    expect(document.querySelector('.oey-immersion-percent')?.textContent).toBe('80%');
    expect(document.querySelector('.oey-immersion-sub')?.textContent).toBe(
      '8 EN • 2 filtrados hoje',
    );
    expect((document.querySelector('.oey-progress-fill') as HTMLElement).style.width).toBe('80%');
    expect(document.querySelector('.oey-immersion-meta span')?.textContent).toBe(
      'Últimos 7 dias: 75%',
    );
    const trendBadge = document.querySelector('.oey-trend-badge') as HTMLElement;
    expect(trendBadge.hidden).toBe(false);
    expect(trendBadge.textContent).toBe('+25 pp');

    const bars = Array.from(document.querySelectorAll('.oey-chart-slot')) as HTMLElement[];
    expect(bars).toHaveLength(14);
    expect(bars[13]?.title).toBe('2026-05-20: 80% (8/10)');
    expect(bars[12]?.title).toBe('2026-05-19: sem dados');
    expect(bars[3]?.title).toBe('2026-05-10: 50% (5/10)');
  });

  it('renders empty immersion placeholder when no metrics are recorded', async () => {
    const fixedNow = new Date(2026, 4, 20, 12, 0, 0).getTime();
    const { backend } = createMemoryBackend();
    const store = new LocalStore(backend, { flushDelayMs: 0 });

    await initPopup(document, store, () => fixedNow);

    expect(document.querySelector('.oey-immersion-percent')?.textContent).toBe('—');
    expect(document.querySelector('.oey-immersion-sub')?.textContent).toBe(
      'Abra a Home do YouTube para medir',
    );
    expect(document.querySelector('.oey-immersion-meta span')?.textContent).toBe(
      'Últimos 7 dias: —',
    );
    expect((document.querySelector('.oey-trend-badge') as HTMLElement).hidden).toBe(true);
    expect(document.querySelectorAll('.oey-chart-slot')).toHaveLength(14);
  });

  it('persists toggle changes and updates status badge', async () => {
    const { backend } = createMemoryBackend();
    const store = new LocalStore(backend, { flushDelayMs: 0 });

    await initPopup(document, store);

    const statusPill = document.querySelector('.oey-status-pill') as HTMLElement;
    expect(statusPill.textContent).toBe('Ativo');

    const enabledToggle = document.querySelector(
      'input[data-setting="enabled"]',
    ) as HTMLInputElement;
    const inlineToggle = document.querySelector(
      'input[data-setting="enableInlineReplacements"]',
    ) as HTMLInputElement;
    const audioToggle = document.querySelector(
      'input[data-setting="forceOriginalEnglishAudio"]',
    ) as HTMLInputElement;

    expect(enabledToggle.checked).toBe(true);
    expect(inlineToggle.checked).toBe(true);
    expect(audioToggle.checked).toBe(true);

    enabledToggle.checked = false;
    enabledToggle.dispatchEvent(new Event('change'));
    await flushMicrotasks();
    expect(statusPill.textContent).toBe('Pausado');

    inlineToggle.checked = false;
    inlineToggle.dispatchEvent(new Event('change'));
    await flushMicrotasks();

    audioToggle.checked = false;
    audioToggle.dispatchEvent(new Event('change'));
    await flushMicrotasks();

    const reloaded = new LocalStore(backend, { flushDelayMs: 0 });
    await reloaded.load();
    expect(reloaded.getSettings().enabled).toBe(false);
    expect(reloaded.getSettings().enableInlineReplacements).toBe(false);
    expect(reloaded.getSettings().forceOriginalEnglishAudio).toBe(false);
  });

  it('switches channel tabs, filters by search query, and removes channels from each list', async () => {
    const { backend } = createMemoryBackend();
    const store = new LocalStore(backend, { flushDelayMs: 0 });
    await store.load();
    await store.addBlockedChannels(['@CanalBR', '@OutroCanal']);
    await store.addAllowedChannels(['@TechEnglish']);
    await store.recordConfirmedEnglishForChannels(['@LearnedDev'], 'aaaaaaaaaaa');
    await store.recordConfirmedEnglishForChannels(['@LearnedDev'], 'bbbbbbbbbbb');

    await initPopup(document, store);

    const blockedTab = document.querySelector('button[data-tab="blocked"]') as HTMLButtonElement;
    const allowedTab = document.querySelector('button[data-tab="allowed"]') as HTMLButtonElement;
    const learnedTab = document.querySelector('button[data-tab="learned"]') as HTMLButtonElement;
    const searchInput = document.querySelector('.oey-search') as HTMLInputElement;

    expect(blockedTab.textContent).toBe('Bloqueados (2)');
    expect(allowedTab.textContent).toBe('Permitidos (1)');
    expect(learnedTab.textContent).toBe('Aprendidos EN (1)');

    // Filter blocked tab case-insensitively
    searchInput.value = 'CANALBR';
    searchInput.dispatchEvent(new Event('input'));
    let visibleNames = Array.from(document.querySelectorAll('.oey-channel-name')).map(
      (el) => el.textContent,
    );
    expect(visibleNames).toEqual(['@canalbr']);

    // Remove filtered blocked channel
    (document.querySelector('.oey-remove-btn') as HTMLButtonElement).click();
    await flushMicrotasks();
    expect(blockedTab.textContent).toBe('Bloqueados (1)');
    expect(document.querySelector('.oey-empty')?.textContent).toBe('Nenhum canal encontrado.');

    // Clear search and switch to allowed tab
    searchInput.value = '';
    searchInput.dispatchEvent(new Event('input'));
    allowedTab.click();
    visibleNames = Array.from(document.querySelectorAll('.oey-channel-name')).map(
      (el) => el.textContent,
    );
    expect(visibleNames).toEqual(['@techenglish']);

    (document.querySelector('.oey-remove-btn') as HTMLButtonElement).click();
    await flushMicrotasks();
    expect(allowedTab.textContent).toBe('Permitidos (0)');
    expect(document.querySelector('.oey-empty')?.textContent).toBe('Nenhum canal nesta lista.');

    // Switch to learned tab and remove learned channel
    learnedTab.click();
    visibleNames = Array.from(document.querySelectorAll('.oey-channel-name')).map(
      (el) => el.textContent,
    );
    expect(visibleNames).toEqual(['@learneddev']);

    (document.querySelector('.oey-remove-btn') as HTMLButtonElement).click();
    await flushMicrotasks();
    expect(learnedTab.textContent).toBe('Aprendidos EN (0)');

    const reloaded = new LocalStore(backend, { flushDelayMs: 0 });
    await reloaded.load();
    expect(reloaded.getSettings().blockedChannelIds).toEqual(['@outrocanal']);
    expect(reloaded.getSettings().allowedChannelIds).toEqual([]);
    expect(reloaded.getLearnedEnglishChannels()).toEqual([]);
  });

  it('clears video cache, topic cache, and metrics via maintenance actions', async () => {
    const fixedNow = new Date(2026, 4, 20, 12, 0, 0).getTime();
    const { backend } = createMemoryBackend();
    const store = new LocalStore(backend, { flushDelayMs: 0 });
    await store.load();
    await store.setCachedClassification(
      'd56mG7DezGs',
      {
        language: 'english',
        rawCode: 'en',
        source: 'audio_track_original',
        isReliableAudioSignal: true,
      },
      fixedNow,
    );
    await store.setTopicCandidates(
      'typescript',
      [
        {
          videoId: 'd56mG7DezGs',
          title: 'TypeScript Tips',
          channelName: 'Dev',
          channelUrl: '/@dev',
          channelKeys: ['@dev'],
          avatarUrl: null,
          durationText: '10:00',
          viewsText: '10K views',
          publishedText: '1 day ago',
        },
      ],
      fixedNow,
    );
    await store.recordHomeVideoMetric('d56mG7DezGs', 'english', fixedNow);

    await initPopup(document, store, () => fixedNow);

    const stats = document.querySelector('.oey-cache-stats') as HTMLElement;
    const feedback = document.querySelector('.oey-feedback') as HTMLElement;
    expect(stats.textContent).toBe('1 vídeos • 1 tópicos em cache');
    expect(document.querySelector('.oey-immersion-percent')?.textContent).toBe('100%');

    (
      document.querySelector('button[data-action="clear-video-cache"]') as HTMLButtonElement
    ).click();
    await flushMicrotasks();
    expect(stats.textContent).toBe('0 vídeos • 1 tópicos em cache');
    expect(feedback.textContent).toBe('Cache de vídeos limpo.');

    (
      document.querySelector('button[data-action="clear-topic-cache"]') as HTMLButtonElement
    ).click();
    await flushMicrotasks();
    expect(stats.textContent).toBe('0 vídeos • 0 tópicos em cache');
    expect(feedback.textContent).toBe('Cache de tópicos limpo.');

    (document.querySelector('button[data-action="clear-metrics"]') as HTMLButtonElement).click();
    await flushMicrotasks();
    expect(document.querySelector('.oey-immersion-percent')?.textContent).toBe('—');
    expect(feedback.textContent).toBe('Métricas zeradas.');

    const reloaded = new LocalStore(backend, { flushDelayMs: 0 });
    await reloaded.load();
    expect(reloaded.getCacheStats()).toEqual({ videoCount: 0, topicCount: 0 });
    expect(reloaded.getMetricsState().days).toEqual([]);
  });
});
