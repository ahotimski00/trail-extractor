import { bbox as turfBbox, buffer as turfBuffer, simplify as turfSimplify } from '@turf/turf';
import type { MultiPolygon, Polygon, Position } from 'geojson';
import type { AoiGeometry } from '../types/aoi';

/** Meters per degree of latitude; also an upper bound for a degree of longitude. */
const METERS_PER_DEGREE = 111_320;

const outerRings = (geometry: Polygon | MultiPolygon): Position[][] =>
  geometry.type === 'Polygon'
    ? geometry.coordinates.slice(0, 1)
    : geometry.coordinates.map((polygon) => polygon[0]!);

/** Vertex count of a ring list, not counting each ring's closing vertex. */
export const vertexCount = (rings: Position[][]): number =>
  rings.reduce((sum, ring) => sum + ring.length - 1, 0);

/**
 * Outer rings of a polygon that covers the AOI with at most `maxVertices` vertices in total,
 * for Overpass's `poly:` filter (which slows down with long vertex lists).
 *
 * Small AOIs are returned exactly. Larger ones are simplified with tolerance t, then grown
 * outward by t: simplification moves the boundary by at most t, so the grown shape still
 * contains every trail in the original. The exact AOI clip in the browser removes the extras.
 * Holes are dropped here; the clip handles them.
 */
export function queryRings(geometry: AoiGeometry, maxVertices = 200): Position[][] {
  const outer: MultiPolygon = {
    type: 'MultiPolygon',
    coordinates: outerRings(geometry).map((ring) => [ring]),
  };
  if (vertexCount(outer.coordinates.map((p) => p[0]!)) <= maxVertices) {
    return outer.coordinates.map((p) => p[0]!);
  }

  const [west, south, east, north] = turfBbox(outer);
  let tolerance = Math.hypot(east - west, north - south) / 2000;
  for (let attempt = 0; attempt < 25; attempt++) {
    const simplified = turfSimplify(outer, { tolerance, highQuality: true, mutate: false });
    const grown = turfBuffer(simplified, tolerance * METERS_PER_DEGREE * 1.1, {
      units: 'meters',
      steps: 1,
    });
    if (grown) {
      const rings = outerRings(grown.geometry);
      if (vertexCount(rings) <= maxVertices) return rings;
    }
    tolerance *= 1.6;
  }

  // Fallback that always fits: the bounding box.
  return [
    [
      [west, south],
      [east, south],
      [east, north],
      [west, north],
      [west, south],
    ],
  ];
}
