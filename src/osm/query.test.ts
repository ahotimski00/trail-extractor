import { describe, expect, it } from 'vitest';
import type { Polygon, Position } from 'geojson';
import { buildTrailQuery, toPolyFilter } from './query';
import { queryRings, vertexCount } from '../geo/queryPolygon';
import { pointInRing } from '../geo/rings';

const square: Polygon = {
  type: 'Polygon',
  coordinates: [
    [
      [-68.3, 44.3],
      [-68.2, 44.3],
      [-68.2, 44.4],
      [-68.3, 44.4],
      [-68.3, 44.3],
    ],
  ],
};

/** A wiggly circle with many vertices, like a detailed uploaded boundary. */
function detailedPolygon(vertices: number): Polygon {
  const ring: Position[] = [];
  for (let i = 0; i < vertices; i++) {
    const angle = (i / vertices) * 2 * Math.PI;
    const r = 0.1 + 0.01 * Math.sin(angle * 37);
    ring.push([-68.25 + r * Math.cos(angle), 44.35 + r * Math.sin(angle)]);
  }
  ring.push(ring[0]!);
  return { type: 'Polygon', coordinates: [ring] };
}

describe('toPolyFilter', () => {
  it('writes "lat lon" pairs and drops the closing vertex', () => {
    expect(
      toPolyFilter([
        [-68.3, 44.3],
        [-68.2, 44.3],
        [-68.2, 44.4],
        [-68.3, 44.3],
      ]),
    ).toBe('44.300000 -68.300000 44.300000 -68.200000 44.400000 -68.200000');
  });
});

describe('buildTrailQuery', () => {
  it('builds a JSON query for trail ways with geometry output', () => {
    const query = buildTrailQuery(square, { includeTracks: false });
    expect(query).toBe(
      [
        '[out:json][timeout:90];',
        '(',
        '  way["highway"~"^(path|footway|bridleway|cycleway|steps)$"](poly:"44.300000 -68.300000 44.300000 -68.200000 44.400000 -68.200000 44.400000 -68.300000");',
        ')->.trails;',
        '.trails out geom;',
        'rel(bw.trails)["type"="route"]["route"~"^(hiking|foot|walking)$"];',
        'out body;',
      ].join('\n'),
    );
  });

  it('adds track when the toggle is on', () => {
    expect(buildTrailQuery(square, { includeTracks: true })).toContain(
      '"^(path|footway|bridleway|cycleway|steps|track)$"',
    );
  });

  it('writes one poly clause per part of a MultiPolygon', () => {
    const other = square.coordinates[0]!.map(([x, y]) => [x! + 1, y!]);
    const query = buildTrailQuery(
      { type: 'MultiPolygon', coordinates: [square.coordinates, [other]] },
      { includeTracks: false },
    );
    expect(query.match(/\(poly:/g)).toHaveLength(2);
  });
});

describe('queryRings', () => {
  it('returns small polygons unchanged, without holes', () => {
    const withHole: Polygon = {
      type: 'Polygon',
      coordinates: [
        square.coordinates[0]!,
        [
          [-68.26, 44.34],
          [-68.24, 44.34],
          [-68.24, 44.36],
          [-68.26, 44.34],
        ],
      ],
    };
    expect(queryRings(withHole)).toEqual([square.coordinates[0]]);
  });

  it('simplifies detailed polygons to the vertex budget while still covering them', () => {
    const detailed = detailedPolygon(3000);
    const rings = queryRings(detailed, 200);
    expect(vertexCount(rings)).toBeLessThanOrEqual(200);
    const covered = detailed.coordinates[0]!.every((p) => rings.some((r) => pointInRing(p, r)));
    expect(covered).toBe(true);
  });
});
