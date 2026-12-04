import type { Feature, Geometry } from 'geojson';
import { aoiFromFeatures, allLonLat } from './aoiFromFeatures';
import { UploadError } from './UploadError';
import type { AoiUpload } from './UploadError';

type Json = Record<string, unknown>;
const isObject = (v: unknown): v is Json =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
const GEOMETRY_TYPES = new Set([
  'Point',
  'MultiPoint',
  'LineString',
  'MultiLineString',
  'Polygon',
  'MultiPolygon',
  'GeometryCollection',
]);

const isGeometry = (v: unknown): v is Geometry =>
  isObject(v) && typeof v.type === 'string' && GEOMETRY_TYPES.has(v.type);

/** Features from any GeoJSON object: FeatureCollection, Feature or bare geometry. */
function toFeatures(json: Json): Feature<Geometry | null>[] {
  if (json.type === 'FeatureCollection' && Array.isArray(json.features)) {
    return json.features.filter(isObject).map((f) => ({
      type: 'Feature',
      geometry: isGeometry(f.geometry) ? f.geometry : null,
      properties: isObject(f.properties) ? f.properties : {},
    }));
  }
  if (json.type === 'Feature') {
    return [
      {
        type: 'Feature',
        geometry: isGeometry(json.geometry) ? json.geometry : null,
        properties: {},
      },
    ];
  }
  if (isGeometry(json)) return [{ type: 'Feature', geometry: json, properties: {} }];
  throw new UploadError(
    'This is not a GeoJSON file: expected a FeatureCollection, Feature or geometry.',
  );
}

/** Name of a legacy (pre-RFC 7946) "crs" member, if it declares something other than WGS84. */
function legacyCrs(json: Json): string | null {
  if (!isObject(json.crs) || !isObject(json.crs.properties)) return null;
  const name = json.crs.properties.name;
  if (typeof name !== 'string') return null;
  return /CRS84|EPSG:?:?4326/i.test(name) ? null : name;
}

/** Read an AOI from GeoJSON text. GeoJSON is WGS84 lon/lat by definition (RFC 7946). */
export function readGeoJson(text: string): AoiUpload {
  if (text.trim() === '') throw new UploadError('The file is empty.');
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    throw new UploadError('The file is not valid JSON, so it cannot be read as GeoJSON.');
  }
  if (!isObject(json)) throw new UploadError('This is not a GeoJSON file.');

  const crs = legacyCrs(json);
  const features = toFeatures(json);
  const geometries = features.map((f) => f.geometry).filter((g): g is Geometry => g !== null);
  if (!allLonLat(geometries)) {
    throw new UploadError(
      `The coordinates are not longitude/latitude${crs ? ` (the file declares ${crs})` : ''}. ` +
        'GeoJSON must use WGS84 (EPSG:4326); export it again in that coordinate system.',
    );
  }
  return aoiFromFeatures(
    features,
    crs
      ? [
          `The file declares ${crs}, but its coordinates look like WGS84 longitude/latitude, so they were read as WGS84.`,
        ]
      : [],
  );
}
