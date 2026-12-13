// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  REPLACEMENT_ATTR,
  clearInlineReplacements,
  createInlineReplacementCard,
  syncInlineReplacements,
} from '../../src/content/inline-cards';
import type { ReplacementVideoCandidate } from '../../src/core/types';

function makeCandidate(videoId: string, title: string): ReplacementVideoCandidate {
  return {
    videoId,
    title,
    channelName: 'English Channel',
    channelUrl: '/@englishchannel',
    channelKeys: ['@englishchannel'],
    avatarUrl: 'https://yt3.ggpht.com/avatar=s68',
    durationText: '12:34',
    viewsText: '100K views',
    publishedText: '1 week ago',
  };
}

describe('inline replacement cards', () => {
  beforeEach(() => {
    document.body.replaceChildren();
  });

  it('builds a native-styled card with hover dismiss button and invokes onDismiss on click', () => {
    const onDismiss = vi.fn();
    const card = createInlineReplacementCard(
      document,
      makeCandidate('d56mG7DezGs', 'TypeScript Deep Dive'),
      onDismiss,
    );
    expect(card).not.toBeNull();
    expect(card?.getAttribute(REPLACEMENT_ATTR)).toBe('true');
    expect(card?.querySelector<HTMLImageElement>('.oey-inline-card__thumb')?.src).toBe(
      'https://i.ytimg.com/vi/d56mG7DezGs/hqdefault.jpg',
    );
    expect(card?.querySelector('.oey-inline-card__title')?.textContent).toBe(
      'TypeScript Deep Dive',
    );

    document.body.appendChild(card!);
    const dismissBtn = card?.querySelector<HTMLButtonElement>('.oey-inline-card__dismiss');
    expect(dismissBtn?.textContent).toBe('×');
    dismissBtn?.click();
    expect(onDismiss).toHaveBeenCalledWith('d56mG7DezGs');
    expect(document.querySelector(`[${REPLACEMENT_ATTR}="true"]`)).toBeNull();
  });

  it('interleaves replacements among visible native cards before continuation item and clears when paused', () => {
    const browse = document.createElement('ytd-browse');
    browse.setAttribute('page-subtype', 'home');
    const grid = document.createElement('ytd-rich-grid-renderer');
    const contents = document.createElement('div');
    contents.id = 'contents';

    const n1 = document.createElement('ytd-rich-item-renderer');
    n1.dataset.oeyVisible = 'true';
    const n2 = document.createElement('ytd-rich-item-renderer');
    n2.dataset.oeyVisible = 'true';
    const cont = document.createElement('ytd-continuation-item-renderer');

    contents.append(n1, n2, cont);
    grid.appendChild(contents);
    browse.appendChild(grid);
    document.body.appendChild(browse);

    const candidates = [
      makeCandidate('aaaaaaaaaaa', 'Football Tactics'),
      makeCandidate('bbbbbbbbbbb', 'Science Documentary'),
    ];
    const onDismiss = vi.fn();

    syncInlineReplacements(document, candidates, false, onDismiss);
    const children = Array.from(contents.children);
    expect(children[0]).toBe(n1);
    expect(children[1]?.getAttribute(REPLACEMENT_ATTR)).toBe('true');
    expect(children[2]).toBe(n2);
    expect(children[3]?.getAttribute(REPLACEMENT_ATTR)).toBe('true');
    expect(children[4]).toBe(cont);

    // Pausing clears all synthetic cards cleanly.
    syncInlineReplacements(document, candidates, true, onDismiss);
    expect(contents.querySelectorAll(`[${REPLACEMENT_ATTR}="true"]`)).toHaveLength(0);

    clearInlineReplacements(document);
    expect(contents.children).toHaveLength(3);
  });
});
