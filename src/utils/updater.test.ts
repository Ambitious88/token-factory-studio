import { describe, expect, it } from 'vitest';
import { compareSemver, createMockUpdateResult, parseCatalogPatchJson, parseRemoteRelease, shouldRunScheduledCatalogSync } from './updater';

describe('updater utilities', () => {
  it('compares SemVer strings accurately', () => {
    expect(compareSemver('1.2.0', '1.1.9')).toBe(1);
    expect(compareSemver('v1.10.0', 'v1.2.0')).toBe(1);
    expect(compareSemver('1.2.0', 'v1.2.0')).toBe(0);
    expect(compareSemver('1.0.5', '1.2.0')).toBe(-1);
    expect(compareSemver('2.0.0-beta.1', '1.9.9')).toBe(1);
  });

  it('parses standard version.json manifests', () => {
    const parsed = parseRemoteRelease({
      version: 'v1.3.0',
      releaseDate: '2026-12-28',
      releaseNotes: ['新增 DeepSeek-V5 支持', '优化液冷机柜布局'],
      windowsExeUrl: 'https://example.com/TokenFactory-1.3.0-Setup.exe',
      catalogPatchUrl: 'https://example.com/catalog-patch.json',
    });
    expect(parsed.sourceType).toBe('manifest');
    expect(parsed.version).toBe('1.3.0');
    expect(parsed.releaseNotes.length).toBe(2);
    expect(parsed.windowsExeUrl).toContain('.exe');
    expect(parsed.catalogPatchUrl).toContain('catalog-patch.json');
  });

  it('parses GitHub Releases API payloads and extracts .exe and catalog assets', () => {
    const parsed = parseRemoteRelease({
      tag_name: 'v1.4.0',
      published_at: '2027-01-10T08:00:00Z',
      html_url: 'https://github.com/acme/token-factory-studio/releases/tag/v1.4.0',
      body: '- 支持新显卡 B300\n- 修复若干导出格式问题',
      assets: [
        {
          name: 'TokenFactory-Studio-1.4.0.exe',
          browser_download_url: 'https://github.com/acme/token-factory-studio/releases/download/v1.4.0/TokenFactory-Studio-1.4.0.exe',
        },
        {
          name: 'TokenFactory-Studio-1.4.0-arm64.dmg',
          browser_download_url: 'https://github.com/acme/token-factory-studio/releases/download/v1.4.0/TokenFactory-Studio-1.4.0-arm64.dmg',
        },
        {
          name: 'TokenFactory-Studio-1.4.0-x64.dmg',
          browser_download_url: 'https://github.com/acme/token-factory-studio/releases/download/v1.4.0/TokenFactory-Studio-1.4.0-x64.dmg',
        },
        {
          name: 'catalog-patch-202701.json',
          browser_download_url: 'https://github.com/acme/token-factory-studio/releases/download/v1.4.0/catalog-patch-202701.json',
        },
      ],
    });
    expect(parsed.sourceType).toBe('github');
    expect(parsed.version).toBe('1.4.0');
    expect(parsed.releaseDate).toBe('2027-01-10');
    expect(parsed.windowsExeUrl).toContain('TokenFactory-Studio-1.4.0.exe');
    expect(parsed.macDmgUrl).toContain('TokenFactory-Studio-1.4.0-arm64.dmg');
    expect(parsed.macArm64DmgUrl).toContain('TokenFactory-Studio-1.4.0-arm64.dmg');
    expect(parsed.macX64DmgUrl).toContain('TokenFactory-Studio-1.4.0-x64.dmg');
    expect(parsed.catalogPatchUrl).toContain('catalog-patch-202701.json');
    expect(parsed.releaseNotes).toContain('支持新显卡 B300');
  });

  it('generates a mock update version strictly newer than currentVersion', () => {
    const mock = createMockUpdateResult('1.3.2');
    expect(mock.status).toBe('update_available');
    expect(mock.remote?.version).toBe('1.3.3');
    expect(compareSemver(mock.remote!.version, '1.3.2')).toBe(1);
  });

  it('parses catalog patch JSON and marks entries as custom', () => {
    const payload = parseCatalogPatchJson(
      JSON.stringify({
        patchVersion: '2026.12.2',
        models: [
          {
            id: 'deepseek-v5-preview',
            name: 'DeepSeek-V5 Preview',
            vendor: 'DeepSeek',
            totalParamsB: 800,
            activeParamsB: 32,
            isMoE: true,
            kvType: 'CSA2',
            kvBytesPerTokenFp16: 1600,
            maxContextK: 1000,
            supportedPrecisions: ['FP4', 'FP8'],
            defaultPrecision: 'FP4',
            recommendedEngine: 'SGLang',
            description: 'Patch test model',
          },
        ],
        servers: [],
      })
    );
    expect(payload.patchVersion).toBe('2026.12.2');
    expect(payload.models.length).toBe(1);
    expect(payload.models[0].isCustom).toBe(true);
  });

  it('accepts empty baseline catalog-latest.json with patchVersion and schedules periodic sync', () => {
    const empty = parseCatalogPatchJson(JSON.stringify({ patchVersion: '2026.12.22', models: [], servers: [] }));
    expect(empty.patchVersion).toBe('2026.12.22');
    expect(empty.models.length).toBe(0);

    const base = {
      updateUrl: './version.json',
      autoCheckOnStart: true,
      autoSyncCatalog: true,
      catalogSyncIntervalHours: 24 as const,
      catalogSyncUrl: './catalog-latest.json',
    };
    const now = Date.now();
    expect(shouldRunScheduledCatalogSync(base, now)).toBe(true);
    expect(shouldRunScheduledCatalogSync({ ...base, lastCatalogSyncedAt: now - 3600 * 1000 }, now)).toBe(false);
    expect(shouldRunScheduledCatalogSync({ ...base, lastCatalogSyncedAt: now - 25 * 3600 * 1000 }, now)).toBe(true);
    expect(shouldRunScheduledCatalogSync({ ...base, autoSyncCatalog: false }, now)).toBe(false);
  });
});
