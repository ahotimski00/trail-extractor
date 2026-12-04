import { describe, expect, it } from 'vitest';
import fixture from './__fixtures__/smallResponse.json';
import { OverpassRuntimeError, overpassToGeoJson } from './convert';

describe('overpassToGeoJson', () => {
  const result = overpassToGeoJson(fixture);

  it('keeps trail ways with geometry and drops roads, nodes, short ways and duplicates', () => {
    expect(result.features.map((f) => f.properties.osm_id)).toEqual([1001, 1002, 1003]);
  });

  it('converts lat/lon objects to lon/lat positions', () => {
    expect(result.features[0]!.geometry).toEqual({
      type: 'LineString',
      coordinates: [
        [-68.25, 44.35],
        [-68.245, 44.355],
        [-68.24, 44.36],
      ],
    });
  });

  it('keeps the selected tags and uses null for missing or blank ones', () => {
    expect(result.features[0]!.properties).toMatchObject({
      osm_id: 1001,
      name: 'Ridge Trail',
      highway: 'path',
      surface: 'rock',
      access: null,
      sac_scale: 'mountain_hiking',
      trail_visibility: 'good',
      routes: 'AL; Ridge Route',
    });
    expect(result.features[1]!.properties.name).toBeNull();
    expect(result.features[1]!.properties.access).toBe('yes');
  });

  it('attaches route names from relations, falling back to ref and skipping unnamed ones', () => {
    expect(result.features.map((f) => f.properties.routes)).toEqual([
      'AL; Ridge Route',
      'AL',
      null,
    ]);
  });

  it('records each way’s length in kilometers', () => {
    expect(result.features[0]!.properties.length_km).toBeGreaterThan(1);
    expect(result.features[0]!.properties.length_km).toBeLessThan(2);
  });

  it('skips null geometry entries', () => {
    expect(result.features[2]!.geometry.coordinates).toHaveLength(2);
  });

  it('returns an empty collection for zero elements', () => {
    expect(overpassToGeoJson({ elements: [] }).features).toEqual([]);
  });

  it('throws on runtime-error remarks and malformed responses', () => {
    expect(() =>
      overpassToGeoJson({ elements: [], remark: 'runtime error: Query timed out in "query"' }),
    ).toThrow(OverpassRuntimeError);
    expect(() => overpassToGeoJson({ foo: 1 })).toThrow(/elements/);
    expect(() => overpassToGeoJson('<html>')).toThrow(/elements/);
  });
});
