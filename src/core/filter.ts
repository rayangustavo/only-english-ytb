import { normalizeChannelKey } from './language';
import type { ClassificationResult, FilterDecision, FilterPolicy } from './types';

export const DEFAULT_FILTER_POLICY: FilterPolicy = {
  mode: 'strict',
  enabled: true,
  allowedChannelIds: [],
  blockedChannelIds: [],
};

function hasNormalizedMatch(
  list: readonly string[],
  candidates: readonly string[],
): boolean {
  if (list.length === 0 || candidates.length === 0) {
    return false;
  }
  const normalizedList = new Set<string>();
  for (const entry of list) {
    const normalized = normalizeChannelKey(entry);
    if (normalized !== null) {
      normalizedList.add(normalized);
    }
  }
  for (const key of candidates) {
    const normalized = normalizeChannelKey(key);
    if (normalized !== null && normalizedList.has(normalized)) {
      return true;
    }
  }
  return false;
}

export function evaluateFilterDecision(
  classification: ClassificationResult,
  policy: FilterPolicy,
  channelKeys: readonly string[] = [],
): FilterDecision {
  if (!policy.enabled) {
    return {
      action: 'show',
      reason: 'filter_disabled',
      language: classification.language,
    };
  }

  if (hasNormalizedMatch(policy.allowedChannelIds, channelKeys)) {
    return {
      action: 'show',
      reason: 'allowed_channel',
      language: classification.language,
    };
  }

  if (hasNormalizedMatch(policy.blockedChannelIds, channelKeys)) {
    return {
      action: 'hide',
      reason: 'blocked_channel',
      language: classification.language,
    };
  }

  if (classification.language === 'english') {
    return {
      action: 'show',
      reason: 'allowed_english',
      language: 'english',
    };
  }

  return {
    action: 'hide',
    reason: 'hidden_language',
    language: classification.language,
  };
}
