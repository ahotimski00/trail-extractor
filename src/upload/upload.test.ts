import { describe, expect, it } from 'vitest';
import JSZip from 'jszip';
import type { Polygon } from 'geojson';
import { writeShapefile } from '../export/shapefile';
import type { ShapefileFeature } from '../export/shapefile';
import { readShapefileZip } from './readShapefileZip';
import { readGeoJson } from './readGeoJson';
import { readAoiFile } from './readAoiFile';

const UTM19N_PRJ =
  'PROJCS["NAD_1983_UTM_Zone_19N",GEOGCS["GCS_North_American_1983",DATUM["D_North_American_1983",' +
  'SPHEROID["GRS_1980",6378137.0,298.257222101]],PRIMEM["Greenwich",0.0],UNIT["Degree",0.0174532925199433]],' +
  'PROJECTION["Transverse_Mercator"],PARAMETER["False_Easting",500000.0],PARAMETER["False_Northing",0.0],' +
  'PARAMETER["Central_Meridian",-69.0],PARAMETER["Scale_Factor",0.9996],PARAMETER["Latitude_Of_Origin",0.0],' +
  'UNIT["Meter",1.0]]';

const box = (x0: number, y0: number, x1: number, y1: number): Polygon => ({
  type: 'Polygon',
  coordinates: [
    [
      [x0, y0],
      [x1, y0],
      [x1, y1],
      [x0, y1],
      [x0, y0],
    ],
  ],
});
const feature = (geometry: ShapefileFeature['geometry']): ShapefileFeature => ({
  type: 'Feature',
  geometry,
  properties: { name: 'parcel' },
});

async function zipOf(files: Record<string, Uint8Array | string>): Promise<ArrayBuffer> {
  const zip = new JSZip();
  for (const [name, content] of Object.entries(files)) zip.file(name, content);
  return zip.generateAsync({ type: 'arraybuffer' });
}

async function shapefileZip(
  features: ShapefileFeature[],
  kind: 'polygon' | 'polyline',
  prj: string | null,
): Promise<ArrayBuffer> {
  const files = writeShapefile(features, kind);
  return zipOf({
    'parcel.shp': files.shp,
    'parcel.shx': files.shx,
    'parcel.dbf': files.dbf,
    ...(prj ? { 'parcel.prj': prj } : {}),
  });
}

describe('readShapefileZip', () => {
  it('reads a WGS84 polygon shapefile', async () => {
    const result = await readShapefileZip(
      await shapefileZip(
        [feature(box(-68.3, 44.3, -68.2, 44.4))],
        'polygon',
        writeShapefile([], 'polygon').prj,
      ),
    );
    expect(result.geometry.type).toBe('Polygon');
    expect(result.warnings).toEqual([]);
  });

  it('reprojects a projected shapefile using its .prj', async () => {
    // A 2 km square in UTM 19N near Bar Harbor, Maine.
    const result = await readShapefileZip(
      await shapefileZip([feature(box(560000, 4915000, 562000, 4917000))], 'polygon', UTM19N_PRJ),
    );
    const ring = result.geometry.type === 'Polygon' ? result.geometry.coordinates[0]! : [];
    for (const [lon, lat] of ring) {
      expect(lon).toBeGreaterThan(-68.3);
      expect(lon).toBeLessThan(-68.1);
      expect(lat).toBeGreaterThan(44.3);
      expect(lat).toBeLessThan(44.5);
    }
  });

  it('assumes WGS84 with a warning when the .prj is missing and coordinates are lon/lat', async () => {
    const result = await readShapefileZip(
      await shapefileZip([feature(box(-68.3, 44.3, -68.2, 44.4))], 'polygon', null),
    );
    expect(result.warnings[0]).toMatch(/no \.prj file.*WGS84 was assumed/);
  });

  it('rejects a projected shapefile without a .prj', async () => {
    await expect(
      readShapefileZip(
        await shapefileZip([feature(box(560000, 4915000, 562000, 4917000))], 'polygon', null),
      ),
    ).rejects.toThrow(/no \.prj file.*location is unknown/);
  });

  it('unions several polygons into one area', async () => {
    const result = await readShapefileZip(
      await shapefileZip(
        [feature(box(0, 0, 2, 2)), feature(box(1, 1, 3, 3)), feature(box(10, 10, 11, 11))],
        'polygon',
        null,
      ),
    );
    expect(result.geometry.type).toBe('MultiPolygon');
    expect(result.geometry.type === 'MultiPolygon' && result.geometry.coordinates).toHaveLength(2);
  });

  it('explains a line shapefile is the wrong geometry type', async () => {
    const lines: ShapefileFeature = {
      type: 'Feature',
      geometry: {
        type: 'LineString',
        coordinates: [
          [0, 0],
          [1, 1],
        ],
      },
      properties: { name: 'trail' },
    };
    await expect(readShapefileZip(await shapefileZip([lines], 'polyline', null))).rejects.toThrow(
      /LineString shapes, but an area needs polygons/,
    );
  });

  it('rejects an empty shapefile, a zip without a .shp and a file that is not a zip', async () => {
    await expect(readShapefileZip(await shapefileZip([], 'polygon', null))).rejects.toThrow(
      /no shapes/,
    );
    await expect(readShapefileZip(await zipOf({ 'readme.txt': 'hello' }))).rejects.toThrow(
      /no \.shp file/,
    );
    await expect(readShapefileZip(new TextEncoder().encode('not a zip').buffer)).rejects.toThrow(
      /not a valid \.zip/,
    );
  });
});

describe('readGeoJson', () => {
  it('reads a FeatureCollection of polygons and ignores other shapes with a warning', () => {
    const result = readGeoJson(
      JSON.stringify({
        type: 'FeatureCollection',
        features: [
          { type: 'Feature', geometry: box(-68.3, 44.3, -68.2, 44.4), properties: {} },
          {
            type: 'Feature',
            geometry: { type: 'Point', coordinates: [-68.25, 44.35] },
            properties: {},
          },
        ],
      }),
    );
    expect(result.geometry.type).toBe('Polygon');
    expect(result.warnings).toEqual(['Ignored 1 shape that is not a polygon.']);
  });

  it('reads a bare geometry', () => {
    expect(readGeoJson(JSON.stringify(box(0, 0, 1, 1))).geometry.type).toBe('Polygon');
  });

  it('rejects projected coordinates, empty files and invalid JSON', () => {
    expect(() => readGeoJson(JSON.stringify(box(560000, 4915000, 562000, 4917000)))).toThrow(
      /not longitude\/latitude/,
    );
    expect(() => readGeoJson('  ')).toThrow(/empty/);
    expect(() => readGeoJson('{ nope')).toThrow(/not valid JSON/);
    expect(() => readGeoJson(JSON.stringify({ type: 'FeatureCollection', features: [] }))).toThrow(
      /no shapes/,
    );
  });
});

describe('readAoiFile', () => {
  it('asks for a zip when given a single shapefile part', async () => {
    const file = new File(['x'], 'parcel.shp');
    await expect(readAoiFile(file)).rejects.toThrow(/whole shapefile as one \.zip/);
  });

  it('rejects unknown file types', async () => {
    await expect(readAoiFile(new File(['x'], 'parcel.kml'))).rejects.toThrow(/zipped shapefile/);
  });
});
