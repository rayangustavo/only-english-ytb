import { describe, expect, it } from 'vitest';
import {
  extractLanguageFromTrackId,
  getTrackTypeCode,
  normalizeChannelKey,
  normalizeLanguageTag,
} from '../../src/core/language';

describe('normalizeLanguageTag', () => {
  it('classifies English BCP-47 variants as english', () => {
    for (const code of ['en', 'en-US', 'en-GB', 'EN_au', ' en-CA ']) {
      expect(normalizeLanguageTag(code)).toBe('english');
    }
  });

  it('classifies Portuguese BCP-47 variants as portuguese', () => {
    for (const code of ['pt', 'pt-BR', 'pt-PT', 'PT', 'pt_br']) {
      expect(normalizeLanguageTag(code)).toBe('portuguese');
    }
  });

  it('classifies other valid ISO 639 codes as other', () => {
    for (const code of ['es', 'es-419', 'fr-FR', 'de', 'ja', 'zh-Hans', 'hi', 'fil']) {
      expect(normalizeLanguageTag(code)).toBe('other');
    }
  });

  it('classifies missing, undetermined, or malformed tags as unknown', () => {
    for (const code of [null, undefined, '', '   ', 'und', 'zxx', 'mul', '123', 'e', 'english']) {
      expect(normalizeLanguageTag(code)).toBe('unknown');
    }
  });
});

describe('track ID helpers', () => {
  it('splits BCP-47 language prefix and track type suffix', () => {
    expect(extractLanguageFromTrackId('en-US.4')).toBe('en-US');
    expect(getTrackTypeCode('en-US.4')).toBe('4');
    expect(extractLanguageFromTrackId('pt-BR.10')).toBe('pt-BR');
    expect(getTrackTypeCode('pt-BR.10')).toBe('10');
    expect(extractLanguageFromTrackId('en')).toBe('en');
    expect(getTrackTypeCode('en')).toBeNull();
  });
});

describe('normalizeChannelKey', () => {
  it('normalizes canonical channel URLs, handles, and IDs consistently', () => {
    expect(normalizeChannelKey('UCWv7vMbMWH4-V0ZXdmDpPBA')).toBe('UCWv7vMbMWH4-V0ZXdmDpPBA');
    expect(normalizeChannelKey('/channel/UCWv7vMbMWH4-V0ZXdmDpPBA')).toBe(
      'UCWv7vMbMWH4-V0ZXdmDpPBA',
    );
    expect(normalizeChannelKey('https://www.youtube.com/channel/UCWv7vMbMWH4-V0ZXdmDpPBA/videos')).toBe(
      'UCWv7vMbMWH4-V0ZXdmDpPBA',
    );
    expect(normalizeChannelKey('/@ProgrammingWithMosh')).toBe('@programmingwithmosh');
    expect(normalizeChannelKey('@ProgrammingWithMosh')).toBe('@programmingwithmosh');
    expect(normalizeChannelKey('https://www.youtube.com/@Fireship/videos?view=0')).toBe('@fireship');
    expect(normalizeChannelKey('')).toBeNull();
  });
});
