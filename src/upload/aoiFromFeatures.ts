import { featureCollection, union } from '@turf/turf';
import type { Feature, Geometry, MultiPolygon, Polygon, Position } from 'geojson';
import { geoJsonToRings, ringsToGeoJson } from '../geo/rings';
import { aoiAreaKm2 } from '../geo/area';
import type { AoiGeometry, AoiPart } from '../types/aoi';
import { UploadError } from './UploadError';
import type { AoiUpload } from './UploadError';

const isLonLat = ([x, y]: Position) =>
  typeof x === 'number' && typeof y === 'number' && Math.abs(x) <= 180 && Math.abs(y) <= 90;

/** Every position in a geometry, for range checks. */
function positions(geometry: Geometry): Position[] {
  switch (geometry.type) {
    case 'Point':
      return [geometry.coordinates];
    case 'MultiPoint':
    case 'LineString':
      return geometry.coordinates;
    case 'MultiLineString':
    case 'Polygon':
      return geometry.coordinates.flat();
    case 'MultiPolygon':
      return geometry.coordinates.flat(2);
    case 'GeometryCollection':
      return geometry.geometries.flatMap(positions);
  }
}

/** True when every coordinate is a valid longitude/latitude pair. */
export function allLonLat(geometries: Geometry[]): boolean {
  return geometries.every((g) => positions(g).every(isLonLat));
}

/** Polygons inside a geometry, unpacking MultiPolygons and GeometryCollections. */
function polygonsOf(geometry: Geometry): Polygon[] {
  if (geometry.type === 'Polygon') return [geometry];
  if (geometry.type === 'MultiPolygon') {
    return geometry.coordinates.map((coordinates) => ({ type: 'Polygon', coordinates }));
  }
  if (geometry.type === 'GeometryCollection') return geometry.geometries.flatMap(polygonsOf);
  return [];
}

/** Most polygons offered for picking; larger uploads list their biggest polygons. */
export const MAX_PARTS = 50;

/** Attribute keys tried, in order, when naming a polygon in the picker. */
const LABEL_KEYS = [/^(name|title|label)$/i, /name/i, /(^|_)id$/i];

/** A readable label for a feature: a name-like attribute, or "Polygon N". */
export function featureLabel(properties: Feature['properties'], index: number): string {
  for (const pattern of LABEL_KEYS) {
    for (const [key, value] of Object.entries(properties ?? {})) {
      if (!pattern.test(key)) continue;
      if (typeof value === 'number' || (typeof value === 'string' && value.trim() !== '')) {
        return String(value).trim().slice(0, 60);
      }
    }
  }
  return `Polygon ${index + 1}`;
}

const normalize = (geometry: Polygon | MultiPolygon): AoiGeometry | null =>
  ringsToGeoJson(geoJsonToRings(geometry));

const asGeometry = (polygons: Polygon[]): Polygon | MultiPolygon =>
  polygons.length === 1
    ? polygons[0]!
    : { type: 'MultiPolygon', coordinates: polygons.map((p) => p.coordinates) };

/** Give repeated labels a counter so every option in the picker is distinct. */
function dedupeLabels(parts: AoiPart[]): AoiPart[] {
  const seen = new Map<string, number>();
  return parts.map((part) => {
    const n = (seen.get(part.label) ?? 0) + 1;
    seen.set(part.label, n);
    return n === 1 ? part : { ...part, label: `${part.label} (${n})` };
  });
}

/**
 * Polygons the user may pick from instead of the merged area: one per feature when the file
 * has several polygon features, otherwise one per separate piece of a single multipart
 * feature (largest first). Empty when there is nothing to choose.
 */
function pickableParts(
  polygonFeatures: { properties: Feature['properties']; polygons: Polygon[] }[],
  merged: AoiGeometry,
): AoiPart[] {
  let parts: AoiPart[];
  if (polygonFeatures.length >= 2) {
    parts = polygonFeatures.flatMap((f, i) => {
      const geometry = normalize(asGeometry(f.polygons));
      return geometry
        ? [{ label: featureLabel(f.properties, i), geometry, areaKm2: aoiAreaKm2(geometry) }]
        : [];
    });
    if (parts.length > MAX_PARTS) {
      parts = [...parts].sort((a, b) => b.areaKm2 - a.areaKm2).slice(0, MAX_PARTS);
    }
  } else if (merged.type === 'MultiPolygon' && merged.coordinates.length >= 2) {
    parts = merged.coordinates
      .map((coordinates): Polygon => ({ type: 'Polygon', coordinates }))
      .map((geometry) => ({ geometry, areaKm2: aoiAreaKm2(geometry) }))
      .sort((a, b) => b.areaKm2 - a.areaKm2)
      .slice(0, MAX_PARTS)
      .map((p, i) => ({ label: `Part ${i + 1}`, ...p }));
  } else {
    return [];
  }
  parts = parts.filter((p) => p.areaKm2 > 0);
  return parts.length >= 2 ? dedupeLabels(parts) : [];
}

/**
 * Turn the features of an uploaded file into one AOI geometry.
 *
 * Keeps polygons only, unions several into one area, and normalizes ring order. When there
 * are several polygons it also returns them as parts the user can pick from. Throws
 * UploadError with a plain-language message for empty files and files without polygons.
 * Coordinates must already be WGS84; callers check projections before calling this.
 */
export function aoiFromFeatures(
  features: Feature<Geometry | null>[],
  warnings: string[] = [],
): AoiUpload {
  const geometries = features.map((f) => f.geometry).filter((g): g is Geometry => g !== null);
  if (geometries.length === 0) {
    throw new UploadError('The file has no shapes in it.');
  }

  const polygonFeatures = features
    .map((f) => ({ properties: f.properties, polygons: f.geometry ? polygonsOf(f.geometry) : [] }))
    .filter((f) => f.polygons.length > 0);
  const polygons = polygonFeatures.flatMap((f) => f.polygons);
  if (polygons.length === 0) {
    const types = [...new Set(geometries.map((g) => g.type))].join(', ');
    throw new UploadError(
      `The file has ${types} shapes, but an area needs polygons. Upload a polygon layer, such as a property boundary.`,
    );
  }
  const notPolygons = geometries.filter((g) => polygonsOf(g).length === 0).length;
  const notes = [...warnings];
  if (notPolygons === 1) notes.push('Ignored 1 shape that is not a polygon.');
  if (notPolygons > 1) notes.push(`Ignored ${notPolygons} shapes that are not polygons.`);

  let merged: Polygon | MultiPolygon;
  if (polygons.length === 1) {
    merged = polygons[0]!;
  } else {
    try {
      const result = union(
        featureCollection(polygons.map((p) => ({ type: 'Feature', geometry: p, properties: {} }))),
      );
      if (!result) throw new Error('empty union');
      merged = result.geometry;
    } catch {
      throw new UploadError(
        'The polygons could not be merged into one area. The file may contain invalid shapes; ' +
          'try a geometry repair tool (for example "Fix geometries" in QGIS) and upload again.',
      );
    }
  }

  const geometry: AoiGeometry | null = normalize(merged);
  if (!geometry) throw new UploadError('The polygons in the file have no area.');
  return { geometry, warnings: notes, parts: pickableParts(polygonFeatures, geometry) };
}
