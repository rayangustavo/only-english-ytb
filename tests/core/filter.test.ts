import { describe, expect, it } from 'vitest';
import { unknownClassification } from '../../src/core/classifier';
import { DEFAULT_FILTER_POLICY, evaluateFilterDecision } from '../../src/core/filter';
import type { ClassificationResult, FilterPolicy } from '../../src/core/types';

function makeClassification(language: ClassificationResult['language']): ClassificationResult {
  if (language === 'unknown') {
    return unknownClassification();
  }
  return {
    language,
    rawCode: language === 'english' ? 'en-US' : language === 'portuguese' ? 'pt-BR' : 'es-ES',
    source: 'audio_track_original',
    isReliableAudioSignal: true,
  };
}

describe('evaluateFilterDecision', () => {
  it('shows english and hides portuguese, other, and unknown in strict mode', () => {
    expect(evaluateFilterDecision(makeClassification('english'), DEFAULT_FILTER_POLICY)).toEqual({
      action: 'show',
      reason: 'allowed_english',
      language: 'english',
    });

    for (const lang of ['portuguese', 'other', 'unknown'] as const) {
      expect(evaluateFilterDecision(makeClassification(lang), DEFAULT_FILTER_POLICY)).toEqual({
        action: 'hide',
        reason: 'hidden_language',
        language: lang,
      });
    }
  });

  it('allows hidden or unknown videos when channel ID or handle is allowlisted', () => {
    const policy: FilterPolicy = {
      mode: 'strict',
      enabled: true,
      allowedChannelIds: ['UCWv7vMbMWH4-V0ZXdmDpPBA', '/@Fireship'],
      blockedChannelIds: [],
    };

    expect(
      evaluateFilterDecision(makeClassification('portuguese'), policy, [
        '/channel/UCWv7vMbMWH4-V0ZXdmDpPBA',
      ]),
    ).toEqual({
      action: 'show',
      reason: 'allowed_channel',
      language: 'portuguese',
    });

    expect(
      evaluateFilterDecision(makeClassification('unknown'), policy, ['@fireship']),
    ).toEqual({
      action: 'show',
      reason: 'allowed_channel',
      language: 'unknown',
    });
  });

  it('hides videos from locally blocked channels even before inspecting individual video audio', () => {
    const policy: FilterPolicy = {
      mode: 'strict',
      enabled: true,
      allowedChannelIds: [],
      blockedChannelIds: ['@canalbr', 'UC0000000000000000000002'],
    };

    expect(
      evaluateFilterDecision(makeClassification('english'), policy, ['/@CanalBR']),
    ).toEqual({
      action: 'hide',
      reason: 'blocked_channel',
      language: 'english',
    });
  });

  it('shows all videos when filtering is disabled', () => {
    const paused: FilterPolicy = {
      mode: 'strict',
      enabled: false,
      allowedChannelIds: [],
      blockedChannelIds: ['@canalbr'],
    };
    expect(
      evaluateFilterDecision(makeClassification('portuguese'), paused, ['@canalbr']),
    ).toEqual({
      action: 'show',
      reason: 'filter_disabled',
      language: 'portuguese',
    });
  });
});
