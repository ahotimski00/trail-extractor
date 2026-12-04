import { describe, expect, it } from 'vitest';
import type { Feature, Geometry, Polygon } from 'geojson';
import { appReducer, createInitialState } from '../state/appState';
import { aoiFromFeatures, featureLabel, MAX_PARTS } from './aoiFromFeatures';

const box = (x: number, size: number): Polygon => ({
  type: 'Polygon',
  coordinates: [
    [
      [x, 0],
      [x + size, 0],
      [x + size, size],
      [x, size],
      [x, 0],
    ],
  ],
});
const feature = (
  geometry: Geometry,
  properties: Record<string, unknown> = {},
): Feature<Geometry> => ({
  type: 'Feature',
  geometry,
  properties,
});

describe('featureLabel', () => {
  it('prefers name-like attributes, then ids, then a numbered fallback', () => {
    expect(featureLabel({ OWNER: 'x', Name: 'North Woods' }, 0)).toBe('North Woods');
    expect(featureLabel({ UNIT_NAME: 'Acadia', acres: 3 }, 0)).toBe('Acadia');
    expect(featureLabel({ parcel_id: 1042 }, 0)).toBe('1042');
    expect(featureLabel({ name: '  ' }, 2)).toBe('Polygon 3');
    expect(featureLabel(null, 0)).toBe('Polygon 1');
  });
});

describe('pickable parts', () => {
  it('offers one part per polygon feature, in file order, with distinct labels', () => {
    const result = aoiFromFeatures([
      feature(box(0, 0.01), { name: 'Lot A' }),
      feature(box(1, 0.02), { name: 'Lot A' }),
      feature(box(2, 0.03)),
    ]);
    expect(result.parts.map((p) => p.label)).toEqual(['Lot A', 'Lot A (2)', 'Polygon 3']);
    expect(result.parts[1]!.areaKm2).toBeGreaterThan(result.parts[0]!.areaKm2);
  });

  it('offers the pieces of a single multipart feature, largest first', () => {
    const multi = {
      type: 'MultiPolygon' as const,
      coordinates: [box(0, 0.01).coordinates, box(1, 0.03).coordinates],
    };
    const result = aoiFromFeatures([feature(multi, { name: 'Park' })]);
    expect(result.parts.map((p) => p.label)).toEqual(['Part 1', 'Part 2']);
    expect(result.parts[0]!.areaKm2).toBeGreaterThan(result.parts[1]!.areaKm2);
  });

  it('offers nothing for a single polygon', () => {
    expect(aoiFromFeatures([feature(box(0, 0.01))]).parts).toEqual([]);
  });

  it('lists at most the largest MAX_PARTS polygons', () => {
    const many = Array.from({ length: MAX_PARTS + 5 }, (_, i) => feature(box(i, 0.001 * (i + 1))));
    const { parts } = aoiFromFeatures(many);
    expect(parts).toHaveLength(MAX_PARTS);
    expect(parts.some((p) => p.label === 'Polygon 1')).toBe(false);
  });
});

describe('choosing a part', () => {
  const upload = aoiFromFeatures([
    feature(box(0, 0.01), { name: 'Lot A' }),
    feature(box(1, 0.02), { name: 'Lot B' }),
  ]);
  const start = appReducer(createInitialState('https://overpass.test'), {
    type: 'aoi/set',
    source: 'geojson',
    name: 'parcels',
    geometry: upload.geometry,
    parts: upload.parts,
  });

  it('switches the AOI to the chosen polygon and back to all, as new areas', () => {
    const lotB = appReducer(start, { type: 'aoi/choose', index: 1 });
    expect(lotB.aoi?.name).toBe('parcels: Lot B');
    expect(lotB.aoi?.areaKm2).toBeCloseTo(upload.parts[1]!.areaKm2, 6);
    expect(lotB.aoi?.id).not.toBe(start.aoi?.id);

    const all = appReducer(lotB, { type: 'aoi/choose', index: null });
    expect(all.aoi?.name).toBe('parcels');
    expect(all.aoi?.areaKm2).toBeCloseTo(start.aoi!.areaKm2, 6);
    expect(all.aoi?.choices?.selected).toBeNull();
  });

  it('ignores an index that does not exist', () => {
    expect(appReducer(start, { type: 'aoi/choose', index: 9 })).toBe(start);
  });
});
