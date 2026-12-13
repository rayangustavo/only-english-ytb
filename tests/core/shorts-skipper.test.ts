import { describe, expect, it } from 'vitest';
import { MAX_CONSECUTIVE_SHORTS_SKIPS, ShortsSkipper } from '../../src/core/shorts-skipper';

describe('ShortsSkipper', () => {
  it('allows up to 5 consecutive skips and pauses on the 6th to prevent infinite loops', () => {
    const skipper = new ShortsSkipper();

    for (let i = 1; i <= MAX_CONSECUTIVE_SHORTS_SKIPS; i++) {
      const id = `shortVid00${i}`;
      expect(skipper.decideSkip(id)).toEqual({ shouldSkip: true, pausedByLimit: false });
    }

    expect(skipper.decideSkip('shortVid006')).toEqual({
      shouldSkip: false,
      pausedByLimit: true,
    });
    expect(skipper.getConsecutiveSkips()).toBe(5);
  });

  it('never skips the same videoId twice and resets consecutive counter when an English Short is shown', () => {
    const skipper = new ShortsSkipper(3);

    expect(skipper.decideSkip('aaaaaaaaaaa')).toEqual({ shouldSkip: true, pausedByLimit: false });
    expect(skipper.decideSkip('aaaaaaaaaaa')).toEqual({ shouldSkip: false, pausedByLimit: false });
    expect(skipper.decideSkip('bbbbbbbbbbb')).toEqual({ shouldSkip: true, pausedByLimit: false });

    skipper.recordEnglishShown();
    expect(skipper.getConsecutiveSkips()).toBe(0);

    expect(skipper.decideSkip('ccccccccccc')).toEqual({ shouldSkip: true, pausedByLimit: false });
    expect(skipper.decideSkip('ddddddddddd')).toEqual({ shouldSkip: true, pausedByLimit: false });
    expect(skipper.decideSkip('eeeeeeeeeee')).toEqual({ shouldSkip: true, pausedByLimit: false });
    expect(skipper.decideSkip('fffffffffff')).toEqual({ shouldSkip: false, pausedByLimit: true });

    skipper.resetSession();
    expect(skipper.decideSkip('aaaaaaaaaaa')).toEqual({ shouldSkip: true, pausedByLimit: false });
  });
});
