import { readGeoJson } from './readGeoJson';
import { readShapefileZip } from './readShapefileZip';
import { UploadError } from './UploadError';
import type { AoiUpload } from './UploadError';

export type UploadKind = 'shapefile' | 'geojson';

/** The parts of a browser File this module needs (also satisfied by Node's File). */
export interface UploadFile {
  name: string;
  size: number;
  arrayBuffer(): Promise<ArrayBuffer>;
  text(): Promise<string>;
}

/** Largest upload accepted, to keep parsing in the browser responsive. */
export const MAX_UPLOAD_BYTES = 50 * 1024 * 1024;

/** Read an uploaded .zip shapefile or .geojson/.json file into an AOI. */
export async function readAoiFile(file: UploadFile): Promise<AoiUpload & { kind: UploadKind }> {
  const name = file.name.toLowerCase();
  if (file.size > MAX_UPLOAD_BYTES) {
    throw new UploadError('The file is larger than 50 MB. Upload just the boundary you need.');
  }
  if (name.endsWith('.zip')) {
    return { kind: 'shapefile', ...(await readShapefileZip(await file.arrayBuffer())) };
  }
  if (name.endsWith('.geojson') || name.endsWith('.json')) {
    return { kind: 'geojson', ...readGeoJson(await file.text()) };
  }
  if (/\.(shp|shx|dbf|prj|cpg)$/.test(name)) {
    throw new UploadError(
      'Upload the whole shapefile as one .zip (with .shp, .shx, .dbf and .prj inside), not a single part.',
    );
  }
  throw new UploadError('Upload a zipped shapefile (.zip) or a GeoJSON file (.geojson or .json).');
}
