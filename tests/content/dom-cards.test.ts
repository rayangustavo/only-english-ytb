// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  HIDDEN_CLASS,
  PAUSED_ROOT_CLASS,
  STATUS_PILL_ID,
  VEIL_ID,
  applyCardDecision,
  clearPlayerVeil,
  markCardUnresolved,
  renderPlayerVeil,
  syncPausedRootClass,
  updateEmptyShelves,
  updateStatusPill,
} from '../../src/content/dom-actions';
import { findVideoCards, hasRelevantCardMutations } from '../../src/content/dom-cards';
import type { ClassificationResult } from '../../src/core/types';

function createElementWithHref(tag: string, href: string): HTMLElement {
  const el = document.createElement(tag);
  el.setAttribute('href', href);
  return el;
}

describe('DOM card extraction and actions', () => {
  beforeEach(() => {
    document.body.replaceChildren();
    document.documentElement.classList.remove(PAUSED_ROOT_CLASS);
  });

  it('extracts videoId and channel keys across modern and legacy YouTube cards without double-counting grid items', () => {
    const richItem = document.createElement('ytd-rich-item-renderer');
    const nestedLockup = document.createElement('yt-lockup-view-model');
    nestedLockup.appendChild(createElementWithHref('a', '/watch?v=JQ9DVTD6fGw'));
    nestedLockup.appendChild(createElementWithHref('a', '/@Fireship'));
    richItem.appendChild(nestedLockup);

    const searchItem = document.createElement('ytd-video-renderer');
    searchItem.appendChild(createElementWithHref('a', '/watch?list=RD123&v=d56mG7DezGs&pp=abc'));
    searchItem.appendChild(createElementWithHref('a', '/channel/UCWv7vMbMWH4-V0ZXdmDpPBA'));

    const relatedLockup = document.createElement('yt-lockup-view-model');
    relatedLockup.appendChild(createElementWithHref('a', '/watch?v=ZVnjOPwW4ZA'));
    relatedLockup.appendChild(createElementWithHref('a', '/@programmingwithmosh'));

    const shortCard = document.createElement('ytm-shorts-lockup-view-model');
    shortCard.appendChild(createElementWithHref('a', '/shorts/77QG4eYW9s0'));

    document.body.append(richItem, searchItem, relatedLockup, shortCard);

    const cards = findVideoCards(document);
    expect(cards).toHaveLength(4);
    expect(cards.map((c) => c.element.tagName.toLowerCase())).toEqual([
      'ytd-rich-item-renderer',
      'ytd-video-renderer',
      'yt-lockup-view-model',
      'ytm-shorts-lockup-view-model',
    ]);
    expect(cards.map((c) => c.videoId)).toEqual([
      'JQ9DVTD6fGw',
      'd56mG7DezGs',
      'ZVnjOPwW4ZA',
      '77QG4eYW9s0',
    ]);
    expect(cards[0]?.channelKeys).toEqual(['@fireship']);
    expect(cards[1]?.channelKeys).toEqual(['UCWv7vMbMWH4-V0ZXdmDpPBA']);
    expect(cards[2]?.channelKeys).toEqual(['@programmingwithmosh']);
  });

  it('keeps unresolved cards hidden via missing data-oey-visible, reveals english cards, and resets cleanly on recycling', () => {
    const card = document.createElement('yt-lockup-view-model');
    document.body.appendChild(card);

    markCardUnresolved(card, '-VeVq64Fgw0');
    expect(card.dataset.oeyVisible).toBeUndefined();
    expect(card.dataset.oeyStatus).toBe('unresolved');

    applyCardDecision(card, '-VeVq64Fgw0', {
      action: 'hide',
      reason: 'hidden_language',
      language: 'portuguese',
    });
    expect(card.dataset.oeyVisible).toBeUndefined();
    expect(card.classList.contains(HIDDEN_CLASS)).toBe(true);
    expect(card.dataset.oeyStatus).toBe('hidden:portuguese');

    applyCardDecision(card, 'd56mG7DezGs', {
      action: 'show',
      reason: 'allowed_english',
      language: 'english',
    });
    expect(card.dataset.oeyVisible).toBe('true');
    expect(card.classList.contains(HIDDEN_CLASS)).toBe(false);
    expect(card.dataset.oeyVideoId).toBe('d56mG7DezGs');
    expect(card.dataset.oeyStatus).toBe('shown:english');

    // Recycling back to an unresolved video hides it again immediately.
    markCardUnresolved(card, '77QG4eYW9s0');
    expect(card.dataset.oeyVisible).toBeUndefined();
  });

  it('collapses Shorts shelves only when all items are resolved hidden and restores when paused', () => {
    const shelf = document.createElement('grid-shelf-view-model');
    const s1 = document.createElement('ytm-shorts-lockup-view-model');
    const s2 = document.createElement('ytm-shorts-lockup-view-model');
    shelf.append(s1, s2);
    document.body.appendChild(shelf);

    markCardUnresolved(s1, 'aaaaaaaaaaa');
    applyCardDecision(s2, 'bbbbbbbbbbb', {
      action: 'hide',
      reason: 'hidden_language',
      language: 'portuguese',
    });
    updateEmptyShelves(document, false);
    expect(shelf.classList.contains(HIDDEN_CLASS)).toBe(false);

    applyCardDecision(s1, 'aaaaaaaaaaa', {
      action: 'hide',
      reason: 'hidden_language',
      language: 'portuguese',
    });
    updateEmptyShelves(document, false);
    expect(shelf.classList.contains(HIDDEN_CLASS)).toBe(true);

    syncPausedRootClass(document, true);
    updateEmptyShelves(document, true);
    expect(document.documentElement.classList.contains(PAUSED_ROOT_CLASS)).toBe(true);
    expect(shelf.classList.contains(HIDDEN_CLASS)).toBe(false);
  });

  it('renders an idempotent player veil with allow-once and hide-channel callbacks', () => {
    const player = document.createElement('div');
    player.id = 'movie_player';
    document.body.appendChild(player);

    const onAllowOnce = vi.fn();
    const onHideChannel = vi.fn();
    const classification: ClassificationResult = {
      language: 'portuguese',
      rawCode: 'pt-BR',
      source: 'audio_track_original',
      isReliableAudioSignal: true,
    };

    const veil1 = renderPlayerVeil(document, player, '77QG4eYW9s0', classification, {
      channelId: 'UCvI7-fngIbNNWyZM9M3Ly8A',
      onAllowOnce,
      onHideChannel,
    });
    const veil2 = renderPlayerVeil(document, player, '77QG4eYW9s0', classification, {
      channelId: 'UCvI7-fngIbNNWyZM9M3Ly8A',
      onAllowOnce,
      onHideChannel,
    });
    expect(veil1).toBe(veil2);
    expect(document.getElementById(VEIL_ID)).toBe(veil1);

    const buttons = veil1.querySelectorAll('button');
    expect(buttons).toHaveLength(2);
    buttons[0]?.click();
    buttons[1]?.click();
    expect(onAllowOnce).toHaveBeenCalledWith('77QG4eYW9s0');
    expect(onHideChannel).toHaveBeenCalledWith('UCvI7-fngIbNNWyZM9M3Ly8A');

    clearPlayerVeil(document);
    expect(document.getElementById(VEIL_ID)).toBeNull();
  });

  it('renders minimal EN pill without hidden-video counts and wires pause and allow-channel controls', () => {
    const onTogglePause = vi.fn();
    const onAllowActiveChannel = vi.fn();

    updateStatusPill(
      document,
      {
        canAllowActiveChannel: true,
        pausedOnPage: false,
        rateLimited: false,
      },
      { onTogglePause, onAllowActiveChannel },
    );

    const pill = document.getElementById(STATUS_PILL_ID);
    expect(pill).not.toBeNull();
    expect(pill?.querySelector('.oey-status-pill__tag')?.textContent).toBe('EN');
    expect(pill?.textContent).not.toContain('hidden');

    pill?.querySelector<HTMLButtonElement>('.oey-status-pill__allow-channel')?.click();
    pill?.querySelector<HTMLButtonElement>('.oey-status-pill__pause')?.click();
    expect(onAllowActiveChannel).toHaveBeenCalledTimes(1);
    expect(onTogglePause).toHaveBeenCalledTimes(1);
  });

  it('filters out irrelevant player, comment, and text-only mutations in hasRelevantCardMutations', () => {
    const player = document.createElement('div');
    player.id = 'movie_player';
    const playerInner = document.createElement('div');
    player.appendChild(playerInner);

    const feed = document.createElement('div');
    document.body.append(player, feed);

    const textOnly = {
      target: feed,
      addedNodes: [document.createTextNode('12:34')],
    } as unknown as MutationRecord;
    expect(hasRelevantCardMutations([textOnly])).toBe(false);

    const insidePlayer = {
      target: playerInner,
      addedNodes: [document.createElement('span')],
    } as unknown as MutationRecord;
    expect(hasRelevantCardMutations([insidePlayer])).toBe(false);

    const newCardInFeed = {
      target: feed,
      addedNodes: [document.createElement('ytd-rich-item-renderer')],
    } as unknown as MutationRecord;
    expect(hasRelevantCardMutations([newCardInFeed])).toBe(true);
  });
});
