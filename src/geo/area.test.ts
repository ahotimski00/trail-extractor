import { describe, expect, it } from 'vitest';
import type { Polygon } from 'geojson';
import { aoiAreaKm2, checkAoiArea } from './area';
import { MAX_AOI_KM2 } from '../config';

const R = 6371008.8; // Turf's mean earth radius, meters

/** Exact spherical area of a lon/lat box, km². */
function boxAreaKm2(west: number, south: number, east: number, north: number): number {
  const rad = Math.PI / 180;
  return (
    (R * R * (east - west) * rad * (Math.sin(north * rad) - Math.sin(south * rad))) / 1_000_000
  );
}

function box(west: number, south: number, east: number, north: number): Polygon {
  return {
    type: 'Polygon',
    coordinates: [
      [
        [west, south],
        [east, south],
        [east, north],
        [west, north],
        [west, south],
      ],
    ],
  };
}

describe('aoiAreaKm2', () => {
  it('matches the spherical area of a lon/lat box within 0.5%', () => {
    const expected = boxAreaKm2(-69, 44, -68.5, 44.5);
    expect(aoiAreaKm2(box(-69, 44, -68.5, 44.5))).toBeCloseTo(expected, -1);
    expect(Math.abs(aoiAreaKm2(box(-69, 44, -68.5, 44.5)) / expected - 1)).toBeLessThan(0.005);
  });

  it('subtracts holes', () => {
    const withHole: Polygon = {
      type: 'Polygon',
      coordinates: [box(0, 0, 1, 1).coordinates[0]!, box(0.25, 0.25, 0.75, 0.75).coordinates[0]!],
    };
    const outer = aoiAreaKm2(box(0, 0, 1, 1));
    const hole = aoiAreaKm2(box(0.25, 0.25, 0.75, 0.75));
    expect(aoiAreaKm2(withHole)).toBeCloseTo(outer - hole, 3);
  });

  it('sums the parts of a MultiPolygon', () => {
    const a = box(0, 0, 0.1, 0.1);
    const b = box(1, 1, 1.1, 1.1);
    const multi = { type: 'MultiPolygon' as const, coordinates: [a.coordinates, b.coordinates] };
    expect(aoiAreaKm2(multi)).toBeCloseTo(aoiAreaKm2(a) + aoiAreaKm2(b), 6);
  });
});

describe('checkAoiArea', () => {
  it('accepts an area at the limit and rejects anything above it', () => {
    expect(checkAoiArea(MAX_AOI_KM2)).toEqual({ ok: true, areaKm2: MAX_AOI_KM2 });
    expect(checkAoiArea(MAX_AOI_KM2 + 0.01)).toMatchObject({ ok: false, reason: 'too-large' });
  });

  it('rejects empty and invalid areas', () => {
    expect(checkAoiArea(0)).toMatchObject({ ok: false, reason: 'empty' });
    expect(checkAoiArea(Number.NaN)).toMatchObject({ ok: false, reason: 'empty' });
  });

  it('uses the same area function as the readout: 0.5 degree box at 45N passes, 0.6 fails', () => {
    expect(checkAoiArea(aoiAreaKm2(box(-70, 45, -69.5, 45.5))).ok).toBe(true);
    expect(checkAoiArea(aoiAreaKm2(box(-70, 45, -69.4, 45.6))).ok).toBe(false);
  });
});
