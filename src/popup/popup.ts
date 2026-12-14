import { parseAndValidateBackup, serializeBackup } from '../core/backup';
import { CATEGORY_LABELS } from '../core/challenges';
import {
  CONFIRM_WINDOW_MS,
  cancelOrRelock,
  confirmTemporaryPause,
  getDisciplinePhase,
  isFilterEffectivelyEnabled,
  startUnlockChallenge,
  submitChallengeAnswer,
} from '../core/discipline';
import { normalizeChannelKey } from '../core/language';
import { computeImmersionSummary, toLocalDateKey } from '../core/metrics';
import type { DisciplinePhase, FilterPolicy } from '../core/types';
import { LocalStore } from '../storage/local-store';

type ChannelTab = 'blocked' | 'allowed' | 'learned';
type BooleanSettingKey =
  | 'enableInlineReplacements'
  | 'forceOriginalEnglishAudio'
  | 'autoSkipNonEnglishShorts';

export interface PopupInitOptions {
  onExportDownload?: (filename: string, json: string) => void;
  rng?: () => number;
}

const TOGGLE_ITEMS: ReadonlyArray<{ key: BooleanSettingKey; label: string }> = [
  { key: 'enableInlineReplacements', label: 'Inline English replacements' },
  { key: 'forceOriginalEnglishAudio', label: 'Force original audio (anti auto-dub)' },
  { key: 'autoSkipNonEnglishShorts', label: 'Auto-skip non-English Shorts' },
];

const OPTION_LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'] as const;

function formatCountdown(remainingMs: number): string {
  const totalSeconds = Math.max(0, Math.ceil(remainingMs / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

const TAB_ITEMS: ReadonlyArray<{ id: ChannelTab; label: string }> = [
  { id: 'blocked', label: 'Blocked' },
  { id: 'allowed', label: 'Allowed' },
  { id: 'learned', label: 'English' },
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
  let disciplineFeedbackText = '';
  let disciplineFeedbackIsError = false;
  let lastRenderedPhase: DisciplinePhase | null = null;
  let lastRenderedChallengeKey = '';
  let activeCountdownEl: HTMLElement | null = null;
  let activeSubmitBtn: HTMLButtonElement | null = null;
  let activeRetryHintEl: HTMLElement | null = null;
  const rng = options?.rng ?? Math.random;

  root.replaceChildren();

  // Header
  const header = createEl(doc, 'header', 'oey-header');
  const title = createEl(doc, 'h1', 'oey-title', 'Only English YouTube');
  const statusPill = createEl(doc, 'span', 'oey-status-pill');
  header.append(title, statusPill);

  // Immersion Convergence Card
  const immersionCard = createEl(doc, 'section', 'oey-card');
  const immersionLabel = createEl(doc, 'h2', 'oey-card-label', 'Home Immersion');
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

  // Discipline Mode Card
  const disciplineCard = createEl(doc, 'section', 'oey-card oey-discipline-card');
  const disciplineLabel = createEl(doc, 'h2', 'oey-card-label', 'Discipline Mode');
  const disciplineBody = createEl(doc, 'div', 'oey-discipline-body');
  disciplineCard.append(disciplineLabel, disciplineBody);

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
  const channelsLabel = createEl(doc, 'h2', 'oey-card-label', 'Channels');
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
  addInput.placeholder = 'Add @channel or URL...';
  const addBtn = createEl(doc, 'button', 'oey-add-btn', '+ Add');
  addBtn.type = 'button';

  const submitAddChannel = (): void => {
    if (activeTab === 'learned') {
      return;
    }
    const normalized = normalizeChannelKey(addInput.value);
    if (!normalized) {
      channelFeedbackText = 'Enter a valid @handle, URL, or channel ID.';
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
      channelFeedbackText = `Channel ${normalized} added.`;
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
  searchInput.placeholder = 'Filter channels...';
  searchInput.addEventListener('input', () => {
    searchQuery = searchInput.value;
    renderChannelList();
  });

  const channelList = createEl(doc, 'ul', 'oey-channel-list');
  channelsCard.append(channelsLabel, tabsBar, addRow, channelFeedbackEl, searchInput, channelList);

  // Maintenance Card
  const maintenanceCard = createEl(doc, 'section', 'oey-card');
  const maintenanceLabel = createEl(doc, 'h2', 'oey-card-label', 'Maintenance');
  const cacheStatsText = createEl(doc, 'div', 'oey-cache-stats');
  const actionGrid = createEl(doc, 'div', 'oey-action-grid');

  const clearVideosBtn = createEl(doc, 'button', 'oey-action-btn', 'Clear video cache');
  clearVideosBtn.type = 'button';
  clearVideosBtn.dataset.action = 'clear-video-cache';
  clearVideosBtn.addEventListener('click', () => {
    void store.clearVideoCache().then(() => {
      feedbackText = 'Video cache cleared.';
      feedbackIsError = false;
      renderMaintenance();
    });
  });

  const clearTopicsBtn = createEl(doc, 'button', 'oey-action-btn', 'Clear topic cache');
  clearTopicsBtn.type = 'button';
  clearTopicsBtn.dataset.action = 'clear-topic-cache';
  clearTopicsBtn.addEventListener('click', () => {
    void store.clearTopicCache().then(() => {
      feedbackText = 'Topic cache cleared.';
      feedbackIsError = false;
      renderMaintenance();
    });
  });

  const clearMetricsBtn = createEl(
    doc,
    'button',
    'oey-action-btn oey-action-btn--danger',
    'Reset metrics',
  );
  clearMetricsBtn.type = 'button';
  clearMetricsBtn.dataset.action = 'clear-metrics';
  clearMetricsBtn.addEventListener('click', () => {
    void store.clearMetrics().then(() => {
      feedbackText = 'Metrics reset.';
      feedbackIsError = false;
      renderImmersion();
      renderMaintenance();
    });
  });

  actionGrid.append(clearVideosBtn, clearTopicsBtn, clearMetricsBtn);

  const backupGrid = createEl(doc, 'div', 'oey-backup-grid');

  const exportBackupBtn = createEl(doc, 'button', 'oey-action-btn', 'Export JSON');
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
    feedbackText = 'Backup exported.';
    feedbackIsError = false;
    renderMaintenance();
  });

  const importBackupBtn = createEl(doc, 'button', 'oey-action-btn', 'Import JSON');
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
        feedbackText = 'Backup imported successfully.';
        feedbackIsError = false;
        renderHeader();
        renderImmersion();
        renderDiscipline(true);
        renderToggles();
        renderChannels();
        renderMaintenance();
      } catch {
        feedbackText = 'Failed to read backup file.';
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

  root.append(header, immersionCard, disciplineCard, togglesCard, channelsCard, maintenanceCard);

  function renderHeader(): void {
    const enabled = isFilterEffectivelyEnabled(store.getUnlockState(), nowMs());
    statusPill.textContent = enabled ? 'Active' : 'Paused';
    statusPill.dataset.status = enabled ? 'active' : 'paused';
    statusPill.className = enabled
      ? 'oey-status-pill oey-status-pill--active'
      : 'oey-status-pill oey-status-pill--paused';
  }

  function updateDisciplineClock(): void {
    const now = nowMs();
    const state = store.getUnlockState();
    const phase = getDisciplinePhase(state, now);

    if (phase !== lastRenderedPhase) {
      renderHeader();
      renderDiscipline(true);
      return;
    }

    if (phase === 'challenging') {
      const blockedRemaining =
        state.retryBlockedUntil !== null ? Math.max(0, state.retryBlockedUntil - now) : 0;
      const isBlocked = blockedRemaining > 0;
      if (activeSubmitBtn) {
        activeSubmitBtn.disabled = isBlocked;
        activeSubmitBtn.textContent = isBlocked
          ? `Wait ${Math.ceil(blockedRemaining / 1000)}s...`
          : 'Check answer';
      }
      if (activeRetryHintEl) {
        activeRetryHintEl.hidden = !isBlocked;
        activeRetryHintEl.textContent = isBlocked
          ? `Retry locked for ${Math.ceil(blockedRemaining / 1000)}s.`
          : '';
      }
      return;
    }

    if (phase === 'cooling_off' && activeCountdownEl && state.unlockReadyAt !== null) {
      activeCountdownEl.textContent = formatCountdown(state.unlockReadyAt - now);
      return;
    }

    if (phase === 'ready_to_confirm' && activeCountdownEl && state.unlockReadyAt !== null) {
      const expiresAt = state.unlockConfirmExpiresAt ?? state.unlockReadyAt + CONFIRM_WINDOW_MS;
      activeCountdownEl.textContent = `Confirmation window expires in ${formatCountdown(expiresAt - now)}`;
      return;
    }

    if (phase === 'temp_paused' && activeCountdownEl && state.pausedUntil !== null) {
      activeCountdownEl.textContent = formatCountdown(state.pausedUntil - now);
    }
  }

  function renderDiscipline(force = false): void {
    const now = nowMs();
    const state = store.getUnlockState();
    const phase = getDisciplinePhase(state, now);
    const challengeKey =
      phase === 'challenging' && state.activeChallenge
        ? `${phase}:${state.stepIndex}:${state.activeChallenge.id}:${state.failedAttempts}`
        : phase;

    if (!force && challengeKey === lastRenderedChallengeKey) {
      updateDisciplineClock();
      return;
    }

    lastRenderedPhase = phase;
    lastRenderedChallengeKey = challengeKey;
    activeCountdownEl = null;
    activeSubmitBtn = null;
    activeRetryHintEl = null;
    disciplineCard.dataset.phase = phase;
    disciplineBody.replaceChildren();

    if (phase === 'locked') {
      const desc = createEl(
        doc,
        'p',
        'oey-discipline-text',
        'Filter protected. To pause for 30 min, answer 2 advanced questions and wait 8 min.',
      );
      const startBtn = createEl(
        doc,
        'button',
        'oey-discipline-btn oey-discipline-btn--subtle',
        'Request temporary pause...',
      );
      startBtn.type = 'button';
      startBtn.dataset.action = 'start-unlock';
      startBtn.addEventListener('click', () => {
        disciplineFeedbackText = '';
        disciplineFeedbackIsError = false;
        const nextState = startUnlockChallenge(store.getUnlockState(), nowMs(), rng);
        void store.saveUnlockState(nextState).then(() => {
          renderHeader();
          renderDiscipline(true);
        });
      });
      disciplineBody.append(desc, startBtn);
      return;
    }

    if (phase === 'challenging' && state.activeChallenge) {
      const challenge = state.activeChallenge;

      const metaRow = createEl(doc, 'div', 'oey-challenge-meta');
      const stepBadge = createEl(
        doc,
        'span',
        'oey-challenge-badge',
        `Step ${state.stepIndex + 1}/${state.totalSteps}`,
      );
      const categoryBadge = createEl(
        doc,
        'span',
        'oey-challenge-category',
        CATEGORY_LABELS[challenge.category],
      );
      metaRow.append(stepBadge, categoryBadge);

      const promptBox = createEl(doc, 'div', 'oey-challenge-prompt', challenge.prompt);
      disciplineBody.append(metaRow, promptBox);

      let selectedOptionIndex: number | null = null;
      const optionsList = createEl(doc, 'div', 'oey-options-list');
      const optionButtons: HTMLButtonElement[] = [];

      challenge.options.forEach((optText, idx) => {
        const letter = OPTION_LETTERS[idx] ?? String(idx + 1);
        const optBtn = createEl(doc, 'button', 'oey-option-btn', `${letter}) ${optText}`);
        optBtn.type = 'button';
        optBtn.dataset.optionIndex = String(idx);
        optBtn.setAttribute('aria-pressed', 'false');
        optBtn.addEventListener('click', () => {
          selectedOptionIndex = idx;
          for (let i = 0; i < optionButtons.length; i++) {
            const btn = optionButtons[i]!;
            const isSelected = i === idx;
            btn.classList.toggle('oey-option-btn--selected', isSelected);
            btn.setAttribute('aria-pressed', String(isSelected));
          }
        });
        optionButtons.push(optBtn);
        optionsList.append(optBtn);
      });

      disciplineBody.append(optionsList);

      const submitBtn = createEl(
        doc,
        'button',
        'oey-discipline-btn oey-discipline-btn--primary',
        'Check answer',
      );
      submitBtn.type = 'button';
      submitBtn.dataset.action = 'submit-answer';
      activeSubmitBtn = submitBtn;

      const handleSubmit = (): void => {
        if (selectedOptionIndex === null) {
          disciplineFeedbackText = 'Select an option before checking.';
          disciplineFeedbackIsError = true;
          renderDiscipline(true);
          return;
        }

        const result = submitChallengeAnswer(
          store.getUnlockState(),
          String(selectedOptionIndex),
          nowMs(),
          rng,
        );
        if (result.status === 'retry_blocked') {
          disciplineFeedbackText = 'Wait for the penalty cooldown to finish before trying again.';
          disciplineFeedbackIsError = true;
          updateDisciplineClock();
          return;
        }
        if (result.status === 'wrong') {
          disciplineFeedbackText = 'Incorrect answer. Wait 45s to try again.';
          disciplineFeedbackIsError = true;
        } else if (result.status === 'rotated') {
          disciplineFeedbackText = '3 wrong attempts: new question generated. Wait 45s.';
          disciplineFeedbackIsError = true;
        } else if (result.status === 'step_passed') {
          disciplineFeedbackText = 'Step 1 complete! Solve Step 2.';
          disciplineFeedbackIsError = false;
        } else if (result.status === 'cooling_off_started') {
          disciplineFeedbackText = '';
          disciplineFeedbackIsError = false;
        }

        void store.saveUnlockState(result.nextState).then(() => {
          renderHeader();
          renderDiscipline(true);
        });
      };

      submitBtn.addEventListener('click', handleSubmit);

      const retryHintEl = createEl(doc, 'div', 'oey-discipline-retry');
      retryHintEl.hidden = true;
      activeRetryHintEl = retryHintEl;

      const feedbackNode = createEl(
        doc,
        'div',
        disciplineFeedbackIsError
          ? 'oey-discipline-feedback oey-discipline-feedback--error'
          : 'oey-discipline-feedback',
        disciplineFeedbackText,
      );
      feedbackNode.setAttribute('role', 'status');
      feedbackNode.hidden = disciplineFeedbackText.length === 0;

      disciplineBody.append(submitBtn, retryHintEl, feedbackNode);
      updateDisciplineClock();
      return;
    }

    if (phase === 'cooling_off' && state.unlockReadyAt !== null) {
      const heading = createEl(
        doc,
        'div',
        'oey-discipline-heading',
        'Challenges complete — cooling-off period',
      );
      const countdown = createEl(
        doc,
        'div',
        'oey-countdown',
        formatCountdown(state.unlockReadyAt - now),
      );
      countdown.dataset.role = 'discipline-countdown';
      activeCountdownEl = countdown;

      const note = createEl(
        doc,
        'p',
        'oey-discipline-text',
        'The filter stays 100% active. Think it over: is this same content available in English?',
      );
      const cancelBtn = createEl(
        doc,
        'button',
        'oey-discipline-btn oey-discipline-btn--safe',
        'Cancel unlock',
      );
      cancelBtn.type = 'button';
      cancelBtn.dataset.action = 'cancel-unlock';
      cancelBtn.addEventListener('click', () => {
        disciplineFeedbackText = '';
        disciplineFeedbackIsError = false;
        const nextState = cancelOrRelock(store.getUnlockState(), nowMs());
        void store.saveUnlockState(nextState).then(() => {
          renderHeader();
          renderDiscipline(true);
        });
      });

      disciplineBody.append(heading, countdown, note, cancelBtn);
      return;
    }

    if (phase === 'ready_to_confirm' && state.unlockReadyAt !== null) {
      const expiresAt = state.unlockConfirmExpiresAt ?? state.unlockReadyAt + CONFIRM_WINDOW_MS;
      const heading = createEl(
        doc,
        'div',
        'oey-discipline-heading',
        'Cooling-off complete — still need to pause?',
      );
      const expireNote = createEl(
        doc,
        'div',
        'oey-discipline-text',
        `Confirmation window expires in ${formatCountdown(expiresAt - now)}`,
      );
      expireNote.dataset.role = 'discipline-countdown';
      activeCountdownEl = expireNote;

      const actionsRow = createEl(doc, 'div', 'oey-discipline-actions');
      const confirmBtn = createEl(
        doc,
        'button',
        'oey-discipline-btn oey-discipline-btn--warn',
        'Activate pause (30 min)',
      );
      confirmBtn.type = 'button';
      confirmBtn.dataset.action = 'confirm-pause';
      confirmBtn.addEventListener('click', () => {
        const nextState = confirmTemporaryPause(store.getUnlockState(), nowMs());
        if (!nextState) {
          renderHeader();
          renderDiscipline(true);
          return;
        }
        void store.saveUnlockState(nextState).then(() => {
          renderHeader();
          renderDiscipline(true);
        });
      });

      const cancelBtn = createEl(
        doc,
        'button',
        'oey-discipline-btn oey-discipline-btn--safe',
        'Keep filter active',
      );
      cancelBtn.type = 'button';
      cancelBtn.dataset.action = 'cancel-unlock';
      cancelBtn.addEventListener('click', () => {
        const nextState = cancelOrRelock(store.getUnlockState(), nowMs());
        void store.saveUnlockState(nextState).then(() => {
          renderHeader();
          renderDiscipline(true);
        });
      });

      actionsRow.append(confirmBtn, cancelBtn);
      disciplineBody.append(heading, expireNote, actionsRow);
      return;
    }

    if (phase === 'temp_paused' && state.pausedUntil !== null) {
      const heading = createEl(doc, 'div', 'oey-discipline-heading', 'Temporary pause active');
      const countdown = createEl(
        doc,
        'div',
        'oey-countdown oey-countdown--paused',
        formatCountdown(state.pausedUntil - now),
      );
      countdown.dataset.role = 'discipline-countdown';
      activeCountdownEl = countdown;

      const note = createEl(
        doc,
        'p',
        'oey-discipline-text',
        'The filter will re-enable automatically when the timer ends.',
      );
      const relockBtn = createEl(
        doc,
        'button',
        'oey-discipline-btn oey-discipline-btn--safe',
        'Re-enable filter now',
      );
      relockBtn.type = 'button';
      relockBtn.dataset.action = 'relock-now';
      relockBtn.addEventListener('click', () => {
        const nextState = cancelOrRelock(store.getUnlockState(), nowMs());
        void store.saveUnlockState(nextState).then(() => {
          renderHeader();
          renderDiscipline(true);
        });
      });

      disciplineBody.append(heading, countdown, note, relockBtn);
    }
  }

  function renderImmersion(): void {
    const summary = computeImmersionSummary(store.getMetricsState(), nowMs());

    if (summary.today.total > 0 && summary.today.englishPercent !== null) {
      immersionPercent.textContent = `${summary.today.englishPercent}%`;
      immersionSub.textContent = `${summary.today.englishCount} EN • ${summary.today.nonEnglishCount} filtered today`;
      progressFill.style.width = `${summary.today.englishPercent}%`;
    } else {
      immersionPercent.textContent = '—';
      immersionSub.textContent = 'Open YouTube Home to measure';
      progressFill.style.width = '0%';
    }

    last7Text.textContent =
      summary.last7Days.englishPercent !== null
        ? `Last 7 days: ${summary.last7Days.englishPercent}%`
        : 'Last 7 days: —';

    if (summary.trendDeltaPercent !== null) {
      const delta = summary.trendDeltaPercent;
      const prefix = delta > 0 ? '+' : '';
      trendBadge.textContent = `${prefix}${delta} pp`;
      trendBadge.title = 'Compared to previous 7 days';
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
        slot.title = `${point.date}: no data`;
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
        query.length > 0 ? 'No matching channels.' : 'No channels in this list.',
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
        const allowBtn = createEl(doc, 'button', 'oey-allow-btn', 'Allow');
        allowBtn.type = 'button';
        allowBtn.dataset.action = 'allow-channel';
        allowBtn.addEventListener('click', () => {
          void store.addAllowedChannels([channelKey]).then(() => {
            renderChannels();
          });
        });
        actions.append(allowBtn);
      }

      const removeBtn = createEl(doc, 'button', 'oey-remove-btn', 'Remove');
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
    cacheStatsText.textContent = `${videoCount} videos • ${topicCount} topics cached`;
    feedbackEl.textContent = feedbackText;
    feedbackEl.className = feedbackIsError
      ? 'oey-feedback oey-feedback--error'
      : 'oey-feedback';
  }

  renderHeader();
  renderImmersion();
  renderDiscipline(true);
  renderToggles();
  renderChannels();
  renderMaintenance();

  const view = doc.defaultView;
  if (view && typeof view.setInterval === 'function') {
    const intervalId = view.setInterval(() => {
      if (!root.isConnected) {
        view.clearInterval(intervalId);
        return;
      }
      updateDisciplineClock();
    }, 1000);
    view.addEventListener(
      'unload',
      () => {
        view.clearInterval(intervalId);
      },
      { once: true },
    );
  }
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
