import { describe, expect, it } from 'vitest';
import { extractAudioLanguageSignal } from '../../src/core/extractor';
import type { PlayerMetadataDTO } from '../../src/core/types';
import {
  enCreatorDubbed,
  enManualCaptionsOnly,
  enManualPlusSingleAsr,
  enMultiAudioEnLocale,
  enMultiAudioPtLocale,
  enSingleAudioAsr,
  ptShortAutoDubbedEn,
  ptSingleAudioAsr,
} from '../fixtures/player-metadata';

describe('extractAudioLanguageSignal', () => {
  it('extracts original English track under en-US locale', () => {
    expect(extractAudioLanguageSignal(enMultiAudioEnLocale)).toEqual({
      rawCode: 'en-US',
      source: 'audio_track_original',
    });
  });

  it('ignores pt-BR auto-dubbed audioIsDefault and resolves original English track', () => {
    expect(extractAudioLanguageSignal(enMultiAudioPtLocale)).toEqual({
      rawCode: 'en-US',
      source: 'audio_track_original',
    });
  });

  it('ignores en-US auto-dubbed audioIsDefault on Portuguese Short and resolves pt-BR original', () => {
    expect(extractAudioLanguageSignal(ptShortAutoDubbedEn)).toEqual({
      rawCode: 'pt-BR',
      source: 'audio_track_original',
    });
  });

  it('resolves original English track on creator-dubbed multi-audio video', () => {
    expect(extractAudioLanguageSignal(enCreatorDubbed)).toEqual({
      rawCode: 'en-US',
      source: 'audio_track_original',
    });
  });

  it('falls back to single ASR caption track on single-audio Portuguese video', () => {
    expect(extractAudioLanguageSignal(ptSingleAudioAsr)).toEqual({
      rawCode: 'pt',
      source: 'caption_asr_single',
    });
  });

  it('falls back to single ASR caption track on single-audio English video', () => {
    expect(extractAudioLanguageSignal(enSingleAudioAsr)).toEqual({
      rawCode: 'en',
      source: 'caption_asr_single',
    });
  });

  it('extracts single ASR track even when multiple manual subtitle languages exist', () => {
    expect(extractAudioLanguageSignal(enManualPlusSingleAsr)).toEqual({
      rawCode: 'en',
      source: 'caption_asr_single',
    });
  });

  it('returns none when only manual captions exist without ASR or audioTrack', () => {
    expect(extractAudioLanguageSignal(enManualCaptionsOnly)).toEqual({
      rawCode: null,
      source: 'none',
    });
  });

  it('returns none when multiple distinct ASR tracks exist without an original audio track', () => {
    const ambiguous: PlayerMetadataDTO = {
      videoId: 'aaaaaaaaaaa',
      channelId: null,
      defaultAudioTrackIndex: null,
      captionAudioTracks: [],
      streamingAudioTracks: [],
      captionTracks: [
        { vssId: 'a.en', languageCode: 'en', kind: 'asr' },
        { vssId: 'a.pt', languageCode: 'pt', kind: 'asr' },
      ],
    };
    expect(extractAudioLanguageSignal(ambiguous)).toEqual({
      rawCode: null,
      source: 'none',
    });
  });

  it('returns none when captions and streaming tracks are completely absent', () => {
    const empty: PlayerMetadataDTO = {
      videoId: 'bbbbbbbbbbb',
      channelId: null,
      defaultAudioTrackIndex: null,
      captionAudioTracks: [],
      streamingAudioTracks: [],
      captionTracks: [],
    };
    expect(extractAudioLanguageSignal(empty)).toEqual({
      rawCode: null,
      source: 'none',
    });
  });

  it('falls back safely to streaming .4 scan when defaultAudioTrackIndex is out of bounds', () => {
    const outOfBounds: PlayerMetadataDTO = {
      videoId: 'ccccccccccc',
      channelId: null,
      defaultAudioTrackIndex: 99,
      captionAudioTracks: [{ audioTrackId: 'en-US.10' }],
      streamingAudioTracks: [
        { id: 'en-US.10', audioIsDefault: true, isAutoDubbed: true },
        { id: 'pt-BR.4', audioIsDefault: false },
      ],
      captionTracks: [],
    };
    expect(extractAudioLanguageSignal(outOfBounds)).toEqual({
      rawCode: 'pt-BR',
      source: 'audio_track_original',
    });
  });

  it('rejects defaultAudioTrackIndex if it points to an auto-dubbed .10 track', () => {
    const poisonedDefault: PlayerMetadataDTO = {
      videoId: 'ddddddddddd',
      channelId: null,
      defaultAudioTrackIndex: 0,
      captionAudioTracks: [{ audioTrackId: 'en-US.10' }, { audioTrackId: 'es-ES.4' }],
      streamingAudioTracks: [
        { id: 'en-US.10', audioIsDefault: true, isAutoDubbed: true },
        { id: 'es-ES.4', audioIsDefault: false },
      ],
      captionTracks: [],
    };
    expect(extractAudioLanguageSignal(poisonedDefault)).toEqual({
      rawCode: 'es-ES',
      source: 'audio_track_original',
    });
  });
});
