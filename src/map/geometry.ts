import Polygon from '@arcgis/core/geometry/Polygon.js';
import type Geometry from '@arcgis/core/geometry/Geometry.js';
import { webMercatorToGeographic } from '@arcgis/core/geometry/support/webMercatorUtils.js';
import type { AoiGeometry } from '../types/aoi';
import { geoJsonToRings, ringsToGeoJson } from '../geo/rings';

/**
 * Convert an SDK polygon (Web Mercator or WGS84) to WGS84 GeoJSON.
 * Returns null for anything that is not a polygon with at least one usable ring.
 */
export function sdkToGeoJson(geometry: Geometry | null | undefined): AoiGeometry | null {
  if (!(geometry instanceof Polygon)) return null;
  const geographic = geometry.spatialReference?.isWebMercator
    ? webMercatorToGeographic(geometry)
    : geometry;
  if (!(geographic instanceof Polygon)) return null;
  return ringsToGeoJson(geographic.rings);
}

/** Convert WGS84 GeoJSON to an SDK polygon. */
export function geoJsonToSdk(geometry: AoiGeometry): Polygon {
  return new Polygon({
    rings: geoJsonToRings(geometry),
    spatialReference: { wkid: 4326 },
  });
}
