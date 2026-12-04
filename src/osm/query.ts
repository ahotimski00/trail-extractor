import type { Position } from 'geojson';
import { queryRings } from '../geo/queryPolygon';
import type { AoiGeometry } from '../types/aoi';

export interface TrailQueryOptions {
  includeTracks: boolean;
  /** Server-side timeout in seconds. */
  timeoutSeconds?: number;
  /** Vertex budget for the poly: filter, across all parts. */
  maxVertices?: number;
}

const BASE_TYPES = ['path', 'footway', 'bridleway', 'cycleway', 'steps'];

/** Format a ring for Overpass's poly: filter, which wants "lat lon" pairs (not lon/lat). */
export function toPolyFilter(ring: Position[]): string {
  const open = ring.length > 1 ? ring.slice(0, -1) : ring; // closing vertex is implied
  return open.map(([lon, lat]) => `${lat!.toFixed(6)} ${lon!.toFixed(6)}`).join(' ');
}

/** Build an Overpass QL query for trail ways inside the AOI, returned with geometry. */
export function buildTrailQuery(aoi: AoiGeometry, options: TrailQueryOptions): string {
  const { includeTracks, timeoutSeconds = 90, maxVertices = 200 } = options;
  const types = includeTracks ? [...BASE_TYPES, 'track'] : BASE_TYPES;
  const filter = `way["highway"~"^(${types.join('|')})$"]`;
  const clauses = queryRings(aoi, maxVertices).map(
    (ring) => `  ${filter}(poly:"${toPolyFilter(ring)}");`,
  );
  return [`[out:json][timeout:${timeoutSeconds}];`, '(', ...clauses, ');', 'out geom;'].join('\n');
}
