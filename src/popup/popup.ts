import { parseAndValidateBackup, serializeBackup } from '../core/backup';
import { normalizeChannelKey } from '../core/language';
import { computeImmersionSummary, toLocalDateKey } from '../core/metrics';
import type { FilterPolicy } from '../core/types';
import { LocalStore } from '../storage/local-store';

type ChannelTab = 'blocked' | 'allowed' | 'learned';
type BooleanSettingKey =
  | 'enabled'
  | 'enableInlineReplacements'
  | 'showInlineDismissButton'
  | 'forceOriginalEnglishAudio'
  | 'autoSkipNonEnglishShorts';

export interface PopupInitOptions {
  onExportDownload?: (filename: string, json: string) => void;
}

const TOGGLE_ITEMS: ReadonlyArray<{ key: BooleanSettingKey; label: string }> = [
  { key: 'enabled', label: 'Filtro ativo' },
  { key: 'enableInlineReplacements', label: 'Substituições inline em inglês' },
  { key: 'showInlineDismissButton', label: 'Botão × para dispensar substitutos' },
  { key: 'forceOriginalEnglishAudio', label: 'Forçar áudio original (anti auto-dub)' },
  { key: 'autoSkipNonEnglishShorts', label: 'Pular Shorts não-inglês automaticamente' },
];

const TAB_ITEMS: ReadonlyArray<{ id: ChannelTab; label: string }> = [
  { id: 'blocked', label: 'Bloqueados' },
  { id: 'allowed', label: 'Permitidos' },
  { id: 'learned', label: 'Aprendidos EN' },
];

function createEl<K extends keyof HTMLElementTagNameMap>(
  doc: Document,
  tag: K,
  className?: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const el = doc.createElement(tag);
  if (className) {
    el.className = className;
  }
  if (text !== undefined) {
    el.textContent = text;
  }
  return el;
}

export async function initPopup(
  doc: Document,
  store: LocalStore,
  nowMs: () => number = () => Date.now(),
  options?: PopupInitOptions,
): Promise<void> {
  const root = doc.getElementById('oey-popup-root');
  if (!root) {
    return;
  }

  await store.load();

  let activeTab: ChannelTab = 'blocked';
  let searchQuery = '';
  let channelFeedbackText = '';
  let channelFeedbackIsError = false;
  let feedbackText = '';
  let feedbackIsError = false;

  root.replaceChildren();

  // Header
  const header = createEl(doc, 'header', 'oey-header');
  const title = createEl(doc, 'h1', 'oey-title', 'Only English YouTube');
  const statusPill = createEl(doc, 'span', 'oey-status-pill');
  header.append(title, statusPill);

  // Immersion Convergence Card
  const immersionCard = createEl(doc, 'section', 'oey-card');
  const immersionLabel = createEl(doc, 'h2', 'oey-card-label', 'Imersão na Home');
  const immersionHeadline = createEl(doc, 'div', 'oey-immersion-headline');
  const immersionPercent = createEl(doc, 'div', 'oey-immersion-percent');
  const immersionSub = createEl(doc, 'div', 'oey-immersion-sub');
  immersionHeadline.append(immersionPercent, immersionSub);

  const progressTrack = createEl(doc, 'div', 'oey-progress-track');
  const progressFill = createEl(doc, 'div', 'oey-progress-fill');
  progressTrack.append(progressFill);

  const immersionMeta = createEl(doc, 'div', 'oey-immersion-meta');
  const last7Text = createEl(doc, 'span');
  const trendBadge = createEl(doc, 'span', 'oey-trend-badge');
  immersionMeta.append(last7Text, trendBadge);

  const chart = createEl(doc, 'div', 'oey-chart');
  immersionCard.append(immersionLabel, immersionHeadline, progressTrack, immersionMeta, chart);

  // Toggles Card
  const togglesCard = createEl(doc, 'section', 'oey-card');
  const togglesList = createEl(doc, 'div', 'oey-toggle-list');
  const toggleInputs = new Map<BooleanSettingKey, HTMLInputElement>();

  for (const item of TOGGLE_ITEMS) {
    const row = createEl(doc, 'label', 'oey-toggle-row');
    const labelText = createEl(doc, 'span', 'oey-toggle-label', item.label);
    const switchWrap = createEl(doc, 'span', 'oey-switch');
    const input = createEl(doc, 'input', 'oey-switch-input');
    input.type = 'checkbox';
    input.dataset.setting = item.key;
    const track = createEl(doc, 'span', 'oey-switch-track');
    switchWrap.append(input, track);
    row.append(labelText, switchWrap);
    togglesList.append(row);
    toggleInputs.set(item.key, input);

    input.addEventListener('change', () => {
      const checked = input.checked;
      const next: FilterPolicy = {
        ...store.getSettings(),
        [item.key]: checked,
      };
      void store.saveSettings(next).then(() => {
        renderHeader();
        renderToggles();
      });
    });
  }
  togglesCard.append(togglesList);

  // Channels Management Card
  const channelsCard = createEl(doc, 'section', 'oey-card');
  const channelsLabel = createEl(doc, 'h2', 'oey-card-label', 'Canais');
  const tabsBar = createEl(doc, 'div', 'oey-tabs');
  const tabButtons = new Map<ChannelTab, HTMLButtonElement>();

  for (const tab of TAB_ITEMS) {
    const btn = createEl(doc, 'button', 'oey-tab');
    btn.type = 'button';
    btn.dataset.tab = tab.id;
    btn.addEventListener('click', () => {
      activeTab = tab.id;
      channelFeedbackText = '';
      channelFeedbackIsError = false;
      renderChannels();
    });
    tabsBar.append(btn);
    tabButtons.set(tab.id, btn);
  }

  const addRow = createEl(doc, 'div', 'oey-add-row');
  const addInput = createEl(doc, 'input', 'oey-add-input');
  addInput.type = 'text';
  addInput.placeholder = 'Adicionar @canal ou URL...';
  const addBtn = createEl(doc, 'button', 'oey-add-btn', '+ Adicionar');
  addBtn.type = 'button';

  const submitAddChannel = (): void => {
    if (activeTab === 'learned') {
      return;
    }
    const normalized = normalizeChannelKey(addInput.value);
    if (!normalized) {
      channelFeedbackText = 'Informe um @handle, URL ou ID de canal válido.';
      channelFeedbackIsError = true;
      renderChannelFeedback();
      return;
    }
    const targetTab = activeTab;
    const addPromise =
      targetTab === 'blocked'
        ? store.addBlockedChannels([normalized])
        : store.addAllowedChannels([normalized]);

    void addPromise.then(() => {
      addInput.value = '';
      channelFeedbackText = `Canal ${normalized} adicionado.`;
      channelFeedbackIsError = false;
      renderChannels();
    });
  };

  addBtn.addEventListener('click', submitAddChannel);
  addInput.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      submitAddChannel();
    }
  });
  addRow.append(addInput, addBtn);

  const channelFeedbackEl = createEl(doc, 'div', 'oey-channel-feedback');
  channelFeedbackEl.setAttribute('role', 'status');
  channelFeedbackEl.hidden = true;

  const searchInput = createEl(doc, 'input', 'oey-search');
  searchInput.type = 'search';
  searchInput.placeholder = 'Filtrar canal...';
  searchInput.addEventListener('input', () => {
    searchQuery = searchInput.value;
    renderChannelList();
  });

  const channelList = createEl(doc, 'ul', 'oey-channel-list');
  channelsCard.append(channelsLabel, tabsBar, addRow, channelFeedbackEl, searchInput, channelList);

  // Maintenance Card
  const maintenanceCard = createEl(doc, 'section', 'oey-card');
  const maintenanceLabel = createEl(doc, 'h2', 'oey-card-label', 'Manutenção');
  const cacheStatsText = createEl(doc, 'div', 'oey-cache-stats');
  const actionGrid = createEl(doc, 'div', 'oey-action-grid');

  const clearVideosBtn = createEl(doc, 'button', 'oey-action-btn', 'Limpar cache vídeos');
  clearVideosBtn.type = 'button';
  clearVideosBtn.dataset.action = 'clear-video-cache';
  clearVideosBtn.addEventListener('click', () => {
    void store.clearVideoCache().then(() => {
      feedbackText = 'Cache de vídeos limpo.';
      feedbackIsError = false;
      renderMaintenance();
    });
  });

  const clearTopicsBtn = createEl(doc, 'button', 'oey-action-btn', 'Limpar cache tópicos');
  clearTopicsBtn.type = 'button';
  clearTopicsBtn.dataset.action = 'clear-topic-cache';
  clearTopicsBtn.addEventListener('click', () => {
    void store.clearTopicCache().then(() => {
      feedbackText = 'Cache de tópicos limpo.';
      feedbackIsError = false;
      renderMaintenance();
    });
  });

  const clearMetricsBtn = createEl(
    doc,
    'button',
    'oey-action-btn oey-action-btn--danger',
    'Zerar métricas',
  );
  clearMetricsBtn.type = 'button';
  clearMetricsBtn.dataset.action = 'clear-metrics';
  clearMetricsBtn.addEventListener('click', () => {
    void store.clearMetrics().then(() => {
      feedbackText = 'Métricas zeradas.';
      feedbackIsError = false;
      renderImmersion();
      renderMaintenance();
    });
  });

  actionGrid.append(clearVideosBtn, clearTopicsBtn, clearMetricsBtn);

  const backupGrid = createEl(doc, 'div', 'oey-backup-grid');

  const exportBackupBtn = createEl(doc, 'button', 'oey-action-btn', 'Exportar JSON');
  exportBackupBtn.type = 'button';
  exportBackupBtn.dataset.action = 'export-backup';
  exportBackupBtn.addEventListener('click', () => {
    const now = nowMs();
    const json = serializeBackup(store.exportBackup(now));
    const filename = `only-english-ytb-backup-${toLocalDateKey(now)}.json`;
    if (options?.onExportDownload) {
      options.onExportDownload(filename, json);
    } else {
      const blob = new Blob([json], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const link = doc.createElement('a');
      link.href = url;
      link.download = filename;
      link.hidden = true;
      doc.body.append(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    }
    feedbackText = 'Backup exportado.';
    feedbackIsError = false;
    renderMaintenance();
  });

  const importBackupBtn = createEl(doc, 'button', 'oey-action-btn', 'Importar JSON');
  importBackupBtn.type = 'button';
  importBackupBtn.dataset.action = 'import-backup';

  const importFileInput = createEl(doc, 'input');
  importFileInput.type = 'file';
  importFileInput.accept = 'application/json,.json';
  importFileInput.dataset.role = 'import-file';
  importFileInput.hidden = true;

  importBackupBtn.addEventListener('click', () => {
    importFileInput.click();
  });

  importFileInput.addEventListener('change', () => {
    const file = importFileInput.files?.[0];
    if (!file) {
      return;
    }
    void (async () => {
      try {
        const raw = await file.text();
        const result = parseAndValidateBackup(raw);
        if (!result.ok) {
          feedbackText = result.error;
          feedbackIsError = true;
          renderMaintenance();
          return;
        }
        await store.importBackup(result.data);
        feedbackText = 'Backup importado com sucesso.';
        feedbackIsError = false;
        renderHeader();
        renderImmersion();
        renderToggles();
        renderChannels();
        renderMaintenance();
      } catch {
        feedbackText = 'Falha ao ler o arquivo de backup.';
        feedbackIsError = true;
        renderMaintenance();
      } finally {
        importFileInput.value = '';
      }
    })();
  });

  backupGrid.append(exportBackupBtn, importBackupBtn);

  const feedbackEl = createEl(doc, 'div', 'oey-feedback');
  feedbackEl.setAttribute('role', 'status');
  maintenanceCard.append(
    maintenanceLabel,
    cacheStatsText,
    actionGrid,
    backupGrid,
    importFileInput,
    feedbackEl,
  );

  root.append(header, immersionCard, togglesCard, channelsCard, maintenanceCard);

  function renderHeader(): void {
    const enabled = store.getSettings().enabled;
    statusPill.textContent = enabled ? 'Ativo' : 'Pausado';
    statusPill.dataset.status = enabled ? 'active' : 'paused';
    statusPill.className = enabled
      ? 'oey-status-pill oey-status-pill--active'
      : 'oey-status-pill oey-status-pill--paused';
  }

  function renderImmersion(): void {
    const summary = computeImmersionSummary(store.getMetricsState(), nowMs());

    if (summary.today.total > 0 && summary.today.englishPercent !== null) {
      immersionPercent.textContent = `${summary.today.englishPercent}%`;
      immersionSub.textContent = `${summary.today.englishCount} EN • ${summary.today.nonEnglishCount} filtrados hoje`;
      progressFill.style.width = `${summary.today.englishPercent}%`;
    } else {
      immersionPercent.textContent = '—';
      immersionSub.textContent = 'Abra a Home do YouTube para medir';
      progressFill.style.width = '0%';
    }

    last7Text.textContent =
      summary.last7Days.englishPercent !== null
        ? `Últimos 7 dias: ${summary.last7Days.englishPercent}%`
        : 'Últimos 7 dias: —';

    if (summary.trendDeltaPercent !== null) {
      const delta = summary.trendDeltaPercent;
      const prefix = delta > 0 ? '+' : '';
      trendBadge.textContent = `${prefix}${delta} pp`;
      trendBadge.title = 'Comparado aos 7 dias anteriores';
      trendBadge.hidden = false;
      trendBadge.className =
        delta > 0
          ? 'oey-trend-badge oey-trend-badge--up'
          : delta < 0
            ? 'oey-trend-badge oey-trend-badge--down'
            : 'oey-trend-badge';
    } else {
      trendBadge.textContent = '';
      trendBadge.hidden = true;
      trendBadge.className = 'oey-trend-badge';
    }

    chart.replaceChildren();
    for (const point of summary.dailySeries) {
      const slot = createEl(doc, 'div', 'oey-chart-slot');
      slot.dataset.date = point.date;
      const bar = createEl(doc, 'div', 'oey-chart-bar');

      if (point.total > 0 && point.englishPercent !== null) {
        slot.title = `${point.date}: ${point.englishPercent}% (${point.englishCount}/${point.total})`;
        slot.dataset.percent = String(point.englishPercent);
        if (point.englishPercent >= 70) {
          slot.classList.add('oey-chart-slot--high');
        }
        bar.style.height = `${Math.max(8, point.englishPercent)}%`;
      } else {
        slot.title = `${point.date}: sem dados`;
        slot.classList.add('oey-chart-slot--empty');
        bar.style.height = '0%';
      }

      slot.append(bar);
      chart.append(slot);
    }
  }

  function renderToggles(): void {
    const settings = store.getSettings();
    for (const item of TOGGLE_ITEMS) {
      const input = toggleInputs.get(item.key);
      if (input) {
        input.checked = settings[item.key];
      }
    }
  }

  function getChannelItems(tab: ChannelTab): readonly string[] {
    const settings = store.getSettings();
    if (tab === 'blocked') {
      return settings.blockedChannelIds;
    }
    if (tab === 'allowed') {
      return settings.allowedChannelIds;
    }
    return store.getLearnedEnglishChannels();
  }

  function renderChannelFeedback(): void {
    channelFeedbackEl.textContent = channelFeedbackText;
    channelFeedbackEl.hidden = activeTab === 'learned' || channelFeedbackText.length === 0;
    channelFeedbackEl.className = channelFeedbackIsError
      ? 'oey-channel-feedback oey-channel-feedback--error'
      : 'oey-channel-feedback';
  }

  function renderChannels(): void {
    const settings = store.getSettings();
    const counts: Record<ChannelTab, number> = {
      blocked: settings.blockedChannelIds.length,
      allowed: settings.allowedChannelIds.length,
      learned: store.getLearnedEnglishChannels().length,
    };

    for (const tab of TAB_ITEMS) {
      const btn = tabButtons.get(tab.id);
      if (!btn) {
        continue;
      }
      btn.textContent = `${tab.label} (${counts[tab.id]})`;
      btn.className = tab.id === activeTab ? 'oey-tab oey-tab--active' : 'oey-tab';
      btn.setAttribute('aria-pressed', String(tab.id === activeTab));
    }

    addRow.hidden = activeTab === 'learned';
    renderChannelFeedback();
    renderChannelList();
  }

  function renderChannelList(): void {
    const query = searchQuery.trim().toLowerCase();
    const items = getChannelItems(activeTab).filter((ch) =>
      query.length === 0 ? true : ch.toLowerCase().includes(query),
    );

    channelList.replaceChildren();

    if (items.length === 0) {
      const empty = createEl(
        doc,
        'li',
        'oey-empty',
        query.length > 0 ? 'Nenhum canal encontrado.' : 'Nenhum canal nesta lista.',
      );
      channelList.append(empty);
      return;
    }

    const tabForRemoval = activeTab;
    for (const channelKey of items) {
      const li = createEl(doc, 'li', 'oey-channel-item');
      const name = createEl(doc, 'span', 'oey-channel-name', channelKey);
      name.title = channelKey;

      const actions = createEl(doc, 'div', 'oey-channel-actions');

      if (tabForRemoval === 'blocked') {
        const allowBtn = createEl(doc, 'button', 'oey-allow-btn', 'Permitir');
        allowBtn.type = 'button';
        allowBtn.dataset.action = 'allow-channel';
        allowBtn.addEventListener('click', () => {
          void store.addAllowedChannels([channelKey]).then(() => {
            renderChannels();
          });
        });
        actions.append(allowBtn);
      }

      const removeBtn = createEl(doc, 'button', 'oey-remove-btn', 'Remover');
      removeBtn.type = 'button';
      removeBtn.addEventListener('click', () => {
        const removePromise =
          tabForRemoval === 'blocked'
            ? store.removeBlockedChannel(channelKey)
            : tabForRemoval === 'allowed'
              ? store.removeAllowedChannel(channelKey)
              : store.removeLearnedEnglishChannel(channelKey);

        void removePromise.then(() => {
          renderChannels();
        });
      });

      actions.append(removeBtn);
      li.append(name, actions);
      channelList.append(li);
    }
  }

  function renderMaintenance(): void {
    const { videoCount, topicCount } = store.getCacheStats();
    cacheStatsText.textContent = `${videoCount} vídeos • ${topicCount} tópicos em cache`;
    feedbackEl.textContent = feedbackText;
    feedbackEl.className = feedbackIsError
      ? 'oey-feedback oey-feedback--error'
      : 'oey-feedback';
  }

  renderHeader();
  renderImmersion();
  renderToggles();
  renderChannels();
  renderMaintenance();
}

function autoBootstrap(): void {
  if (typeof document === 'undefined') {
    return;
  }
  const start = (): void => {
    const root = document.getElementById('oey-popup-root');
    if (!root || root.dataset.autoInit === 'false') {
      return;
    }
    const store = new LocalStore();
    void initPopup(document, store);
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start, { once: true });
  } else {
    start();
  }
}

autoBootstrap();
