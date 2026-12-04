import { featureCollection, union } from '@turf/turf';
import type { Feature, Geometry, MultiPolygon, Polygon, Position } from 'geojson';
import { geoJsonToRings, ringsToGeoJson } from '../geo/rings';
import type { AoiGeometry } from '../types/aoi';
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

/**
 * Turn the features of an uploaded file into one AOI geometry.
 *
 * Keeps polygons only, unions several into one area, and normalizes ring order. Throws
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

  const polygons = geometries.flatMap(polygonsOf);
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

  const geometry: AoiGeometry | null = ringsToGeoJson(geoJsonToRings(merged));
  if (!geometry) throw new UploadError('The polygons in the file have no area.');
  return { geometry, warnings: notes };
}
