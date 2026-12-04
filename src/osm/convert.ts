import type { LineString, Position } from 'geojson';
import { lineLengthKm } from '../geo/stats';
import { TRAIL_TYPES } from '../types/trails';
import type { TrailCollection, TrailFeature, TrailType } from '../types/trails';

/** Overpass returned HTTP 200 but reported an error (e.g. its own timeout or memory limit). */
export class OverpassRuntimeError extends Error {
  constructor(remark: string) {
    super(remark);
    this.name = 'OverpassRuntimeError';
  }
}

type Json = Record<string, unknown>;
const isObject = (value: unknown): value is Json =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const tag = (tags: Json, key: string): string | null => {
  const value = tags[key];
  return typeof value === 'string' && value.trim() !== '' ? value : null;
};

const isTrailType = (value: unknown): value is TrailType =>
  typeof value === 'string' && (TRAIL_TYPES as readonly string[]).includes(value);

function toCoordinates(geometry: unknown): Position[] {
  if (!Array.isArray(geometry)) return [];
  const coords: Position[] = [];
  for (const point of geometry) {
    // Overpass uses null for nodes outside a bbox-clipped geometry; skip them.
    if (isObject(point) && typeof point.lat === 'number' && typeof point.lon === 'number') {
      coords.push([point.lon, point.lat]);
    }
  }
  return coords;
}

/**
 * Convert an Overpass `out geom;` JSON response to GeoJSON trail features.
 *
 * Only ways with a known trail highway value and at least two coordinates are kept.
 * Throws OverpassRuntimeError when the response carries a runtime-error remark, since a
 * partial result would silently undercount trails.
 */
export function overpassToGeoJson(response: unknown): TrailCollection {
  if (!isObject(response) || !Array.isArray(response.elements)) {
    throw new Error('Unexpected response from Overpass: no "elements" list.');
  }
  if (typeof response.remark === 'string' && /error/i.test(response.remark)) {
    throw new OverpassRuntimeError(response.remark);
  }

  const seen = new Set<number>();
  const features: TrailFeature[] = [];
  for (const element of response.elements) {
    if (!isObject(element) || element.type !== 'way' || typeof element.id !== 'number') continue;
    if (seen.has(element.id)) continue;
    const tags = isObject(element.tags) ? element.tags : {};
    if (!isTrailType(tags.highway)) continue;
    const coordinates = toCoordinates(element.geometry);
    if (coordinates.length < 2) continue;

    seen.add(element.id);
    const geometry: LineString = { type: 'LineString', coordinates };
    features.push({
      type: 'Feature',
      id: element.id,
      geometry,
      properties: {
        osm_id: element.id,
        name: tag(tags, 'name'),
        highway: tags.highway,
        surface: tag(tags, 'surface'),
        access: tag(tags, 'access'),
        sac_scale: tag(tags, 'sac_scale'),
        trail_visibility: tag(tags, 'trail_visibility'),
        length_km: lineLengthKm(geometry),
      },
    });
  }
  return { type: 'FeatureCollection', features };
}
