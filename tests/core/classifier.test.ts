import { describe, expect, it } from 'vitest';
import { classifyPlayerMetadata, unknownClassification } from '../../src/core/classifier';
import {
  enManualCaptionsOnly,
  enMultiAudioPtLocale,
  ptShortAutoDubbedEn,
  ptSingleAudioAsr,
} from '../fixtures/player-metadata';

describe('classifyPlayerMetadata', () => {
  it('classifies auto-dubbed Portuguese Short as portuguese despite English auto-dub default', () => {
    expect(classifyPlayerMetadata(ptShortAutoDubbedEn)).toEqual({
      language: 'portuguese',
      rawCode: 'pt-BR',
      source: 'audio_track_original',
      isReliableAudioSignal: true,
    });
  });

  it('classifies English video under pt-BR locale as english', () => {
    expect(classifyPlayerMetadata(enMultiAudioPtLocale)).toEqual({
      language: 'english',
      rawCode: 'en-US',
      source: 'audio_track_original',
      isReliableAudioSignal: true,
    });
  });

  it('classifies single-audio Portuguese ASR video as portuguese', () => {
    expect(classifyPlayerMetadata(ptSingleAudioAsr)).toEqual({
      language: 'portuguese',
      rawCode: 'pt',
      source: 'caption_asr_single',
      isReliableAudioSignal: true,
    });
  });

  it('returns explicit unknown when no reliable audio metadata is present', () => {
    expect(classifyPlayerMetadata(enManualCaptionsOnly)).toEqual(unknownClassification());
  });

  it('classifies non-English non-Portuguese audio tracks as other', () => {
    expect(
      classifyPlayerMetadata({
        videoId: 'eeeeeeeeeee',
        channelId: null,
        defaultAudioTrackIndex: 0,
        captionAudioTracks: [{ audioTrackId: 'es-ES.4' }],
        streamingAudioTracks: [{ id: 'es-ES.4', audioIsDefault: true }],
        captionTracks: [],
      }),
    ).toEqual({
      language: 'other',
      rawCode: 'es-ES',
      source: 'audio_track_original',
      isReliableAudioSignal: true,
    });
  });
});
