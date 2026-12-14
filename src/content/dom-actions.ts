import type { ClassificationResult, FilterDecision, LanguageClass } from '../core/types';

export const HIDDEN_CLASS = 'oey-hidden';
export const PAUSED_ROOT_CLASS = 'oey-paused';
export const VEIL_HOST_CLASS = 'oey-veil-host';
export const VEIL_ID = 'oey-player-veil';

const SHORTS_SHELF_SELECTOR =
  'ytd-reel-shelf-renderer, grid-shelf-view-model, ytd-rich-shelf-renderer[is-shorts]';
const SHORTS_SHELF_ITEM_SELECTOR =
  'ytm-shorts-lockup-view-model, ytm-shorts-lockup-view-model-v2, ytd-reel-item-renderer, ytd-rich-item-renderer';
const NEXT_SHORT_SELECTORS = [
  'ytd-shorts #navigation-button-down button',
  '#navigation-button-down button',
  'ytd-shorts button[aria-label*="Next" i]',
  'ytd-shorts button[aria-label*="Próximo" i]',
] as const;

export interface PlayerVeilCallbacks {
  channelId: string | null;
  extraNote?: string | null;
  onHideChannel?: (channelId: string) => void;
}

const LANGUAGE_LABELS: Record<LanguageClass, string> = {
  english: 'English',
  portuguese: 'Portuguese',
  other: 'Other language',
  unknown: 'Unknown language',
};

const SOURCE_LABELS: Record<ClassificationResult['source'], string> = {
  audio_track_original: 'original audio track',
  audio_track_default_index: 'default audio track',
  caption_asr_single: 'auto-generated speech captions',
  none: 'no audio-language metadata available',
};

export function syncPausedRootClass(doc: Document, pausedOnPage: boolean): void {
  doc.documentElement?.classList.toggle(PAUSED_ROOT_CLASS, pausedOnPage);
}

export function markCardUnresolved(element: HTMLElement, videoId: string): void {
  delete element.dataset.oeyVisible;
  element.dataset.oeyVideoId = videoId;
  element.dataset.oeyStatus = 'unresolved';
  element.classList.remove(HIDDEN_CLASS);
}

export function applyCardDecision(
  element: HTMLElement,
  videoId: string,
  decision: FilterDecision,
): void {
  const isHidden = decision.action === 'hide';
  element.dataset.oeyVideoId = videoId;
  if (isHidden) {
    delete element.dataset.oeyVisible;
    element.dataset.oeyStatus = `hidden:${decision.language}`;
    element.classList.add(HIDDEN_CLASS);
  } else {
    element.dataset.oeyVisible = 'true';
    element.dataset.oeyStatus = `shown:${decision.language}`;
    element.classList.remove(HIDDEN_CLASS);
  }
}

export function updateEmptyShelves(doc: Document, pausedOnPage: boolean): void {
  const shelves = doc.querySelectorAll<HTMLElement>(SHORTS_SHELF_SELECTOR);
  for (const shelf of shelves) {
    if (pausedOnPage) {
      shelf.classList.remove(HIDDEN_CLASS);
      continue;
    }

    const items = shelf.querySelectorAll<HTMLElement>(SHORTS_SHELF_ITEM_SELECTOR);
    if (items.length === 0) {
      continue;
    }

    let hasVisibleOrUnresolved = false;
    for (const item of items) {
      if (item.dataset.oeyVisible === 'true' || item.dataset.oeyStatus === 'unresolved') {
        hasVisibleOrUnresolved = true;
        break;
      }
      if (!item.dataset.oeyStatus) {
        hasVisibleOrUnresolved = true;
        break;
      }
    }

    shelf.classList.toggle(HIDDEN_CLASS, !hasVisibleOrUnresolved);
  }
}

export function findPlayerContainer(doc: Document, pathname: string): HTMLElement | null {
  if (pathname.startsWith('/shorts/')) {
    return (
      doc.querySelector<HTMLElement>('ytd-shorts #shorts-player') ??
      doc.querySelector<HTMLElement>('#shorts-player') ??
      doc.querySelector<HTMLElement>('ytd-shorts')
    );
  }
  if (pathname === '/watch') {
    return (
      doc.querySelector<HTMLElement>('#movie_player') ??
      doc.querySelector<HTMLElement>('#player-container-inner') ??
      doc.querySelector<HTMLElement>('#player')
    );
  }
  return null;
}

export function pauseVideosInside(container: ParentNode): void {
  const videos = container.querySelectorAll<HTMLVideoElement>('video');
  for (const video of videos) {
    try {
      if (!video.paused) {
        video.pause();
      }
    } catch {
      // Ignore media pause restrictions.
    }
  }
}

export function triggerNextShortNavigation(doc: Document): boolean {
  for (const selector of NEXT_SHORT_SELECTORS) {
    const candidates = doc.querySelectorAll<HTMLElement>(selector);
    for (const candidate of candidates) {
      const isDisabled =
        ('disabled' in candidate && Boolean((candidate as HTMLButtonElement).disabled)) ||
        candidate.hasAttribute('disabled') ||
        candidate.getAttribute('aria-disabled') === 'true';
      if (isDisabled) {
        continue;
      }
      candidate.click();
      return true;
    }
  }
  return false;
}

export function clearPlayerVeil(doc: Document): void {
  const existing = doc.getElementById(VEIL_ID);
  if (existing) {
    existing.parentElement?.classList.remove(VEIL_HOST_CLASS);
    existing.remove();
  }
}

export function renderPlayerVeil(
  doc: Document,
  container: HTMLElement,
  videoId: string,
  classification: ClassificationResult,
  callbacks: PlayerVeilCallbacks,
): HTMLElement {
  pauseVideosInside(container);

  const existing = doc.getElementById(VEIL_ID);
  const channelKey = callbacks.channelId ?? '';
  const extraNote = callbacks.extraNote?.trim() ?? '';
  if (
    existing &&
    existing.parentElement === container &&
    existing.dataset.oeyVideoId === videoId &&
    existing.dataset.oeyLanguage === classification.language &&
    existing.dataset.oeySource === classification.source &&
    existing.dataset.oeyChannelId === channelKey &&
    (existing.dataset.oeyNote ?? '') === extraNote
  ) {
    return existing;
  }

  clearPlayerVeil(doc);
  container.classList.add(VEIL_HOST_CLASS);

  const veil = doc.createElement('div');
  veil.id = VEIL_ID;
  veil.className = 'oey-player-veil';
  veil.dataset.oeyVideoId = videoId;
  veil.dataset.oeyLanguage = classification.language;
  veil.dataset.oeySource = classification.source;
  veil.dataset.oeyChannelId = channelKey;
  if (extraNote.length > 0) {
    veil.dataset.oeyNote = extraNote;
  }
  veil.setAttribute('role', 'region');
  veil.setAttribute('aria-label', 'Video hidden by language filter');

  const card = doc.createElement('div');
  card.className = 'oey-player-veil__card';

  const heading = doc.createElement('div');
  heading.className = 'oey-player-veil__title';
  heading.textContent = `Hidden: ${LANGUAGE_LABELS[classification.language]}`;

  const detail = doc.createElement('div');
  detail.className = 'oey-player-veil__detail';
  const rawSuffix = classification.rawCode ? ` (${classification.rawCode})` : '';
  detail.textContent = `Signal: ${SOURCE_LABELS[classification.source]}${rawSuffix}`;

  const guidance = doc.createElement('div');
  guidance.className = 'oey-player-veil__detail';
  guidance.textContent = 'Para pausar temporariamente, use o popup da extensão (desafio + espera).';

  const actions = doc.createElement('div');
  actions.className = 'oey-player-veil__actions';

  if (callbacks.channelId && callbacks.onHideChannel) {
    const channelId = callbacks.channelId;
    const onHideChannel = callbacks.onHideChannel;
    const hideChannelBtn = doc.createElement('button');
    hideChannelBtn.type = 'button';
    hideChannelBtn.className = 'oey-player-veil__button oey-player-veil__button--secondary';
    hideChannelBtn.textContent = 'Hide this channel';
    hideChannelBtn.addEventListener('click', (event) => {
      event.stopPropagation();
      onHideChannel(channelId);
    });
    actions.appendChild(hideChannelBtn);
  }

  card.appendChild(heading);
  card.appendChild(detail);
  if (extraNote.length > 0) {
    const noteEl = doc.createElement('div');
    noteEl.className = 'oey-player-veil__detail';
    noteEl.textContent = extraNote;
    card.appendChild(noteEl);
  }
  card.appendChild(guidance);
  if (actions.childElementCount > 0) {
    card.appendChild(actions);
  }
  veil.appendChild(card);
  container.appendChild(veil);

  return veil;
}
