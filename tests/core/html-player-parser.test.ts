import { describe, expect, it } from 'vitest';
import { classifyPlayerMetadata } from '../../src/core/classifier';
import {
  extractPlayerResponseFromWatchHtml,
  toPlayerMetadataDTOFromRaw,
} from '../../src/core/html-player-parser';

describe('extractPlayerResponseFromWatchHtml', () => {
  it('extracts multi-audio original track even when HTML contains escaped braces in title/description', () => {
    const payload = {
      videoDetails: {
        videoId: '77QG4eYW9s0',
        channelId: 'UCvI7-fngIbNNWyZM9M3Ly8A',
        title: 'Title with {braces} and \\"quotes\\"',
      },
      streamingData: {
        adaptiveFormats: [
          {
            itag: 251,
            audioTrack: { id: 'en-US.10', audioIsDefault: true, isAutoDubbed: true },
          },
          {
            itag: 251,
            audioTrack: { id: 'pt-BR.4', audioIsDefault: false },
          },
        ],
      },
      captions: {
        playerCaptionsTracklistRenderer: {
          defaultAudioTrackIndex: 1,
          audioTracks: [{ audioTrackId: 'en-US.10' }, { audioTrackId: 'pt-BR.4' }],
          captionTracks: [
            { vssId: 'a.en', languageCode: 'en', kind: 'asr' },
            { vssId: 'a.pt', languageCode: 'pt', kind: 'asr' },
          ],
        },
      },
    };

    const html = `<!doctype html><html><script>var ytInitialPlayerResponse = ${JSON.stringify(payload)};</script></html>`;
    const dto = extractPlayerResponseFromWatchHtml(html, '77QG4eYW9s0');
    expect(dto).not.toBeNull();
    expect(dto?.channelId).toBe('UCvI7-fngIbNNWyZM9M3Ly8A');
    expect(classifyPlayerMetadata(dto!)).toEqual({
      language: 'portuguese',
      rawCode: 'pt-BR',
      source: 'audio_track_original',
      isReliableAudioSignal: true,
    });
  });

  it('prioritizes ASR caption tracks ahead of >100 manual subtitle tracks', () => {
    const manualTracks = Array.from({ length: 120 }, (_, i) => ({
      vssId: `.l${i}`,
      languageCode: 'fr',
    }));
    const raw = {
      videoDetails: { videoId: 'd56mG7DezGs', channelId: 'UCWv7vMbMWH4-V0ZXdmDpPBA' },
      captions: {
        playerCaptionsTracklistRenderer: {
          defaultAudioTrackIndex: 0,
          audioTracks: [{}],
          captionTracks: [...manualTracks, { vssId: 'a.en', languageCode: 'en', kind: 'asr' }],
        },
      },
    };

    const dto = toPlayerMetadataDTOFromRaw(raw, 'd56mG7DezGs');
    expect(dto).not.toBeNull();
    expect(classifyPlayerMetadata(dto!)).toEqual({
      language: 'english',
      rawCode: 'en',
      source: 'caption_asr_single',
      isReliableAudioSignal: true,
    });
  });

  it('returns null when videoId mismatches or ytInitialPlayerResponse is missing', () => {
    const html = `<html><script>var ytInitialPlayerResponse = {"videoDetails":{"videoId":"aaaaaaaaaaa"}};</script></html>`;
    expect(extractPlayerResponseFromWatchHtml(html, 'bbbbbbbbbbb')).toBeNull();
    expect(extractPlayerResponseFromWatchHtml('<html>no player</html>', 'aaaaaaaaaaa')).toBeNull();
  });
});
