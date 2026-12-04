import JSZip from 'jszip';
import { combine, parseDbf, parseShp } from 'shpjs';
import type { Feature, Geometry } from 'geojson';
import { aoiFromFeatures, allLonLat } from './aoiFromFeatures';
import { UploadError } from './UploadError';
import type { AoiUpload } from './UploadError';

const baseName = (path: string) => path.replace(/\.[^./]+$/, '');
const fileName = (path: string) => path.split('/').pop() ?? path;

/**
 * Read an AOI from a zipped shapefile, entirely in the browser.
 *
 * With a .prj, coordinates are reprojected to WGS84 (shpjs + proj4). Without one, the data is
 * accepted only if every coordinate is a valid longitude/latitude, with a warning that WGS84
 * was assumed. Several shapefiles in one zip are combined.
 */
export async function readShapefileZip(buffer: ArrayBuffer): Promise<AoiUpload> {
  if (buffer.byteLength === 0) throw new UploadError('The file is empty.');
  let zip: JSZip;
  try {
    zip = await JSZip.loadAsync(buffer);
  } catch {
    throw new UploadError(
      'This file is not a valid .zip archive. Zip the shapefile parts (.shp, .shx, .dbf, .prj) together and upload the .zip.',
    );
  }

  const entries = Object.values(zip.files).filter((f) => !f.dir && !f.name.includes('__MACOSX'));
  const byExt = (base: string, ext: string) =>
    entries.find((f) => baseName(f.name) === base && f.name.toLowerCase().endsWith(`.${ext}`));
  const shpFiles = entries.filter((f) => f.name.toLowerCase().endsWith('.shp'));
  if (shpFiles.length === 0) {
    throw new UploadError(
      'The zip has no .shp file. A shapefile upload needs at least the .shp, .dbf and .prj files.',
    );
  }

  const warnings: string[] = [];
  const features: Feature<Geometry | null>[] = [];
  for (const shpFile of shpFiles) {
    const base = baseName(shpFile.name);
    const label = fileName(shpFile.name);
    const prjFile = byExt(base, 'prj');
    const dbfFile = byExt(base, 'dbf');
    const cpgFile = byExt(base, 'cpg');
    const prj = prjFile ? await prjFile.async('string') : undefined;

    let layer: Feature<Geometry | null>[];
    try {
      const shapes = parseShp(await shpFile.async('arraybuffer'), prj);
      const records = dbfFile
        ? parseDbf(
            await dbfFile.async('arraybuffer'),
            cpgFile ? await cpgFile.async('string') : undefined,
          )
        : undefined;
      layer = combine([shapes, records]).features;
    } catch {
      throw new UploadError(
        `${label} could not be read. The file may be damaged or not a shapefile.`,
      );
    }

    const geometries = layer.map((f) => f.geometry).filter((g): g is Geometry => g !== null);
    if (!allLonLat(geometries)) {
      throw new UploadError(
        prj
          ? `The projection in ${fileName(prjFile!.name)} could not be converted to longitude/latitude. Reproject the shapefile to WGS84 (EPSG:4326) and upload it again.`
          : `${label} has no .prj file, and its coordinates are not longitude/latitude, so its location is unknown. Add the .prj file to the zip and upload again.`,
      );
    }
    if (!prj && geometries.length > 0) {
      warnings.push(
        `${label} has no .prj file. Its coordinates look like longitude/latitude, so WGS84 was assumed.`,
      );
    }
    features.push(...layer);
  }

  if (shpFiles.length > 1) {
    warnings.push(`The zip has ${shpFiles.length} shapefiles; their polygons were combined.`);
  }
  return aoiFromFeatures(features, warnings);
}
