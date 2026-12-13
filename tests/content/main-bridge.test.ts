// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  extractFeedItemsFromInitialData,
  extractFeedVideoIdsFromInitialData,
  navigateToVideoSpa,
  selectBestPlayerMetadata,
  tryForceOriginalEnglishAudio,
} from '../../src/content/main-bridge';

describe('selectBestPlayerMetadata', () => {
  it('prefers a rich candidate with audio/caption metadata over an earlier partial candidate', () => {
    const partialMoviePlayer = {
      videoDetails: { videoId: 'd56mG7DezGs', channelId: 'UCWv7vMbMWH4-V0ZXdmDpPBA' },
    };
    const fullInitialPlayer = {
      videoDetails: { videoId: 'd56mG7DezGs', channelId: 'UCWv7vMbMWH4-V0ZXdmDpPBA' },
      captions: {
        playerCaptionsTracklistRenderer: {
          defaultAudioTrackIndex: 0,
          audioTracks: [{}],
          captionTracks: [{ vssId: 'a.en', languageCode: 'en', kind: 'asr' }],
        },
      },
    };

    const result = selectBestPlayerMetadata(
      [partialMoviePlayer, fullInitialPlayer],
      'd56mG7DezGs',
    );
    expect(result?.hasAudioSignal).toBe(true);
    expect(result?.dto.captionTracks).toHaveLength(1);
  });

  it('returns hasAudioSignal false when only bare candidates match', () => {
    const bare = {
      videoDetails: { videoId: 'jNQXAC9IVRw', channelId: 'UC4QobU6STFB0P71PMvOGN5A' },
    };
    const result = selectBestPlayerMetadata([bare], 'jNQXAC9IVRw');
    expect(result?.hasAudioSignal).toBe(false);
    expect(result?.dto.videoId).toBe('jNQXAC9IVRw');
  });
});

describe('extractFeedItemsFromInitialData', () => {
  it('extracts deduplicated video IDs and channel keys from videoRenderer, lockupViewModel, and shortsLockupViewModel', () => {
    const sampleInitialData = {
      contents: {
        items: [
          {
            videoRenderer: {
              videoId: 'd56mG7DezGs',
              ownerText: {
                runs: [
                  {
                    navigationEndpoint: {
                      browseEndpoint: {
                        browseId: 'UCWv7vMbMWH4-V0ZXdmDpPBA',
                        canonicalBaseUrl: '/@ProgrammingWithMosh',
                      },
                    },
                  },
                ],
              },
            },
          },
          {
            lockupViewModel: {
              contentId: 'JQ9DVTD6fGw',
              contentType: 'LOCKUP_CONTENT_TYPE_VIDEO',
              metadata: {
                lockupMetadataViewModel: {
                  image: {
                    decoratedAvatarViewModel: {
                      rendererContext: {
                        commandContext: {
                          onTap: {
                            innertubeCommand: {
                              browseEndpoint: {
                                browseId: 'UCsBjURrPoezykLs9EqgamOA',
                                canonicalBaseUrl: '/@Fireship',
                              },
                            },
                          },
                        },
                      },
                    },
                  },
                },
              },
            },
          },
          {
            lockupViewModel: {
              contentId: 'PL123456789',
              contentType: 'LOCKUP_CONTENT_TYPE_PLAYLIST',
            },
          },
          {
            shortsLockupViewModel: {
              onTap: {
                innertubeCommand: {
                  reelWatchEndpoint: { videoId: '77QG4eYW9s0' },
                },
              },
            },
          },
          { videoRenderer: { videoId: 'd56mG7DezGs' } },
        ],
      },
    };

    expect(extractFeedItemsFromInitialData(sampleInitialData)).toEqual([
      {
        videoId: 'd56mG7DezGs',
        channelKeys: ['UCWv7vMbMWH4-V0ZXdmDpPBA', '@programmingwithmosh'],
      },
      {
        videoId: 'JQ9DVTD6fGw',
        channelKeys: ['UCsBjURrPoezykLs9EqgamOA', '@fireship'],
      },
      {
        videoId: '77QG4eYW9s0',
        channelKeys: [],
      },
    ]);

    expect(extractFeedVideoIdsFromInitialData(sampleInitialData)).toEqual([
      'd56mG7DezGs',
      'JQ9DVTD6fGw',
      '77QG4eYW9s0',
    ]);
  });
});

describe('tryForceOriginalEnglishAudio', () => {
  beforeEach(() => {
    document.body.replaceChildren();
  });

  it('switches from pt-BR auto-dubbed audio track to original en-US.4 track', () => {
    const ptAutoDub = {
      id: 'pt-BR.10',
      displayName: 'Portuguese (Brazil) auto-dubbed',
      isAutoDubbed: true,
    };
    const enOriginal = {
      id: 'en-US.4',
      displayName: 'English (US) original',
      isAutoDubbed: false,
    };
    const setAudioTrack = vi.fn();

    const player = document.createElement('div') as HTMLElement & {
      getAvailableAudioTracks?: () => unknown[];
      getAudioTrack?: () => unknown;
      setAudioTrack?: (track: unknown) => void;
    };
    player.id = 'movie_player';
    player.getAvailableAudioTracks = () => [ptAutoDub, enOriginal];
    player.getAudioTrack = () => ptAutoDub;
    player.setAudioTrack = setAudioTrack;
    document.body.appendChild(player);

    const outcome = tryForceOriginalEnglishAudio(document, 'en-US.4', false);
    expect(outcome).toBe('switched');
    expect(setAudioTrack).toHaveBeenCalledTimes(1);
    expect(setAudioTrack).toHaveBeenCalledWith(enOriginal);
  });

  it('is a no-op when the player is already playing the original English track', () => {
    const ptAutoDub = {
      id: 'pt-BR.10',
      displayName: 'Portuguese (Brazil) auto-dubbed',
      isAutoDubbed: true,
    };
    const enOriginal = {
      id: 'en-US.4',
      displayName: 'English (US) original',
      isAutoDubbed: false,
    };
    const setAudioTrack = vi.fn();

    const player = document.createElement('div') as HTMLElement & {
      getAvailableAudioTracks?: () => unknown[];
      getAudioTrack?: () => unknown;
      setAudioTrack?: (track: unknown) => void;
    };
    player.id = 'movie_player';
    player.getAvailableAudioTracks = () => [ptAutoDub, enOriginal];
    player.getAudioTrack = () => enOriginal;
    player.setAudioTrack = setAudioTrack;
    document.body.appendChild(player);

    const outcome = tryForceOriginalEnglishAudio(document, 'en-US.4', false);
    expect(outcome).toBe('already_english');
    expect(setAudioTrack).not.toHaveBeenCalled();
  });

  it('returns not_ready when no ready player element exists or player still holds a stale videoId', () => {
    expect(tryForceOriginalEnglishAudio(document, 'en-US.4', false)).toBe('not_ready');
    expect(tryForceOriginalEnglishAudio(document, 'en-US.4', true)).toBe('not_ready');

    const player = document.createElement('div') as HTMLElement & {
      getPlayerResponse?: () => unknown;
      getAvailableAudioTracks?: () => unknown[];
      setAudioTrack?: (track: unknown) => void;
    };
    player.id = 'movie_player';
    player.getPlayerResponse = () => ({ videoDetails: { videoId: 'aaaaaaaaaaa' } });
    player.getAvailableAudioTracks = () => [{ id: 'en-US.4', isAutoDubbed: false }];
    player.setAudioTrack = vi.fn();
    document.body.appendChild(player);

    expect(tryForceOriginalEnglishAudio(document, 'en-US.4', false, 'bbbbbbbbbbb')).toBe(
      'not_ready',
    );
  });
});

describe('navigateToVideoSpa', () => {
  beforeEach(() => {
    document.body.replaceChildren();
  });

  it('dispatches yt-navigate on ytd-app with watchEndpoint for a valid videoId', () => {
    const app = document.createElement('ytd-app');
    document.body.appendChild(app);

    let capturedEvent: CustomEvent | null = null;
    app.addEventListener('yt-navigate', (event) => {
      capturedEvent = event as CustomEvent;
    });

    const result = navigateToVideoSpa(document, 'd56mG7DezGs');
    expect(result).toBe(true);
    expect(capturedEvent).not.toBeNull();
    expect(capturedEvent!.bubbles).toBe(true);
    expect(capturedEvent!.composed).toBe(true);
    expect(capturedEvent!.detail).toEqual({
      endpoint: {
        commandMetadata: {
          webCommandMetadata: {
            url: '/watch?v=d56mG7DezGs',
            webPageType: 'WEB_PAGE_TYPE_WATCH',
            rootVe: 3832,
          },
        },
        watchEndpoint: { videoId: 'd56mG7DezGs' },
      },
    });
  });

  it('returns false without ytd-app or with an invalid videoId', () => {
    expect(navigateToVideoSpa(document, 'd56mG7DezGs')).toBe(false);

    const app = document.createElement('ytd-app');
    document.body.appendChild(app);
    expect(navigateToVideoSpa(document, 'invalid')).toBe(false);
  });
});
