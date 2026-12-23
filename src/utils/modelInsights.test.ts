import { describe, expect, it } from 'vitest';
import { BUILTIN_MODELS } from '../data/catalog';
import { CLOSED_SOURCE_MODELS } from '../data/closedSourceModels';
import { buildCatalogExportJson, getModelProfile } from './modelInsights';

describe('modelInsights', () => {
  it('generates complete profiles for all built-in models across all 10 modalities', () => {
    expect(BUILTIN_MODELS.length).toBeGreaterThanOrEqual(56);

    for (const model of BUILTIN_MODELS) {
      const profile = getModelProfile(model);
      expect(profile.scenarios.length).toBeGreaterThanOrEqual(3);
      expect(profile.highlights.length).toBeGreaterThanOrEqual(2);
      expect(profile.deploymentAdvice.length).toBeGreaterThan(10);
      expect(profile.vramTable.length).toBe(model.supportedPrecisions.length);
      expect(profile.vramTable.some((v) => v.isDefault)).toBe(true);
      for (const row of profile.vramTable) {
        expect(row.weightVramGB).toBeGreaterThan(0);
        expect(row.minHardwareHint.length).toBeGreaterThan(0);
      }
    }
  });

  it('builds valid catalog export JSON for hot-update templates', () => {
    const json = buildCatalogExportJson(BUILTIN_MODELS.slice(0, 2), []);
    const parsed = JSON.parse(json) as { patchVersion: string; models: unknown[]; servers: unknown[] };
    expect(parsed.patchVersion).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(parsed.models.length).toBe(2);
    expect(Array.isArray(parsed.servers)).toBe(true);
  });

  it('generates API-only profiles for all latest closed-source models with valid open-source alternatives and unique IDs', () => {
    expect(CLOSED_SOURCE_MODELS.length).toBe(30);
    const openIds = new Set(BUILTIN_MODELS.map((m) => m.id));
    expect(openIds.size).toBe(BUILTIN_MODELS.length);

    const closedIds = new Set<string>();
    for (const model of CLOSED_SOURCE_MODELS) {
      expect(closedIds.has(model.id), `Duplicate closed model ID: ${model.id}`).toBe(false);
      expect(openIds.has(model.id), `Closed model ID collides with open catalog: ${model.id}`).toBe(false);
      closedIds.add(model.id);
      expect(model.isClosedSource).toBe(true);
      expect(model.apiPricingHint).toBeTruthy();
      const profile = getModelProfile(model);
      expect(profile.vramTable.length).toBe(0);
      expect(profile.scenarios.length).toBeGreaterThanOrEqual(3);
      expect(profile.recommendedCompanionIds.length).toBeGreaterThanOrEqual(1);
      for (const altId of model.openSourceAlternatives ?? []) {
        expect(openIds.has(altId), `Missing alt ${altId} for ${model.id}`).toBe(true);
      }
    }
  });
});
