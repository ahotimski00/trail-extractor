import { describe, expect, it } from 'vitest';
import type { Polygon } from 'geojson';
import { appReducer, createInitialState } from './appState';
import type { TrailFeature } from '../types/trails';

const square: Polygon = {
  type: 'Polygon',
  coordinates: [
    [
      [0, 0],
      [0.1, 0],
      [0.1, 0.1],
      [0, 0.1],
      [0, 0],
    ],
  ],
};
const trail = { type: 'Feature' } as TrailFeature;

describe('appReducer', () => {
  const start = createInitialState('https://overpass.test');
  const withAoi = appReducer(start, {
    type: 'aoi/set',
    source: 'draw',
    name: 'A',
    geometry: square,
  });

  it('computes area when an AOI is set', () => {
    expect(withAoi.aoi?.areaKm2).toBeGreaterThan(100);
    expect(withAoi.aoi?.id).toBe(1);
  });

  it('drops results that arrive for a replaced AOI', () => {
    const replaced = appReducer(withAoi, {
      type: 'aoi/set',
      source: 'geojson',
      name: 'B',
      geometry: square,
    });
    const late = appReducer(replaced, {
      type: 'query/success',
      aoiId: 1,
      includeTracks: false,
      trails: [trail],
    });
    expect(late.trails).toBeNull();
  });

  it('clears results when the AOI changes', () => {
    const done = appReducer(withAoi, {
      type: 'query/success',
      aoiId: 1,
      includeTracks: false,
      trails: [trail],
    });
    expect(done.trails).toHaveLength(1);
    expect(appReducer(done, { type: 'aoi/clear' }).trails).toBeNull();
  });
});
