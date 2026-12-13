import { describe, expect, it } from 'vitest';
import { extractSearchCandidatesFromHtml } from '../../src/core/search-results-parser';

describe('extractSearchCandidatesFromHtml', () => {
  it('extracts regular videoRenderer candidates, skips livestreams, and sanitizes avatar URLs', () => {
    const initialData = {
      contents: {
        items: [
          {
            videoRenderer: {
              videoId: 'd56mG7DezGs',
              title: { runs: [{ text: 'Premier League Tactical Breakdown' }] },
              lengthText: { simpleText: '14:22' },
              shortViewCountText: { simpleText: '240K views' },
              publishedTimeText: { simpleText: '2 weeks ago' },
              ownerText: {
                runs: [
                  {
                    text: 'Tifo Football',
                    navigationEndpoint: {
                      browseEndpoint: {
                        browseId: 'UCGYYNGmyhZ_kwBF_lqqXdAQ',
                        canonicalBaseUrl: '/@TifoFootball',
                      },
                    },
                  },
                ],
              },
              channelThumbnailSupportedRenderers: {
                channelThumbnailWithLinkRenderer: {
                  thumbnail: {
                    thumbnails: [{ url: 'https://yt3.ggpht.com/avatar123=s68' }],
                  },
                },
              },
            },
          },
          {
            // Livestream without durationText must be skipped.
            videoRenderer: {
              videoId: 'aaaaaaaaaaa',
              title: { runs: [{ text: '24/7 Live Radio' }] },
            },
          },
          {
            // Disallowed external avatar URL must be stripped to null.
            videoRenderer: {
              videoId: 'bbbbbbbbbbb',
              title: { runs: [{ text: 'Another Video with {braces}' }] },
              lengthText: { simpleText: '8:10' },
              ownerText: { runs: [{ text: 'Channel B' }] },
              channelThumbnailSupportedRenderers: {
                channelThumbnailWithLinkRenderer: {
                  thumbnail: {
                    thumbnails: [{ url: 'https://evil.example/avatar.png' }],
                  },
                },
              },
            },
          },
        ],
      },
    };

    const html = `<html><script>var ytInitialData = ${JSON.stringify(initialData)};</script></html>`;
    const candidates = extractSearchCandidatesFromHtml(html, 10);

    expect(candidates).toHaveLength(2);
    expect(candidates[0]).toEqual({
      videoId: 'd56mG7DezGs',
      title: 'Premier League Tactical Breakdown',
      channelName: 'Tifo Football',
      channelUrl: '/@TifoFootball',
      channelKeys: ['UCGYYNGmyhZ_kwBF_lqqXdAQ', '@tifofootball'],
      avatarUrl: 'https://yt3.ggpht.com/avatar123=s68',
      durationText: '14:22',
      viewsText: '240K views',
      publishedText: '2 weeks ago',
    });
    expect(candidates[1]?.videoId).toBe('bbbbbbbbbbb');
    expect(candidates[1]?.avatarUrl).toBeNull();
  });
});
