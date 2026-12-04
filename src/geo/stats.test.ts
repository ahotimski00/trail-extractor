import { describe, expect, it } from 'vitest';
import { foldSmallGroups, lineLengthKm, namedTrails, summarizeTrails } from './stats';
import { filterTrails } from '../state/filters';
import type { TrailFeature, TrailType } from '../types/trails';

const trail = (
  id: number,
  highway: TrailType,
  length_km: number,
  surface: string | null,
  name: string | null = null,
): TrailFeature => ({
  type: 'Feature',
  id,
  geometry: {
    type: 'LineString',
    coordinates: [
      [0, 0],
      [1, 0],
    ],
  },
  properties: {
    osm_id: id,
    name,
    highway,
    surface,
    access: null,
    sac_scale: null,
    trail_visibility: null,
    routes: null,
    length_km,
  },
});

const trails = [
  trail(1, 'path', 2, 'dirt', 'Ridge Trail'),
  trail(2, 'path', 3, null, 'Ridge Trail'),
  trail(3, 'footway', 1.5, 'gravel', 'Loop'),
  trail(4, 'steps', 0.1, null),
  trail(5, 'bridleway', 4, 'gravel'),
];

describe('lineLengthKm', () => {
  it('measures great-circle length on Turf’s sphere', () => {
    // One degree along the equator: 2πR/360 with R = 6371.0088 km.
    expect(
      lineLengthKm({
        type: 'LineString',
        coordinates: [
          [0, 0],
          [1, 0],
        ],
      }),
    ).toBeCloseTo(111.195, 2);
  });
});

describe('summarizeTrails', () => {
  const summary = summarizeTrails(trails);

  it('lists distinct route names across trails', () => {
    const withRoutes = [
      { ...trails[0]!, properties: { ...trails[0]!.properties, routes: 'Ridge Route; AL' } },
      { ...trails[1]!, properties: { ...trails[1]!.properties, routes: 'Ridge Route' } },
    ];
    expect(summarizeTrails(withRoutes).routes).toEqual(['AL', 'Ridge Route']);
  });

  it('totals length, segments and distinct names', () => {
    expect(summary.totalKm).toBeCloseTo(10.6, 6);
    expect(summary.count).toBe(5);
    expect(summary.namedCount).toBe(2);
  });

  it('sums length by trail type, longest first', () => {
    expect(summary.byType.map((g) => [g.label, g.km, g.count])).toEqual([
      ['Path', 5, 2],
      ['Bridleway', 4, 1],
      ['Footway', 1.5, 1],
      ['Steps', 0.1, 1],
    ]);
  });

  it('sums length by surface, with missing tags as "unknown"', () => {
    expect(summary.bySurface.map((g) => [g.label, g.km])).toEqual([
      ['gravel', 5.5],
      ['unknown', 3.1],
      ['dirt', 2],
    ]);
  });

  it('handles no trails', () => {
    expect(summarizeTrails([])).toEqual({
      count: 0,
      namedCount: 0,
      totalKm: 0,
      routes: [],
      byType: [],
      bySurface: [],
    });
  });
});

describe('foldSmallGroups', () => {
  it('folds everything past the limit into one Other group', () => {
    const groups = ['a', 'b', 'c', 'd'].map((key, i) => ({ key, label: key, km: 4 - i, count: 1 }));
    expect(foldSmallGroups(groups, 3).map((g) => [g.label, g.km, g.count])).toEqual(
      [
        ['a', 4],
        ['b', 3],
        ['Other (2 surfaces)', 3],
      ].map(([l, k]) => [l, k, l === 'Other (2 surfaces)' ? 2 : 1]),
    );
  });
});

describe('filterTrails', () => {
  it('hides types and unnamed trails, and the stats follow the same list', () => {
    const filtered = filterTrails(trails, { hiddenTypes: ['bridleway'], namedOnly: true });
    expect(filtered.map((t) => t.properties.osm_id)).toEqual([1, 2, 3]);
    expect(summarizeTrails(filtered).totalKm).toBeCloseTo(6.5, 6);
  });
});

describe('namedTrails', () => {
  it('merges segments that share a name and skips unnamed ones', () => {
    expect(namedTrails(trails)).toEqual([
      { name: 'Loop', km: 1.5, osmIds: [3] },
      { name: 'Ridge Trail', km: 5, osmIds: [1, 2] },
    ]);
  });
});
