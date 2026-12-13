import { DEFAULT_FILTER_POLICY } from './filter';
import { normalizeChannelKey } from './language';
import { sanitizeMetricsState } from './metrics';
import type { FilterPolicy, LocalBackupPayloadV1, ValidatedBackupData } from './types';

export const BACKUP_FORMAT = 'only-english-ytb-backup';
export const BACKUP_VERSION = 1;
export const MAX_BACKUP_BYTES = 512 * 1024;

const MAX_CHANNEL_LIST_SIZE = 500;
const VIDEO_ID_PATTERN = /^[A-Za-z0-9_-]{11}$/;

export type BackupParseResult =
  | { ok: true; data: ValidatedBackupData }
  | { ok: false; error: string };

function sanitizeChannelList(raw: unknown): string[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of raw) {
    if (typeof item !== 'string' || item.length > 128) {
      continue;
    }
    const normalized = normalizeChannelKey(item);
    if (normalized !== null && !seen.has(normalized)) {
      seen.add(normalized);
      out.push(normalized);
    }
    if (out.length >= MAX_CHANNEL_LIST_SIZE) {
      break;
    }
  }
  return out;
}

function sanitizeBackupSettings(raw: unknown): FilterPolicy | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return null;
  }
  const obj = raw as Record<string, unknown>;
  const allowedChannelIds = sanitizeChannelList(obj.allowedChannelIds);
  const allowedSet = new Set(allowedChannelIds);
  const blockedChannelIds = sanitizeChannelList(obj.blockedChannelIds).filter(
    (id) => !allowedSet.has(id),
  );
  return {
    mode: 'strict',
    enabled: typeof obj.enabled === 'boolean' ? obj.enabled : DEFAULT_FILTER_POLICY.enabled,
    enableInlineReplacements:
      typeof obj.enableInlineReplacements === 'boolean'
        ? obj.enableInlineReplacements
        : DEFAULT_FILTER_POLICY.enableInlineReplacements,
    showInlineDismissButton:
      typeof obj.showInlineDismissButton === 'boolean'
        ? obj.showInlineDismissButton
        : DEFAULT_FILTER_POLICY.showInlineDismissButton,
    forceOriginalEnglishAudio:
      typeof obj.forceOriginalEnglishAudio === 'boolean'
        ? obj.forceOriginalEnglishAudio
        : DEFAULT_FILTER_POLICY.forceOriginalEnglishAudio,
    autoSkipNonEnglishShorts:
      typeof obj.autoSkipNonEnglishShorts === 'boolean'
        ? obj.autoSkipNonEnglishShorts
        : DEFAULT_FILTER_POLICY.autoSkipNonEnglishShorts,
    allowedChannelIds,
    blockedChannelIds,
  };
}

function sanitizeChannelHitsRecord(raw: unknown): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return out;
  }
  let count = 0;
  for (const [channelKey, value] of Object.entries(raw as Record<string, unknown>)) {
    if (count >= MAX_CHANNEL_LIST_SIZE) {
      break;
    }
    const normalized = normalizeChannelKey(channelKey);
    if (!normalized || !Array.isArray(value)) {
      continue;
    }
    const ids: string[] = [];
    for (const id of value) {
      if (typeof id === 'string' && VIDEO_ID_PATTERN.test(id) && !ids.includes(id)) {
        ids.push(id);
      }
      if (ids.length >= 4) {
        break;
      }
    }
    if (ids.length > 0) {
      out[normalized] = ids;
      count += 1;
    }
  }
  return out;
}

export function serializeBackup(payload: LocalBackupPayloadV1): string {
  return JSON.stringify(payload, null, 2);
}

export function parseAndValidateBackup(rawText: string): BackupParseResult {
  if (typeof rawText !== 'string' || rawText.trim().length === 0) {
    return { ok: false, error: 'Arquivo de backup vazio.' };
  }
  if (rawText.length > MAX_BACKUP_BYTES) {
    return { ok: false, error: 'Arquivo excede o limite de 512 KB.' };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return { ok: false, error: 'JSON inválido.' };
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { ok: false, error: 'Estrutura de backup inválida.' };
  }

  const obj = parsed as Record<string, unknown>;
  if (obj.format !== BACKUP_FORMAT) {
    return { ok: false, error: 'Formato de backup não reconhecido.' };
  }
  if (obj.version !== BACKUP_VERSION) {
    return { ok: false, error: 'Versão de backup não suportada.' };
  }

  const settings = sanitizeBackupSettings(obj.settings);
  if (!settings) {
    return { ok: false, error: 'Configurações ausentes ou inválidas no backup.' };
  }

  const englishChannelHits = sanitizeChannelHitsRecord(obj.englishChannelHits);
  const metrics = sanitizeMetricsState(obj.metrics);

  return {
    ok: true,
    data: {
      settings,
      englishChannelHits,
      metrics,
    },
  };
}
