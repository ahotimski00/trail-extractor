import { OSM_ATTRIBUTION, OSM_COPYRIGHT_URL } from '../config';
import type { Aoi } from '../types/aoi';
import type { TrailFeature } from '../types/trails';
import { aoiExportFeature, exportTrails } from './exportData';

/**
 * GeoJSON download (RFC 7946, WGS84). License and source go in top-level members and in a
 * "source" property on every feature, since many tools drop top-level members on import.
 * With an AOI, the boundary is the first feature; "feature_type" tells the two apart.
 */
export function buildGeoJsonExport(
  trails: TrailFeature[],
  aoi: Aoi | null,
  generated: Date,
): string {
  const features = [
    ...(aoi
      ? [
          (() => {
            const f = aoiExportFeature(aoi);
            return { ...f, properties: { feature_type: 'area_of_interest', ...f.properties } };
          })(),
        ]
      : []),
    ...exportTrails(trails).map((f) => ({
      ...f,
      properties: { feature_type: 'trail', ...f.properties },
    })),
  ];
  const collection = {
    type: 'FeatureCollection',
    name: 'Trail Extractor export',
    license: `${OSM_ATTRIBUTION} (${OSM_COPYRIGHT_URL})`,
    source: 'OpenStreetMap, queried through the Overpass API',
    generated: generated.toISOString(),
    features,
  };
  return JSON.stringify(collection);
}
