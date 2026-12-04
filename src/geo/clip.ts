import { bbox as turfBbox, booleanPointInPolygon } from '@turf/turf';
import type { Position } from 'geojson';
import type { AoiGeometry } from '../types/aoi';
import type { TrailFeature, TrailGeometry } from '../types/trails';
import { lineLengthKm } from './stats';

type BBox = [number, number, number, number];

interface Segment {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  bbox: BBox;
}

const overlaps = (a: BBox, b: BBox) => a[0] <= b[2] && a[2] >= b[0] && a[1] <= b[3] && a[3] >= b[1];

const pointsBBox = (points: Position[]): BBox => {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const [x, y] of points as [number, number][]) {
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
  }
  return [minX, minY, maxX, maxY];
};

/** Every edge of every ring (outer rings and holes) of the AOI. */
function boundarySegments(aoi: AoiGeometry): Segment[] {
  const polygons = aoi.type === 'Polygon' ? [aoi.coordinates] : aoi.coordinates;
  const segments: Segment[] = [];
  for (const ring of polygons.flat()) {
    for (let i = 0; i < ring.length - 1; i++) {
      const [x1, y1] = ring[i] as [number, number];
      const [x2, y2] = ring[i + 1] as [number, number];
      segments.push({ x1, y1, x2, y2, bbox: pointsBBox([ring[i]!, ring[i + 1]!]) });
    }
  }
  return segments;
}

/** Parameter t in [0, 1] where segment a-b crosses segment s, or null if it doesn't. */
function crossingT(a: Position, b: Position, s: Segment): number | null {
  const [ax, ay] = a as [number, number];
  const [bx, by] = b as [number, number];
  const rx = bx - ax;
  const ry = by - ay;
  const sx = s.x2 - s.x1;
  const sy = s.y2 - s.y1;
  const denom = rx * sy - ry * sx;
  if (denom === 0) return null; // parallel or collinear: the midpoint test decides
  const qx = s.x1 - ax;
  const qy = s.y1 - ay;
  const t = (qx * sy - qy * sx) / denom;
  const u = (qx * ry - qy * rx) / denom;
  return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? t : null;
}

const lerp = (a: Position, b: Position, t: number): Position => [
  a[0]! + (b[0]! - a[0]!) * t,
  a[1]! + (b[1]! - a[1]!) * t,
];

/**
 * Pieces of a line that lie inside the AOI.
 *
 * Each segment is split wherever it crosses the AOI boundary; each sub-segment is kept if its
 * midpoint is inside the AOI (holes count as outside). Consecutive kept sub-segments are joined
 * into one piece. Lines that never come near the boundary skip the splitting entirely.
 */
export function clipLine(
  coords: Position[],
  aoi: AoiGeometry,
  segments: Segment[] = boundarySegments(aoi),
): Position[][] {
  if (coords.length < 2) return [];
  const inside = (p: Position) => booleanPointInPolygon(p, aoi);
  const lineBox = pointsBBox(coords);
  const nearby = segments.filter((s) => overlaps(s.bbox, lineBox));
  if (nearby.length === 0) return inside(coords[0]!) ? [coords] : [];

  const pieces: Position[][] = [];
  let current: Position[] = [];
  for (let i = 0; i < coords.length - 1; i++) {
    const a = coords[i]!;
    const b = coords[i + 1]!;
    const segBox = pointsBBox([a, b]);
    const ts = [0, 1];
    for (const s of nearby) {
      if (!overlaps(s.bbox, segBox)) continue;
      const t = crossingT(a, b, s);
      if (t !== null && t > 0 && t < 1) ts.push(t);
    }
    ts.sort((x, y) => x - y);

    for (let k = 0; k < ts.length - 1; k++) {
      const t0 = ts[k]!;
      const t1 = ts[k + 1]!;
      if (t1 - t0 < 1e-12) continue;
      if (inside(lerp(a, b, (t0 + t1) / 2))) {
        if (current.length === 0) current.push(t0 === 0 ? a : lerp(a, b, t0));
        current.push(t1 === 1 ? b : lerp(a, b, t1));
      } else if (current.length > 0) {
        if (current.length >= 2) pieces.push(current);
        current = [];
      }
    }
  }
  if (current.length >= 2) pieces.push(current);
  return pieces;
}

const linesOf = (geometry: TrailGeometry): Position[][] =>
  geometry.type === 'LineString' ? [geometry.coordinates] : geometry.coordinates;

/**
 * Clip trails to the exact AOI. Trails cut into several pieces become MultiLineStrings;
 * trails entirely outside are dropped. Clipped trails get their length recomputed; other
 * properties are kept unchanged.
 */
export function clipTrailsToAoi(trails: TrailFeature[], aoi: AoiGeometry): TrailFeature[] {
  const segments = boundarySegments(aoi);
  const aoiBox = turfBbox(aoi) as BBox;
  const result: TrailFeature[] = [];
  for (const trail of trails) {
    const lines = linesOf(trail.geometry);
    if (!overlaps(pointsBBox(lines.flat()), aoiBox)) continue;
    const pieces = lines.flatMap((line) => clipLine(line, aoi, segments));
    if (pieces.length === 0) continue;
    const unchanged = pieces.length === lines.length && pieces.every((p, i) => p === lines[i]);
    if (unchanged) {
      result.push(trail);
      continue;
    }
    const geometry: TrailGeometry =
      pieces.length === 1
        ? { type: 'LineString', coordinates: pieces[0]! }
        : { type: 'MultiLineString', coordinates: pieces };
    result.push({
      ...trail,
      geometry,
      properties: { ...trail.properties, length_km: lineLengthKm(geometry) },
    });
  }
  return result;
}
