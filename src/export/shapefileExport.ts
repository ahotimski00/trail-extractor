import JSZip from 'jszip';
import { OSM_ATTRIBUTION, OSM_COPYRIGHT_URL } from '../config';
import type { Aoi } from '../types/aoi';
import type { TrailFeature } from '../types/trails';
import { aoiExportFeature, exportTrails } from './exportData';
import { writeShapefile } from './shapefile';
import type { FieldSpec, ShapefileFiles } from './shapefile';

const TRAIL_FIELDS: FieldSpec[] = [
  { key: 'osm_id', type: 'N', decimals: 0 },
  { key: 'name', type: 'C' },
  { key: 'highway', type: 'C' },
  { key: 'surface', type: 'C' },
  { key: 'access', type: 'C' },
  { key: 'sac_scale', type: 'C' },
  { key: 'trail_visibility', type: 'C' },
  { key: 'routes', type: 'C' },
  { key: 'length_km', type: 'N', decimals: 3 },
  { key: 'length_mi', type: 'N', decimals: 3 },
  { key: 'osm_url', type: 'C' },
  { key: 'source', type: 'C' },
];

const AOI_FIELDS: FieldSpec[] = [
  { key: 'name', type: 'C' },
  { key: 'area_km2', type: 'N', decimals: 3 },
  { key: 'area_acres', type: 'N', decimals: 1 },
  { key: 'source', type: 'C' },
];

const FIELD_NOTES: Record<string, string> = {
  osm_id: 'OpenStreetMap way ID',
  name: 'Trail name (name tag)',
  highway: 'Trail type: path, footway, bridleway, cycleway, steps or track',
  surface: 'Surface tag, e.g. dirt, gravel, rock',
  access: 'Access tag, e.g. yes, permissive, private',
  sac_scale: 'Hiking difficulty (SAC scale)',
  trail_visibility: 'How visible the trail is on the ground',
  routes: 'Hiking routes (OSM route relations) the trail belongs to, separated by "; "',
  length_km: 'Length inside the area, kilometers',
  length_mi: 'Length inside the area, miles',
  osm_url: 'Link to the way on openstreetmap.org',
  source: 'Data source and license',
  area_km2: 'Area, square kilometers',
  area_acres: 'Area, acres',
};

function addLayer(zip: JSZip, name: string, files: ShapefileFiles) {
  zip.file(`${name}.shp`, files.shp);
  zip.file(`${name}.shx`, files.shx);
  zip.file(`${name}.dbf`, files.dbf);
  zip.file(`${name}.prj`, files.prj);
  zip.file(`${name}.cpg`, files.cpg);
}

function fieldTable(fieldNames: Record<string, string>): string {
  return Object.entries(fieldNames)
    .map(
      ([key, short]) =>
        `  ${short.padEnd(11)}${FIELD_NOTES[key] ?? key}${short !== key ? ` (full name: ${key})` : ''}`,
    )
    .join('\n');
}

/** README.txt for the zip: license, contents, coordinate system and field meanings. */
export function shapefileReadme(
  trailFields: Record<string, string>,
  aoiFields: Record<string, string> | null,
  trailCount: number,
  generated: Date,
): string {
  return [
    'Trail Extractor export',
    '======================',
    '',
    `Trail data ${OSM_ATTRIBUTION}.`,
    `The data is available under the Open Database License: ${OSM_COPYRIGHT_URL}`,
    'If you share or publish it, credit "© OpenStreetMap contributors".',
    '',
    `Created: ${generated.toISOString()}`,
    'Coordinate system: WGS 84 (EPSG:4326), longitude/latitude. Text encoding: UTF-8.',
    'Lengths are measured inside the area on a spherical earth.',
    '',
    'Contents',
    `  trails.shp  ${trailCount} trail segments (lines; trails cut by the area edge are multipart)`,
    ...(aoiFields ? ['  aoi.shp     The area of interest (polygon)'] : []),
    '',
    'trails fields (shapefile field names are limited to 10 characters)',
    fieldTable(trailFields),
    ...(aoiFields ? ['', 'aoi fields', fieldTable(aoiFields)] : []),
    '',
  ].join('\r\n');
}

/**
 * Zipped shapefile download: trails as a polyline shapefile, the AOI (optional) as a separate
 * polygon shapefile (one geometry type per shapefile), each with .prj and .cpg, plus README.txt.
 */
export async function buildShapefileZip(
  trails: TrailFeature[],
  aoi: Aoi | null,
  generated: Date,
): Promise<Uint8Array> {
  const zip = new JSZip();
  const trailFiles = writeShapefile(exportTrails(trails), 'polyline', TRAIL_FIELDS);
  addLayer(zip, 'trails', trailFiles);
  let aoiFieldNames: Record<string, string> | null = null;
  if (aoi) {
    const aoiFiles = writeShapefile([aoiExportFeature(aoi)], 'polygon', AOI_FIELDS);
    addLayer(zip, 'aoi', aoiFiles);
    aoiFieldNames = aoiFiles.fieldNames;
  }
  zip.file(
    'README.txt',
    shapefileReadme(trailFiles.fieldNames, aoiFieldNames, trails.length, generated),
  );
  return zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' });
}
