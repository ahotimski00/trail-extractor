import type { MultiPolygon, Polygon, Position } from 'geojson';

/**
 * Conversions between flat ring lists (the ArcGIS SDK's polygon format) and GeoJSON
 * polygons. Pure functions with no SDK imports, so they can be unit tested in Node.
 */

/** Twice the signed planar area of a ring: positive when counter-clockwise (y up). */
export function signedRingArea(ring: Position[]): number {
  let sum = 0;
  for (let i = 0, n = ring.length; i < n; i++) {
    const a = ring[i]!;
    const b = ring[(i + 1) % n]!;
    sum += a[0]! * b[1]! - b[0]! * a[1]!;
  }
  return sum;
}

/** Ray-casting point-in-ring test (planar, lon/lat). */
export function pointInRing(point: Position, ring: Position[]): boolean {
  const [x, y] = point as [number, number];
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i] as [number, number];
    const [xj, yj] = ring[j] as [number, number];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

function closeRing(ring: Position[]): Position[] {
  const first = ring[0];
  const last = ring[ring.length - 1];
  if (!first || !last) return ring;
  if (first[0] === last[0] && first[1] === last[1]) return ring;
  return [...ring, first];
}

function orient(ring: Position[], counterClockwise: boolean): Position[] {
  const isCcw = signedRingArea(ring) > 0;
  return isCcw === counterClockwise ? ring : [...ring].reverse();
}

/**
 * Turn a flat list of rings into a GeoJSON Polygon or MultiPolygon.
 *
 * Outer rings and holes are told apart by nesting, not by winding order, so this works for
 * SDK rings (outer clockwise) and for rings from files that ignore the convention. A ring
 * inside an odd number of other rings is a hole and belongs to the smallest ring around it.
 * Output follows RFC 7946: outer rings counter-clockwise, holes clockwise.
 * Returns null when no ring has at least three distinct vertices.
 */
export function ringsToGeoJson(rings: Position[][]): Polygon | MultiPolygon | null {
  const valid = rings
    .map(closeRing)
    .filter((r) => r.length >= 4 && Math.abs(signedRingArea(r)) > 0)
    .map((ring) => ({ ring, area: Math.abs(signedRingArea(ring)) }))
    .sort((a, b) => b.area - a.area);
  if (valid.length === 0) return null;

  // Rings containing each ring, smallest container first (valid is sorted largest first).
  const containers = valid.map((r, i) =>
    valid
      .slice(0, i)
      .map((_, j) => j)
      .filter((j) => pointInRing(r.ring[0]!, valid[j]!.ring))
      .reverse(),
  );

  const polygons = new Map<number, Position[][]>();
  valid.forEach((r, i) => {
    const parents = containers[i]!;
    if (parents.length % 2 === 0) {
      polygons.set(i, [orient(r.ring, true)]);
    } else {
      polygons.get(parents[0]!)?.push(orient(r.ring, false));
    }
  });

  const parts = [...polygons.values()];
  if (parts.length === 1) return { type: 'Polygon', coordinates: parts[0]! };
  return { type: 'MultiPolygon', coordinates: parts };
}

/**
 * Flatten a GeoJSON Polygon or MultiPolygon into SDK rings: outer rings clockwise,
 * holes counter-clockwise, which is how the ArcGIS SDK tells them apart.
 */
export function geoJsonToRings(geometry: Polygon | MultiPolygon): Position[][] {
  const polygons = geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates;
  return polygons.flatMap((polygon) => polygon.map((ring, i) => orient(closeRing(ring), i !== 0)));
}
