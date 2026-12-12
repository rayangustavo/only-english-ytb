import { extractAudioLanguageSignal } from './extractor';
import { normalizeLanguageTag } from './language';
import type { ClassificationResult, PlayerMetadataDTO } from './types';

export function unknownClassification(): ClassificationResult {
  return {
    language: 'unknown',
    rawCode: null,
    source: 'none',
    isReliableAudioSignal: false,
  };
}

export function classifyPlayerMetadata(input: PlayerMetadataDTO): ClassificationResult {
  const signal = extractAudioLanguageSignal(input);
  if (signal.source === 'none' || signal.rawCode === null) {
    return unknownClassification();
  }

  const language = normalizeLanguageTag(signal.rawCode);
  if (language === 'unknown') {
    return unknownClassification();
  }

  return {
    language,
    rawCode: signal.rawCode,
    source: signal.source,
    isReliableAudioSignal: true,
  };
}
