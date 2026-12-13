import { normalizeChannelKey } from './language';
import type { ClassificationResult, FilterDecision, FilterPolicy } from './types';

export const DEFAULT_FILTER_POLICY: FilterPolicy = {
  mode: 'strict',
  enabled: true,
  enableInlineReplacements: true,
  showInlineDismissButton: true,
  forceOriginalEnglishAudio: true,
  autoSkipNonEnglishShorts: false,
  allowedChannelIds: [],
  blockedChannelIds: [],
};

export interface CompiledFilterPolicy {
  readonly mode: 'strict';
  readonly enabled: boolean;
  readonly allowedSet: ReadonlySet<string>;
  readonly blockedSet: ReadonlySet<string>;
}

function buildNormalizedSet(list: readonly string[]): Set<string> {
  const set = new Set<string>();
  for (const entry of list) {
    const normalized = normalizeChannelKey(entry);
    if (normalized !== null) {
      set.add(normalized);
    }
  }
  return set;
}

export function compileFilterPolicy(policy: FilterPolicy): CompiledFilterPolicy {
  return {
    mode: policy.mode,
    enabled: policy.enabled,
    allowedSet: buildNormalizedSet(policy.allowedChannelIds),
    blockedSet: buildNormalizedSet(policy.blockedChannelIds),
  };
}

export function matchesChannelSet(
  set: ReadonlySet<string>,
  candidates: readonly string[],
): boolean {
  if (set.size === 0 || candidates.length === 0) {
    return false;
  }
  for (const key of candidates) {
    if (set.has(key)) {
      return true;
    }
    const normalized = normalizeChannelKey(key);
    if (normalized !== null && set.has(normalized)) {
      return true;
    }
  }
  return false;
}

export function evaluateCompiledFilterDecision(
  classification: ClassificationResult,
  compiled: CompiledFilterPolicy,
  channelKeys: readonly string[] = [],
): FilterDecision {
  if (!compiled.enabled) {
    return {
      action: 'show',
      reason: 'filter_disabled',
      language: classification.language,
    };
  }

  if (matchesChannelSet(compiled.allowedSet, channelKeys)) {
    return {
      action: 'show',
      reason: 'allowed_channel',
      language: classification.language,
    };
  }

  if (matchesChannelSet(compiled.blockedSet, channelKeys)) {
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

export function evaluateFilterDecision(
  classification: ClassificationResult,
  policy: FilterPolicy,
  channelKeys: readonly string[] = [],
): FilterDecision {
  return evaluateCompiledFilterDecision(classification, compileFilterPolicy(policy), channelKeys);
}
