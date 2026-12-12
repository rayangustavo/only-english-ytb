import { describe, expect, it } from 'vitest';
import {
  extractFeedItemsFromInitialData,
  extractFeedVideoIdsFromInitialData,
  selectBestPlayerMetadata,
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
