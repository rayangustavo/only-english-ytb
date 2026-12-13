// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { hasRelevantCardMutations } from '../../src/content/dom-cards';
import {
  REPLACEMENT_ATTR,
  clearInlineReplacements,
  createInlineReplacementCard,
  mountLockedInlineReplacements,
  swapSingleReplacementCard,
  syncInlineDismissButtons,
} from '../../src/content/inline-cards';
import {
  SKELETON_ATTR,
  hideSurfaceSkeleton,
  showSurfaceSkeleton,
} from '../../src/content/skeletons';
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

describe('inline replacement cards and skeletons', () => {
  beforeEach(() => {
    document.body.replaceChildren();
  });

  it('builds grid and sidebar cards with hover dismiss button and invokes onDismiss with element', () => {
    const onDismiss = vi.fn();
    const gridCard = createInlineReplacementCard(
      document,
      makeCandidate('d56mG7DezGs', 'TypeScript Deep Dive'),
      onDismiss,
      'grid',
    );
    expect(gridCard?.getAttribute(REPLACEMENT_ATTR)).toBe('true');
    expect(gridCard?.querySelector('.oey-inline-card__avatar')).not.toBeNull();

    const sidebarCard = createInlineReplacementCard(
      document,
      makeCandidate('JQ9DVTD6fGw', 'Sidebar Video'),
      onDismiss,
      'sidebar',
    );
    expect(sidebarCard?.classList.contains('oey-inline-card--sidebar')).toBe(true);
    expect(sidebarCard?.querySelector('.oey-inline-card__avatar')).toBeNull();

    document.body.appendChild(gridCard!);
    gridCard?.querySelector<HTMLButtonElement>('.oey-inline-card__dismiss')?.click();
    expect(onDismiss).toHaveBeenCalledWith('d56mG7DezGs', gridCard);
  });

  it('mounts locked replacements once without re-shuffling and swaps dismissed card strictly in-place', () => {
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

    const onDismiss = vi.fn();
    const mountedCount = mountLockedInlineReplacements(
      document,
      'home',
      [
        makeCandidate('aaaaaaaaaaa', 'Soccer Tactics'),
        makeCandidate('bbbbbbbbbbb', 'Science Documentary'),
      ],
      onDismiss,
    );
    expect(mountedCount).toBe(2);

    // Calling mountLockedInlineReplacements again is a no-op (never teleports/reshuffles).
    const secondMount = mountLockedInlineReplacements(
      document,
      'home',
      [makeCandidate('ccccccccccc', 'Should Not Overwrite')],
      onDismiss,
    );
    expect(secondMount).toBe(0);

    const firstReplacement = contents.children[1] as HTMLElement;
    expect(firstReplacement.dataset.oeyVideoId).toBe('aaaaaaaaaaa');

    // In-place swap replaces ONLY index 1 without touching n1, n2, or index 3.
    const swapped = swapSingleReplacementCard(
      document,
      firstReplacement,
      makeCandidate('ddddddddddd', 'Replacement In Place'),
      onDismiss,
    );
    expect(swapped?.dataset.oeyVideoId).toBe('ddddddddddd');
    expect(contents.children[0]).toBe(n1);
    expect(contents.children[1]).toBe(swapped);
    expect(contents.children[2]).toBe(n2);
    expect((contents.children[3] as HTMLElement).dataset.oeyVideoId).toBe('bbbbbbbbbbb');
    expect(contents.children[4]).toBe(cont);

    clearInlineReplacements(document);
    expect(contents.children).toHaveLength(3);
  });

  it('mounts compact horizontal replacement cards and skeletons inside Watch right sidebar (#related)', () => {
    const related = document.createElement('div');
    related.id = 'related';
    const items = document.createElement('div');
    items.id = 'items';
    const nativeRel = document.createElement('yt-lockup-view-model');
    nativeRel.dataset.oeyVisible = 'true';
    items.appendChild(nativeRel);
    related.appendChild(items);
    document.body.appendChild(related);

    const skeleton = showSurfaceSkeleton(document, 'watch_sidebar');
    expect(skeleton?.getAttribute(SKELETON_ATTR)).toBe('true');
    expect(skeleton?.classList.contains('oey-skeleton--sidebar')).toBe(true);

    // MutationObserver filter ignores our own skeleton elements.
    expect(
      hasRelevantCardMutations([
        { target: items, addedNodes: [skeleton!] } as unknown as MutationRecord,
      ]),
    ).toBe(false);

    hideSurfaceSkeleton(document);
    expect(document.querySelector(`[${SKELETON_ATTR}="true"]`)).toBeNull();

    const mounted = mountLockedInlineReplacements(
      document,
      'watch_sidebar',
      [makeCandidate('eeeeeeeeeee', 'Related English Video')],
      vi.fn(),
    );
    expect(mounted).toBe(1);
    const card = items.querySelector<HTMLElement>(`[${REPLACEMENT_ATTR}="true"]`);
    expect(card?.classList.contains('oey-inline-card--sidebar')).toBe(true);
  });

  it('intercepts unmodified left-click via onNavigate when ytd-app is present, and preserves native clicks otherwise', () => {
    const app = document.createElement('ytd-app');
    document.body.appendChild(app);

    const onNavigate = vi.fn();
    const card = createInlineReplacementCard(
      document,
      makeCandidate('d56mG7DezGs', 'TypeScript Deep Dive'),
      vi.fn(),
      'grid',
      false,
      onNavigate,
    );
    expect(card).not.toBeNull();
    app.appendChild(card!);

    const thumbLink = card!.querySelector<HTMLAnchorElement>('.oey-inline-card__thumb-link')!;
    const titleLink = card!.querySelector<HTMLAnchorElement>('.oey-inline-card__title')!;

    const leftThumbEvent = new MouseEvent('click', { bubbles: true, cancelable: true, button: 0 });
    thumbLink.dispatchEvent(leftThumbEvent);
    expect(leftThumbEvent.defaultPrevented).toBe(true);
    expect(onNavigate).toHaveBeenCalledWith('d56mG7DezGs');

    const leftTitleEvent = new MouseEvent('click', { bubbles: true, cancelable: true, button: 0 });
    titleLink.dispatchEvent(leftTitleEvent);
    expect(leftTitleEvent.defaultPrevented).toBe(true);
    expect(onNavigate).toHaveBeenCalledTimes(2);

    const modifierClicks = [
      new MouseEvent('click', { bubbles: true, cancelable: true, button: 0, ctrlKey: true }),
      new MouseEvent('click', { bubbles: true, cancelable: true, button: 0, metaKey: true }),
      new MouseEvent('click', { bubbles: true, cancelable: true, button: 0, shiftKey: true }),
      new MouseEvent('click', { bubbles: true, cancelable: true, button: 0, altKey: true }),
      new MouseEvent('click', { bubbles: true, cancelable: true, button: 1 }),
    ];
    for (const ev of modifierClicks) {
      titleLink.dispatchEvent(ev);
      expect(ev.defaultPrevented).toBe(false);
    }
    expect(onNavigate).toHaveBeenCalledTimes(2);

    // Without ytd-app, preserve native anchor navigation.
    document.body.replaceChildren();
    document.body.appendChild(card!);
    const noAppEvent = new MouseEvent('click', { bubbles: true, cancelable: true, button: 0 });
    titleLink.dispatchEvent(noAppEvent);
    expect(noAppEvent.defaultPrevented).toBe(false);
    expect(onNavigate).toHaveBeenCalledTimes(2);
  });

  it('omits dismiss button when showDismissButton is false and toggles its DOM existence live', () => {
    const onDismiss = vi.fn();
    const card = createInlineReplacementCard(
      document,
      makeCandidate('d56mG7DezGs', 'TypeScript Deep Dive'),
      onDismiss,
      'grid',
      false,
      undefined,
      false,
    );
    expect(card).not.toBeNull();
    expect(card!.querySelector('.oey-inline-card__dismiss')).toBeNull();

    document.body.appendChild(card!);

    syncInlineDismissButtons(document, true, onDismiss);
    const createdBtn = card!.querySelector<HTMLButtonElement>('.oey-inline-card__dismiss');
    expect(createdBtn).not.toBeNull();
    expect(createdBtn!.parentElement?.className).toBe('oey-inline-card__thumb-wrap');

    createdBtn!.click();
    expect(onDismiss).toHaveBeenCalledWith('d56mG7DezGs', card);

    syncInlineDismissButtons(document, false, onDismiss);
    expect(card!.querySelector('.oey-inline-card__dismiss')).toBeNull();
  });
});
