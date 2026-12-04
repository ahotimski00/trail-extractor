import { describe, expect, it } from 'vitest';
import type { MultiPolygon, Polygon, Position } from 'geojson';
import { clipLine, clipTrailsToAoi } from './clip';
import type { TrailFeature } from '../types/trails';

const ring = (x0: number, y0: number, x1: number, y1: number): Position[] => [
  [x0, y0],
  [x1, y0],
  [x1, y1],
  [x0, y1],
  [x0, y0],
];
const square: Polygon = { type: 'Polygon', coordinates: [ring(0, 0, 10, 10)] };

const trail = (coordinates: Position[], id = 1): TrailFeature => ({
  type: 'Feature',
  id,
  geometry: { type: 'LineString', coordinates },
  properties: {
    osm_id: id,
    name: 'Test',
    highway: 'path',
    surface: null,
    access: null,
    sac_scale: null,
    trail_visibility: null,
    routes: null,
    length_km: 999,
  },
});

describe('clipLine', () => {
  it('cuts a line that crosses the boundary at the crossing point', () => {
    expect(
      clipLine(
        [
          [-5, 5],
          [5, 5],
        ],
        square,
      ),
    ).toEqual([
      [
        [0, 5],
        [5, 5],
      ],
    ]);
  });

  it('keeps a line that is entirely inside unchanged', () => {
    const coords = [
      [1, 1],
      [2, 3],
      [4, 4],
    ];
    expect(clipLine(coords, square)).toEqual([coords]);
  });

  it('drops a line that is entirely outside', () => {
    expect(
      clipLine(
        [
          [20, 20],
          [30, 30],
        ],
        square,
      ),
    ).toEqual([]);
  });

  it('splits a line that leaves and re-enters into two pieces', () => {
    const pieces = clipLine(
      [
        [2, 2],
        [12, 2],
        [12, 8],
        [2, 8],
      ],
      square,
    );
    expect(pieces).toEqual([
      [
        [2, 2],
        [10, 2],
      ],
      [
        [10, 8],
        [2, 8],
      ],
    ]);
  });

  it('treats holes as outside', () => {
    const withHole: Polygon = {
      type: 'Polygon',
      coordinates: [ring(0, 0, 10, 10), ring(4, 4, 6, 6)],
    };
    expect(
      clipLine(
        [
          [3, 5],
          [7, 5],
        ],
        withHole,
      ),
    ).toEqual([
      [
        [3, 5],
        [4, 5],
      ],
      [
        [6, 5],
        [7, 5],
      ],
    ]);
    expect(
      clipLine(
        [
          [4.5, 5],
          [5.5, 5],
        ],
        withHole,
      ),
    ).toEqual([]);
  });
});

describe('clipTrailsToAoi', () => {
  it('returns LineStrings, MultiLineStrings and drops outside trails, keeping properties', () => {
    const result = clipTrailsToAoi(
      [
        trail(
          [
            [-5, 5],
            [5, 5],
          ],
          1,
        ),
        trail(
          [
            [2, 2],
            [12, 2],
            [12, 8],
            [2, 8],
          ],
          2,
        ),
        trail(
          [
            [50, 50],
            [60, 60],
          ],
          3,
        ),
      ],
      square,
    );
    expect(result.map((t) => [t.properties.osm_id, t.geometry.type])).toEqual([
      [1, 'LineString'],
      [2, 'MultiLineString'],
    ]);
  });

  it('recomputes the length of clipped trails and keeps it for untouched ones', () => {
    const inside = trail([
      [1, 1],
      [2, 2],
    ]);
    const crossing = trail([
      [-1, 5],
      [1, 5],
    ]);
    const [a, b] = clipTrailsToAoi([inside, crossing], square);
    expect(a).toBe(inside);
    // 1 degree of longitude at 5 degrees north is about 110.8 km on Turf's sphere.
    expect(b!.properties.length_km).toBeCloseTo(110.8, 0);
  });

  it('clips against every part of a MultiPolygon AOI', () => {
    const twoParts: MultiPolygon = {
      type: 'MultiPolygon',
      coordinates: [[ring(0, 0, 10, 10)], [ring(20, 0, 30, 10)]],
    };
    const [result] = clipTrailsToAoi(
      [
        trail([
          [5, 5],
          [25, 5],
        ]),
      ],
      twoParts,
    );
    expect(result?.geometry).toEqual({
      type: 'MultiLineString',
      coordinates: [
        [
          [5, 5],
          [10, 5],
        ],
        [
          [20, 5],
          [25, 5],
        ],
      ],
    });
  });
});
