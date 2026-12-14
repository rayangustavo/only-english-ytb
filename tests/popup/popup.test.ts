// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from 'vitest';
import { COOLING_OFF_MS, WRONG_ANSWER_PENALTY_MS } from '../../src/core/discipline';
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

  it('persists auxiliary toggle changes without exposing a direct disable switch', async () => {
    const { backend } = createMemoryBackend();
    const store = new LocalStore(backend, { flushDelayMs: 0 });

    await initPopup(document, store);

    const statusPill = document.querySelector('.oey-status-pill') as HTMLElement;
    expect(statusPill.textContent).toBe('Ativo');
    expect(document.querySelector('input[data-setting="enabled"]')).toBeNull();

    const inlineToggle = document.querySelector(
      'input[data-setting="enableInlineReplacements"]',
    ) as HTMLInputElement;
    const audioToggle = document.querySelector(
      'input[data-setting="forceOriginalEnglishAudio"]',
    ) as HTMLInputElement;
    const shortsToggle = document.querySelector(
      'input[data-setting="autoSkipNonEnglishShorts"]',
    ) as HTMLInputElement;

    expect(inlineToggle.checked).toBe(true);
    expect(audioToggle.checked).toBe(true);
    expect(shortsToggle.checked).toBe(false);

    inlineToggle.checked = false;
    inlineToggle.dispatchEvent(new Event('change'));
    await flushMicrotasks();

    audioToggle.checked = false;
    audioToggle.dispatchEvent(new Event('change'));
    await flushMicrotasks();

    shortsToggle.checked = true;
    shortsToggle.dispatchEvent(new Event('change'));
    await flushMicrotasks();

    const reloaded = new LocalStore(backend, { flushDelayMs: 0 });
    await reloaded.load();
    expect(reloaded.getSettings().enabled).toBe(true);
    expect(reloaded.getSettings().enableInlineReplacements).toBe(false);
    expect(reloaded.getSettings().forceOriginalEnglishAudio).toBe(false);
    expect(reloaded.getSettings().autoSkipNonEnglishShorts).toBe(true);
  });

  it('enforces Discipline Mode challenge, retry penalty, anti-reroll persistence, cooling-off, and temporary pause', async () => {
    let now = 1_700_000_000_000;
    const { backend } = createMemoryBackend();
    const store = new LocalStore(backend, { flushDelayMs: 0 });

    await initPopup(document, store, () => now, { rng: () => 0.1 });

    expect(document.querySelector('.oey-status-pill')?.textContent).toBe('Ativo');
    expect((document.querySelector('.oey-discipline-card') as HTMLElement).dataset.phase).toBe(
      'locked',
    );

    // Start challenge -> Step 1/2 (conceptual multiple choice)
    (document.querySelector('button[data-action="start-unlock"]') as HTMLButtonElement).click();
    await flushMicrotasks();

    expect((document.querySelector('.oey-discipline-card') as HTMLElement).dataset.phase).toBe(
      'challenging',
    );
    const step1 = store.getUnlockState().activeChallenge!;
    expect(step1.kind).toBe('choice');
    const step1Id = step1.id;

    // Wrong option triggers 45s retry block
    const wrongIdx = step1.expectedAnswer === '0' ? '1' : '0';
    (
      document.querySelector(`button[data-option-index="${wrongIdx}"]`) as HTMLButtonElement
    ).click();
    (document.querySelector('button[data-action="submit-answer"]') as HTMLButtonElement).click();
    await flushMicrotasks();

    expect(
      (document.querySelector('button[data-action="submit-answer"]') as HTMLButtonElement).disabled,
    ).toBe(true);
    expect(document.querySelector('.oey-discipline-feedback')?.textContent).toContain('45s');

    // Reopening the popup keeps the exact same challenge (no reroll)
    mountRoot();
    const reopenedStore = new LocalStore(backend, { flushDelayMs: 0 });
    await initPopup(document, reopenedStore, () => now, { rng: () => 0.9 });
    expect(reopenedStore.getUnlockState().activeChallenge?.id).toBe(step1Id);

    // Advance past retry penalty and answer Step 1 correctly
    now += WRONG_ANSWER_PENALTY_MS + 1000;
    mountRoot();
    const store2 = new LocalStore(backend, { flushDelayMs: 0 });
    await initPopup(document, store2, () => now, { rng: () => 0.2 });

    (
      document.querySelector(
        `button[data-option-index="${step1.expectedAnswer}"]`,
      ) as HTMLButtonElement
    ).click();
    (document.querySelector('button[data-action="submit-answer"]') as HTMLButtonElement).click();
    await flushMicrotasks();

    // Now on Step 2/2
    const step2 = store2.getUnlockState().activeChallenge!;
    expect(store2.getUnlockState().stepIndex).toBe(1);
    if (step2.kind === 'choice') {
      (
        document.querySelector(
          `button[data-option-index="${step2.expectedAnswer}"]`,
        ) as HTMLButtonElement
      ).click();
    } else {
      const input = document.querySelector(
        'input[data-role="challenge-numeric-input"]',
      ) as HTMLInputElement;
      input.value = step2.expectedAnswer;
    }
    (document.querySelector('button[data-action="submit-answer"]') as HTMLButtonElement).click();
    await flushMicrotasks();

    // Cooling-off started -> filter remains active
    expect((document.querySelector('.oey-discipline-card') as HTMLElement).dataset.phase).toBe(
      'cooling_off',
    );
    expect(document.querySelector('.oey-status-pill')?.textContent).toBe('Ativo');
    expect(document.querySelector('[data-role="discipline-countdown"]')?.textContent).toBe('08:00');

    // Advance past 8 min cooling-off -> ready_to_confirm
    now += COOLING_OFF_MS + 1000;
    mountRoot();
    const store3 = new LocalStore(backend, { flushDelayMs: 0 });
    await initPopup(document, store3, () => now);

    expect((document.querySelector('.oey-discipline-card') as HTMLElement).dataset.phase).toBe(
      'ready_to_confirm',
    );
    expect(document.querySelector('.oey-status-pill')?.textContent).toBe('Ativo');

    // Confirm temporary 30-min pause
    (document.querySelector('button[data-action="confirm-pause"]') as HTMLButtonElement).click();
    await flushMicrotasks();

    expect((document.querySelector('.oey-discipline-card') as HTMLElement).dataset.phase).toBe(
      'temp_paused',
    );
    expect(document.querySelector('.oey-status-pill')?.textContent).toBe('Pausado');
    expect(document.querySelector('[data-role="discipline-countdown"]')?.textContent).toBe('30:00');

    // 1-click relock immediately restores active state
    (document.querySelector('button[data-action="relock-now"]') as HTMLButtonElement).click();
    await flushMicrotasks();

    expect((document.querySelector('.oey-discipline-card') as HTMLElement).dataset.phase).toBe(
      'locked',
    );
    expect(document.querySelector('.oey-status-pill')?.textContent).toBe('Ativo');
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
    expect(learnedTab.textContent).toBe('Inglês (1)');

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
    expect(learnedTab.textContent).toBe('Inglês (0)');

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

  it('adds channels manually on blocked and allowed tabs and hides add row on learned tab', async () => {
    const { backend } = createMemoryBackend();
    const store = new LocalStore(backend, { flushDelayMs: 0 });

    await initPopup(document, store);

    const blockedTab = document.querySelector('button[data-tab="blocked"]') as HTMLButtonElement;
    const allowedTab = document.querySelector('button[data-tab="allowed"]') as HTMLButtonElement;
    const learnedTab = document.querySelector('button[data-tab="learned"]') as HTMLButtonElement;
    const addRow = document.querySelector('.oey-add-row') as HTMLElement;
    const addInput = document.querySelector('.oey-add-input') as HTMLInputElement;
    const addBtn = document.querySelector('.oey-add-btn') as HTMLButtonElement;
    const channelFeedback = document.querySelector('.oey-channel-feedback') as HTMLElement;

    expect(addRow.hidden).toBe(false);

    // Invalid empty input shows error feedback
    addInput.value = '   ';
    addBtn.click();
    expect(channelFeedback.hidden).toBe(false);
    expect(channelFeedback.textContent).toBe('Informe um @handle, URL ou ID de canal válido.');

    // Add full YouTube URL on blocked tab via click
    addInput.value = 'https://www.youtube.com/@CanalPT/videos?sub=1';
    addBtn.click();
    await flushMicrotasks();
    expect(addInput.value).toBe('');
    expect(blockedTab.textContent).toBe('Bloqueados (1)');
    expect(channelFeedback.textContent).toBe('Canal @canalpt adicionado.');

    // Switch to allowed tab and add via Enter key
    allowedTab.click();
    expect(addRow.hidden).toBe(false);
    addInput.value = 'https://www.youtube.com/channel/UC1234567890';
    addInput.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    await flushMicrotasks();
    expect(addInput.value).toBe('');
    expect(allowedTab.textContent).toBe('Permitidos (1)');
    expect(channelFeedback.textContent).toBe('Canal UC1234567890 adicionado.');

    // Learned tab hides manual add row
    learnedTab.click();
    expect(addRow.hidden).toBe(true);

    const reloaded = new LocalStore(backend, { flushDelayMs: 0 });
    await reloaded.load();
    expect(reloaded.getSettings().blockedChannelIds).toEqual(['@canalpt']);
    expect(reloaded.getSettings().allowedChannelIds).toEqual(['UC1234567890']);
  });

  it('moves a blocked channel directly to allowed when clicking Permitir', async () => {
    const { backend } = createMemoryBackend();
    const store = new LocalStore(backend, { flushDelayMs: 0 });
    await store.load();
    await store.addBlockedChannels(['@Fireship']);

    await initPopup(document, store);

    const blockedTab = document.querySelector('button[data-tab="blocked"]') as HTMLButtonElement;
    const allowedTab = document.querySelector('button[data-tab="allowed"]') as HTMLButtonElement;
    const allowBtn = document.querySelector(
      'button[data-action="allow-channel"]',
    ) as HTMLButtonElement;

    expect(allowBtn).not.toBeNull();
    expect(allowBtn.textContent).toBe('Permitir');

    allowBtn.click();
    await flushMicrotasks();

    expect(blockedTab.textContent).toBe('Bloqueados (0)');
    expect(allowedTab.textContent).toBe('Permitidos (1)');

    allowedTab.click();
    expect(document.querySelector('button[data-action="allow-channel"]')).toBeNull();
    expect(document.querySelector('.oey-channel-name')?.textContent).toBe('@fireship');

    const reloaded = new LocalStore(backend, { flushDelayMs: 0 });
    await reloaded.load();
    expect(reloaded.getSettings().blockedChannelIds).toEqual([]);
    expect(reloaded.getSettings().allowedChannelIds).toEqual(['@fireship']);
  });

  it('exports backup JSON, imports valid backup JSON, and rejects invalid backup JSON', async () => {
    const fixedNow = new Date(2026, 4, 20, 12, 0, 0).getTime();
    const { backend: sourceBackend } = createMemoryBackend();
    const sourceStore = new LocalStore(sourceBackend, { flushDelayMs: 0 });
    await sourceStore.load();
    await sourceStore.saveSettings({
      ...sourceStore.getSettings(),
      enabled: false,
      autoSkipNonEnglishShorts: true,
      allowedChannelIds: ['@veritasium'],
      blockedChannelIds: ['@canalbr'],
    });
    await sourceStore.recordConfirmedEnglishForChannels(['@3blue1brown'], 'aaaaaaaaaaa');
    await sourceStore.recordConfirmedEnglishForChannels(['@3blue1brown'], 'bbbbbbbbbbb');
    await sourceStore.recordHomeVideoMetric('ccccccccccc', 'english', fixedNow);

    let exportedFilename = '';
    let exportedJson = '';
    await initPopup(document, sourceStore, () => fixedNow, {
      onExportDownload(filename, json) {
        exportedFilename = filename;
        exportedJson = json;
      },
    });

    (
      document.querySelector('button[data-action="export-backup"]') as HTMLButtonElement
    ).click();

    expect(exportedFilename).toBe('only-english-ytb-backup-2026-05-20.json');
    expect(exportedJson).toContain('"format": "only-english-ytb-backup"');
    expect(document.querySelector('.oey-feedback')?.textContent).toBe('Backup exportado.');

    // Mount fresh popup with empty target store to test import
    mountRoot();
    const { backend: targetBackend } = createMemoryBackend();
    const targetStore = new LocalStore(targetBackend, { flushDelayMs: 0 });
    await initPopup(document, targetStore, () => fixedNow);

    const fileInput = document.querySelector(
      'input[data-role="import-file"]',
    ) as HTMLInputElement;
    const feedback = document.querySelector('.oey-feedback') as HTMLElement;

    // Invalid JSON is rejected with feedback error
    const badFile = new File(['{not valid json'], 'bad.json', { type: 'application/json' });
    Object.defineProperty(fileInput, 'files', { value: [badFile], configurable: true });
    fileInput.dispatchEvent(new Event('change'));
    await flushMicrotasks();

    expect(feedback.textContent).toBe('JSON inválido.');
    expect(feedback.classList.contains('oey-feedback--error')).toBe(true);
    expect(targetStore.getSettings().allowedChannelIds).toEqual([]);

    // Valid backup JSON restores settings, learned channels, and metrics
    const validFile = new File([exportedJson], exportedFilename, { type: 'application/json' });
    Object.defineProperty(fileInput, 'files', { value: [validFile], configurable: true });
    fileInput.dispatchEvent(new Event('change'));
    await flushMicrotasks();

    expect(feedback.textContent).toBe('Backup importado com sucesso.');
    expect(feedback.classList.contains('oey-feedback--error')).toBe(false);
    // Backup import must never bypass Discipline Mode lock even if JSON had enabled: false.
    expect(document.querySelector('.oey-status-pill')?.textContent).toBe('Ativo');
    expect(
      (
        document.querySelector(
          'input[data-setting="autoSkipNonEnglishShorts"]',
        ) as HTMLInputElement
      ).checked,
    ).toBe(true);
    expect(document.querySelector('.oey-immersion-percent')?.textContent).toBe('100%');
    expect(document.querySelector('button[data-tab="blocked"]')?.textContent).toBe('Bloqueados (1)');
    expect(document.querySelector('button[data-tab="allowed"]')?.textContent).toBe('Permitidos (1)');
    expect(document.querySelector('button[data-tab="learned"]')?.textContent).toBe(
      'Inglês (1)',
    );

    const reloaded = new LocalStore(targetBackend, { flushDelayMs: 0 });
    await reloaded.load();
    expect(reloaded.getSettings().enabled).toBe(true);
    expect(reloaded.getSettings().autoSkipNonEnglishShorts).toBe(true);
    expect(reloaded.getSettings().allowedChannelIds).toEqual(['@veritasium']);
    expect(reloaded.getSettings().blockedChannelIds).toEqual(['@canalbr']);
    expect(reloaded.getLearnedEnglishChannels()).toEqual(['@3blue1brown']);
    expect(reloaded.getMetricsState().days).toHaveLength(1);
  });
});
