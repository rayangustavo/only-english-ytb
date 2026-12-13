import { describe, expect, it } from 'vitest';
import {
  BACKUP_FORMAT,
  BACKUP_VERSION,
  MAX_BACKUP_BYTES,
  parseAndValidateBackup,
  serializeBackup,
} from '../../src/core/backup';
import { DEFAULT_FILTER_POLICY } from '../../src/core/filter';

describe('backup', () => {
  it('serializes and validates a well-formed v1 backup payload', () => {
    const json = serializeBackup({
      format: BACKUP_FORMAT,
      version: BACKUP_VERSION,
      exportedAt: '2026-06-20T12:00:00.000Z',
      settings: {
        ...DEFAULT_FILTER_POLICY,
        autoSkipNonEnglishShorts: true,
        allowedChannelIds: ['/@Veritasium', 'UCWv7vMbMWH4-V0ZXdmDpPBA'],
        blockedChannelIds: ['/@CanalBR', '@veritasium'],
      },
      englishChannelHits: {
        '/@Fireship': ['aaaaaaaaaaa', 'bbbbbbbbbbb', 'bad'],
      },
      metrics: {
        days: [{ date: '2026-06-20', englishCount: 8, nonEnglishCount: 2 }],
        seenTodayDate: '2026-06-20',
        seenTodayVideoIds: ['aaaaaaaaaaa'],
      },
    });

    const parsed = parseAndValidateBackup(json);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) {
      return;
    }
    expect(parsed.data.settings).toEqual({
      mode: 'strict',
      enabled: true,
      enableInlineReplacements: true,
      showInlineDismissButton: true,
      forceOriginalEnglishAudio: true,
      autoSkipNonEnglishShorts: true,
      allowedChannelIds: ['@veritasium', 'UCWv7vMbMWH4-V0ZXdmDpPBA'],
      blockedChannelIds: ['@canalbr'],
    });
    expect(parsed.data.englishChannelHits).toEqual({
      '@fireship': ['aaaaaaaaaaa', 'bbbbbbbbbbb'],
    });
    expect(parsed.data.metrics.days).toEqual([
      { date: '2026-06-20', englishCount: 8, nonEnglishCount: 2 },
    ]);
  });

  it('rejects empty, oversized, malformed, wrong-format, or unsupported-version backups', () => {
    expect(parseAndValidateBackup('').ok).toBe(false);
    expect(parseAndValidateBackup('{not json').ok).toBe(false);
    expect(parseAndValidateBackup('x'.repeat(MAX_BACKUP_BYTES + 1)).ok).toBe(false);
    expect(
      parseAndValidateBackup(JSON.stringify({ format: 'other', version: 1, settings: {} })).ok,
    ).toBe(false);
    expect(
      parseAndValidateBackup(
        JSON.stringify({ format: BACKUP_FORMAT, version: 99, settings: {} }),
      ).ok,
    ).toBe(false);
    expect(
      parseAndValidateBackup(
        JSON.stringify({ format: BACKUP_FORMAT, version: 1, settings: null }),
      ).ok,
    ).toBe(false);
  });
});
