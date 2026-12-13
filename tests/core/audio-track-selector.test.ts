import { describe, expect, it } from 'vitest';
import {
  findPreferredEnglishTrackId,
  inspectPlayerAudioTrack,
  selectOriginalEnglishAudioTrack,
} from '../../src/core/audio-track-selector';
import { enMultiAudioPtLocale } from '../fixtures/player-metadata';

describe('audio-track-selector', () => {
  it('switches from an auto-dubbed Portuguese track to the original English track', () => {
    const ptAutoDub = { id: 'pt-BR.10', isAutoDubbed: true, displayName: 'Portuguese (auto-dubbed)' };
    const enOriginal = { id: 'en-US.4', isAutoDubbed: false, displayName: 'English original' };

    const selected = selectOriginalEnglishAudioTrack(ptAutoDub, [ptAutoDub, enOriginal]);
    expect(selected).toBe(enOriginal);
  });

  it('handles minified nested YouTube player track objects and xtags', () => {
    const ptAutoDub = {
      j: {
        id: 'pt-BR.10',
        xtags: 'acont=dubbed-auto:lang=pt-BR',
        name: 'Português (dublado automaticamente)',
      },
    };
    const enOriginal = {
      j: {
        id: 'en-US.4',
        xtags: 'acont=original:lang=en-US',
        name: 'Inglês original',
      },
    };

    expect(inspectPlayerAudioTrack(ptAutoDub)).toMatchObject({
      id: 'pt-BR.10',
      language: 'portuguese',
      isAutoDubbed: true,
      isOriginal: false,
    });
    expect(inspectPlayerAudioTrack(enOriginal)).toMatchObject({
      id: 'en-US.4',
      language: 'english',
      isAutoDubbed: false,
      isOriginal: true,
    });

    const selected = selectOriginalEnglishAudioTrack(ptAutoDub, [ptAutoDub, enOriginal]);
    expect(selected).toBe(enOriginal);
  });

  it('prioritizes preferredTrackId when multiple non-auto-dubbed English tracks exist', () => {
    const ptDub = { id: 'pt-BR.10', isAutoDubbed: true };
    const enDescriptive = { id: 'en-US.2', isAutoDubbed: false };
    const enOriginal = { id: 'en-US.4', isAutoDubbed: false };

    const selected = selectOriginalEnglishAudioTrack(
      ptDub,
      [ptDub, enDescriptive, enOriginal],
      'en-US.4',
    );
    expect(selected).toBe(enOriginal);
  });

  it('returns null when already on the original English track or when only one track exists', () => {
    const enOriginal = { id: 'en-US.4', isAutoDubbed: false };
    const ptAutoDub = { id: 'pt-BR.10', isAutoDubbed: true };

    expect(selectOriginalEnglishAudioTrack(enOriginal, [ptAutoDub, enOriginal])).toBeNull();
    expect(selectOriginalEnglishAudioTrack({ id: 'en-US.4' }, [ptAutoDub, enOriginal])).toBeNull();
    expect(selectOriginalEnglishAudioTrack(enOriginal, [enOriginal])).toBeNull();
  });

  it('never selects an English auto-dubbed track', () => {
    const ptOriginal = { id: 'pt-BR.4', isAutoDubbed: false };
    const enAutoDub = { id: 'en-US.10', isAutoDubbed: true };

    expect(selectOriginalEnglishAudioTrack(ptOriginal, [ptOriginal, enAutoDub])).toBeNull();
  });

  it('extracts nested BCP-47 track IDs when top-level id is an opaque YouTube protobuf string', () => {
    const ptAutoDub = {
      id: '251;ChQKBWFjb250EgtkdWJiZWQtYXV0bwoNCgRsYW5nEgVwdC1CUg',
      dc: {
        name: 'Português (BR)',
        id: 'pt-BR.10',
        isDefault: true,
        isAutoDubbed: true,
      },
    };
    const enOriginal = {
      id: '251;ChEKBWFjb250EghvcmlnaW5hbAoICgNkcmMSATEKDQoEbGFuZxIFZW4tVVM',
      dc: {
        name: 'English (US) original',
        id: 'en-US.4',
        isDefault: false,
        isAutoDubbed: false,
      },
    };

    expect(inspectPlayerAudioTrack(enOriginal)).toMatchObject({
      id: 'en-US.4',
      language: 'english',
      isAutoDubbed: false,
      isOriginal: true,
    });
    expect(inspectPlayerAudioTrack(ptAutoDub)).toMatchObject({
      id: 'pt-BR.10',
      language: 'portuguese',
      isAutoDubbed: true,
      isOriginal: false,
    });
    expect(selectOriginalEnglishAudioTrack(ptAutoDub, [ptAutoDub, enOriginal], 'en-US.4')).toBe(
      enOriginal,
    );
  });

  it('extracts preferred original English track ID from PlayerMetadataDTO', () => {
    expect(findPreferredEnglishTrackId(enMultiAudioPtLocale)).toBe('en-US.4');
  });
});
