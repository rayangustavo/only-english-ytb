// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import {
  MSG_FEED_VIDEO_IDS,
  MSG_FORCE_ORIGINAL_AUDIO,
  MSG_NAVIGATE_VIDEO,
  MSG_PLAYER_METADATA,
  YOUTUBE_ORIGIN,
  parseVideoIdFromHref,
  validateFeedPrefetchMessage,
  validateFeedVideoIdsMessage,
  validateForceOriginalAudioMessage,
  validateNavigateVideoMessage,
  validatePlayerMetadataMessage,
} from '../../src/content/protocol';
import { enMultiAudioEnLocale } from '../fixtures/player-metadata';

function createEvent(overrides: Partial<MessageEventInit> = {}): MessageEvent {
  return new MessageEvent('message', {
    origin: YOUTUBE_ORIGIN,
    source: window,
    data: {
      type: MSG_PLAYER_METADATA,
      payload: enMultiAudioEnLocale,
    },
    ...overrides,
  });
}

describe('protocol validation', () => {
  it('parses watch and shorts video IDs from YouTube links', () => {
    expect(parseVideoIdFromHref('/watch?v=d56mG7DezGs&pp=ygUTdHlwZXNjcmlwdA%3D%3D')).toBe(
      'd56mG7DezGs',
    );
    expect(parseVideoIdFromHref('/shorts/77QG4eYW9s0')).toBe('77QG4eYW9s0');
    expect(parseVideoIdFromHref('https://evil.example/watch?v=d56mG7DezGs')).toBeNull();
    expect(parseVideoIdFromHref('/watch?v=too-short')).toBeNull();
  });

  it('accepts valid player metadata matching the active videoId', () => {
    const dto = validatePlayerMetadataMessage(createEvent(), 'd56mG7DezGs', window);
    expect(dto).toEqual(enMultiAudioEnLocale);
  });

  it('rejects messages with wrong origin or wrong source', () => {
    expect(
      validatePlayerMetadataMessage(createEvent({ origin: 'https://evil.example' }), 'd56mG7DezGs', window),
    ).toBeNull();
    expect(
      validatePlayerMetadataMessage(createEvent({ source: null }), 'd56mG7DezGs', window),
    ).toBeNull();
  });

  it('rejects stale messages whose videoId does not match the current URL videoId', () => {
    expect(validatePlayerMetadataMessage(createEvent(), '77QG4eYW9s0', window)).toBeNull();
  });

  it('rejects malformed schemas and oversized track arrays', () => {
    const badId = createEvent({
      data: {
        type: MSG_PLAYER_METADATA,
        payload: { ...enMultiAudioEnLocale, videoId: 'not-valid!' },
      },
    });
    expect(validatePlayerMetadataMessage(badId, null, window)).toBeNull();

    const oversized = createEvent({
      data: {
        type: MSG_PLAYER_METADATA,
        payload: {
          ...enMultiAudioEnLocale,
          streamingAudioTracks: Array.from({ length: 101 }, (_, i) => ({ id: `en-${i}.4` })),
        },
      },
    });
    expect(validatePlayerMetadataMessage(oversized, 'd56mG7DezGs', window)).toBeNull();
  });

  it('validates feed videoId prefetch messages and rejects invalid origins or oversized arrays', () => {
    const valid = createEvent({
      data: {
        type: MSG_FEED_VIDEO_IDS,
        videoIds: ['d56mG7DezGs', '-VeVq64Fgw0', 'd56mG7DezGs'],
      },
    });
    expect(validateFeedVideoIdsMessage(valid, window)).toEqual(['d56mG7DezGs', '-VeVq64Fgw0']);

    const validItems = createEvent({
      data: {
        type: MSG_FEED_VIDEO_IDS,
        items: [
          { videoId: 'd56mG7DezGs', channelKeys: ['UCWv7vMbMWH4-V0ZXdmDpPBA', '@mosh'] },
          { videoId: '-VeVq64Fgw0', channelKeys: [] },
        ],
      },
    });
    expect(validateFeedPrefetchMessage(validItems, window)).toEqual([
      { videoId: 'd56mG7DezGs', channelKeys: ['UCWv7vMbMWH4-V0ZXdmDpPBA', '@mosh'] },
      { videoId: '-VeVq64Fgw0', channelKeys: [] },
    ]);

    const badOrigin = createEvent({
      origin: 'https://evil.example',
      data: { type: MSG_FEED_VIDEO_IDS, videoIds: ['d56mG7DezGs'] },
    });
    expect(validateFeedVideoIdsMessage(badOrigin, window)).toBeNull();

    const oversized = createEvent({
      data: {
        type: MSG_FEED_VIDEO_IDS,
        videoIds: Array.from({ length: 41 }, (_, i) => `videoId${String(i).padStart(4, '0')}`),
      },
    });
    expect(validateFeedVideoIdsMessage(oversized, window)).toBeNull();
  });

  it('validates force-original-audio and navigate-video messages strictly', () => {
    const audioEvt = createEvent({
      data: {
        type: MSG_FORCE_ORIGINAL_AUDIO,
        videoId: 'd56mG7DezGs',
        preferredTrackId: 'en-US.4',
      },
    });
    expect(validateForceOriginalAudioMessage(audioEvt, 'd56mG7DezGs', window)).toEqual({
      videoId: 'd56mG7DezGs',
      preferredTrackId: 'en-US.4',
    });
    expect(validateForceOriginalAudioMessage(audioEvt, '77QG4eYW9s0', window)).toBeNull();
    expect(
      validateForceOriginalAudioMessage(
        createEvent({
          origin: 'https://evil.example',
          data: { type: MSG_FORCE_ORIGINAL_AUDIO, videoId: 'd56mG7DezGs', preferredTrackId: null },
        }),
        'd56mG7DezGs',
        window,
      ),
    ).toBeNull();

    const navEvt = createEvent({
      data: { type: MSG_NAVIGATE_VIDEO, videoId: 'd56mG7DezGs' },
    });
    expect(validateNavigateVideoMessage(navEvt, window)).toBe('d56mG7DezGs');
    expect(
      validateNavigateVideoMessage(
        createEvent({ data: { type: MSG_NAVIGATE_VIDEO, videoId: 'bad' } }),
        window,
      ),
    ).toBeNull();
    expect(
      validateNavigateVideoMessage(
        createEvent({ source: null, data: { type: MSG_NAVIGATE_VIDEO, videoId: 'd56mG7DezGs' } }),
        window,
      ),
    ).toBeNull();
  });
});
