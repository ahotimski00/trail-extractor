import { describe, expect, it } from 'vitest';
import type { Position } from 'geojson';
import { geoJsonToRings, ringsToGeoJson, signedRingArea } from './rings';

const square = (x: number, y: number, size: number, clockwise: boolean): Position[] => {
  const ccw: Position[] = [
    [x, y],
    [x + size, y],
    [x + size, y + size],
    [x, y + size],
    [x, y],
  ];
  return clockwise ? [...ccw].reverse() : ccw;
};

describe('ringsToGeoJson', () => {
  it('returns null for degenerate input', () => {
    expect(ringsToGeoJson([])).toBeNull();
    expect(
      ringsToGeoJson([
        [
          [0, 0],
          [1, 1],
        ],
      ]),
    ).toBeNull();
  });

  it('closes an open ring and orients it counter-clockwise', () => {
    const open = square(0, 0, 1, true).slice(0, 4);
    const result = ringsToGeoJson([open]);
    expect(result?.type).toBe('Polygon');
    const ring = result?.type === 'Polygon' ? result.coordinates[0]! : [];
    expect(ring).toHaveLength(5);
    expect(signedRingArea(ring)).toBeGreaterThan(0);
  });

  it('detects holes by nesting regardless of winding', () => {
    // Both rings clockwise: winding alone would call them two outers.
    const result = ringsToGeoJson([square(0, 0, 10, true), square(2, 2, 2, true)]);
    expect(result?.type).toBe('Polygon');
    if (result?.type !== 'Polygon') return;
    expect(result.coordinates).toHaveLength(2);
    expect(signedRingArea(result.coordinates[0]!)).toBeGreaterThan(0);
    expect(signedRingArea(result.coordinates[1]!)).toBeLessThan(0);
  });

  it('builds a MultiPolygon from separate outers, with an island inside a hole', () => {
    const result = ringsToGeoJson([
      square(0, 0, 10, true), // outer
      square(2, 2, 6, false), // hole
      square(4, 4, 2, true), // island in the hole: new outer
      square(20, 0, 1, true), // separate outer
    ]);
    expect(result?.type).toBe('MultiPolygon');
    if (result?.type !== 'MultiPolygon') return;
    expect(result.coordinates.map((p) => p.length).sort()).toEqual([1, 1, 2]);
  });
});

describe('geoJsonToRings', () => {
  it('orients outer rings clockwise and holes counter-clockwise (SDK convention)', () => {
    const rings = geoJsonToRings({
      type: 'Polygon',
      coordinates: [square(0, 0, 10, false), square(2, 2, 2, true)],
    });
    expect(signedRingArea(rings[0]!)).toBeLessThan(0);
    expect(signedRingArea(rings[1]!)).toBeGreaterThan(0);
  });

  it('round-trips through ringsToGeoJson', () => {
    const multi = {
      type: 'MultiPolygon' as const,
      coordinates: [[square(0, 0, 10, false), square(2, 2, 2, true)], [square(20, 0, 1, false)]],
    };
    const back = ringsToGeoJson(geoJsonToRings(multi));
    expect(back?.type).toBe('MultiPolygon');
    expect(back?.type === 'MultiPolygon' && back.coordinates.length).toBe(2);
  });
});
