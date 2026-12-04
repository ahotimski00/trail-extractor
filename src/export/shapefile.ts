import type {
  Feature,
  LineString,
  MultiLineString,
  MultiPolygon,
  Polygon,
  Position,
} from 'geojson';
import { geoJsonToRings } from '../geo/rings';
import { dbfFieldNames } from './dbfFieldNames';

/**
 * A small ESRI shapefile writer (PolyLine and Polygon, 2D) with a UTF-8 dBASE table.
 * Pure functions returning bytes; zipping happens elsewhere.
 * Spec: https://www.esri.com/content/dam/esrisites/sitecore-archive/Files/Pdfs/library/whitepapers/pdfs/shapefile.pdf
 */

export type AttributeValue = string | number | null;
export type ShapefileGeometry = LineString | MultiLineString | Polygon | MultiPolygon;
export type ShapefileFeature = Feature<ShapefileGeometry, Record<string, AttributeValue>>;

export interface FieldSpec {
  /** Attribute key in the feature properties. */
  key: string;
  type: 'C' | 'N';
  /** Digits after the decimal point, for numeric fields. */
  decimals?: number;
}

export interface ShapefileFiles {
  shp: Uint8Array;
  shx: Uint8Array;
  dbf: Uint8Array;
  prj: string;
  cpg: string;
  /** DBF field name used for each attribute key, after truncation. */
  fieldNames: Record<string, string>;
}

/** WGS84 geographic coordinates, in the WKT flavor ArcGIS and QGIS both read. */
export const WGS84_PRJ =
  'GEOGCS["GCS_WGS_1984",DATUM["D_WGS_1984",SPHEROID["WGS_1984",6378137.0,298.257223563]],' +
  'PRIMEM["Greenwich",0.0],UNIT["Degree",0.0174532925199433]]';

export const MAX_STRING_BYTES = 254;
const SHAPE_TYPE = { polyline: 3, polygon: 5 } as const;
const encoder = new TextEncoder();

/** Encode text as UTF-8, cut to at most maxBytes without splitting a character. */
export function utf8Truncate(text: string, maxBytes = MAX_STRING_BYTES): Uint8Array {
  const bytes = encoder.encode(text);
  if (bytes.length <= maxBytes) return bytes;
  let end = maxBytes;
  // Back up over UTF-8 continuation bytes (10xxxxxx) so the cut lands on a boundary.
  while (end > 0 && (bytes[end]! & 0xc0) === 0x80) end--;
  return bytes.slice(0, end);
}

/** Field specs from feature properties: numbers become N, everything else C. */
export function inferFields(features: ShapefileFeature[]): FieldSpec[] {
  const keys = new Map<string, FieldSpec>();
  for (const feature of features) {
    for (const [key, value] of Object.entries(feature.properties ?? {})) {
      const existing = keys.get(key);
      if (typeof value === 'number') {
        const decimals = Number.isInteger(value) ? 0 : 6;
        if (!existing) keys.set(key, { key, type: 'N', decimals });
        else if (existing.type === 'N')
          existing.decimals = Math.max(existing.decimals ?? 0, decimals);
      } else if (value !== null && existing?.type === 'N') {
        existing.type = 'C';
        existing.decimals = undefined;
      } else if (!existing) {
        keys.set(key, { key, type: value === null ? 'N' : 'C' });
      }
    }
  }
  // A field that was only ever null is written as text.
  return [...keys.values()].map((f) =>
    features.every((ft) => ft.properties?.[f.key] === null || ft.properties?.[f.key] === undefined)
      ? { key: f.key, type: 'C' }
      : f,
  );
}

/** Parts (rings or lines) of a geometry in shapefile order. */
function partsOf(geometry: ShapefileGeometry): Position[][] {
  switch (geometry.type) {
    case 'LineString':
      return [geometry.coordinates];
    case 'MultiLineString':
      return geometry.coordinates;
    case 'Polygon':
    case 'MultiPolygon':
      // Shapefile polygons: outer rings clockwise, holes counter-clockwise.
      return geoJsonToRings(geometry);
  }
}

function extent(points: Position[]): [number, number, number, number] {
  let xmin = Infinity;
  let ymin = Infinity;
  let xmax = -Infinity;
  let ymax = -Infinity;
  for (const [x, y] of points as [number, number][]) {
    xmin = Math.min(xmin, x);
    ymin = Math.min(ymin, y);
    xmax = Math.max(xmax, x);
    ymax = Math.max(ymax, y);
  }
  return [xmin, ymin, xmax, ymax];
}

function writeHeader(view: DataView, fileBytes: number, shapeType: number, box: number[]) {
  view.setInt32(0, 9994); // file code, big-endian
  view.setInt32(24, fileBytes / 2); // file length in 16-bit words, big-endian
  view.setInt32(28, 1000, true); // version
  view.setInt32(32, shapeType, true);
  box.forEach((value, i) => view.setFloat64(36 + i * 8, value, true));
  // Z and M ranges (bytes 68 to 99) stay zero for 2D shapes.
}

function writeGeometry(
  features: ShapefileFeature[],
  shapeType: number,
): { shp: Uint8Array; shx: Uint8Array } {
  const records = features.map((f) => {
    const parts = partsOf(f.geometry).filter((p) => p.length >= 2);
    const points = parts.flat();
    return { parts, points, contentBytes: 44 + 4 * parts.length + 16 * points.length };
  });
  const shpBytes = 100 + records.reduce((sum, r) => sum + 8 + r.contentBytes, 0);
  const shxBytes = 100 + 8 * records.length;
  const shp = new DataView(new ArrayBuffer(shpBytes));
  const shx = new DataView(new ArrayBuffer(shxBytes));
  const all = records.flatMap((r) => r.points);
  const box = all.length > 0 ? extent(all) : [0, 0, 0, 0];
  writeHeader(shp, shpBytes, shapeType, box);
  writeHeader(shx, shxBytes, shapeType, box);

  let offset = 100;
  records.forEach((record, i) => {
    shx.setInt32(100 + i * 8, offset / 2);
    shx.setInt32(104 + i * 8, record.contentBytes / 2);
    shp.setInt32(offset, i + 1); // record number, big-endian
    shp.setInt32(offset + 4, record.contentBytes / 2);
    let p = offset + 8;
    shp.setInt32(p, shapeType, true);
    extent(record.points).forEach((value, k) => shp.setFloat64(p + 4 + k * 8, value, true));
    shp.setInt32(p + 36, record.parts.length, true);
    shp.setInt32(p + 40, record.points.length, true);
    p += 44;
    let start = 0;
    for (const part of record.parts) {
      shp.setInt32(p, start, true);
      p += 4;
      start += part.length;
    }
    for (const [x, y] of record.points as [number, number][]) {
      shp.setFloat64(p, x, true);
      shp.setFloat64(p + 8, y, true);
      p += 16;
    }
    offset += 8 + record.contentBytes;
  });
  return { shp: new Uint8Array(shp.buffer), shx: new Uint8Array(shx.buffer) };
}

function formatNumber(value: AttributeValue, decimals: number): string {
  if (typeof value !== 'number' || !Number.isFinite(value)) return '';
  return value.toFixed(decimals);
}

function writeDbf(features: ShapefileFeature[], fields: FieldSpec[], names: string[]): Uint8Array {
  const columns = fields.map((field, i) => {
    const values = features.map((f) => f.properties?.[field.key] ?? null);
    if (field.type === 'N') {
      const decimals = field.decimals ?? 0;
      const texts = values.map((v) => formatNumber(v, decimals));
      const width = Math.min(Math.max(1, ...texts.map((t) => t.length)), 19);
      return {
        name: names[i]!,
        type: 'N',
        width,
        decimals,
        cells: texts.map((t) => encoder.encode(t.padStart(width))),
      };
    }
    const cells = values.map((v) => (v === null ? new Uint8Array() : utf8Truncate(String(v))));
    const width = Math.min(Math.max(1, ...cells.map((c) => c.length)), MAX_STRING_BYTES);
    return { name: names[i]!, type: 'C', width, decimals: 0, cells };
  });

  const headerBytes = 32 + 32 * columns.length + 1;
  const recordBytes = 1 + columns.reduce((sum, c) => sum + c.width, 0);
  const total = headerBytes + recordBytes * features.length + 1;
  const bytes = new Uint8Array(total);
  const view = new DataView(bytes.buffer);
  const today = new Date();
  bytes[0] = 0x03; // dBASE III without memo
  bytes[1] = today.getUTCFullYear() - 1900;
  bytes[2] = today.getUTCMonth() + 1;
  bytes[3] = today.getUTCDate();
  view.setUint32(4, features.length, true);
  view.setUint16(8, headerBytes, true);
  view.setUint16(10, recordBytes, true);

  columns.forEach((column, i) => {
    const at = 32 + i * 32;
    bytes.set(encoder.encode(column.name), at); // ASCII, null-padded to 11 bytes
    bytes[at + 11] = column.type.charCodeAt(0);
    bytes[at + 16] = column.width;
    bytes[at + 17] = column.decimals;
  });
  bytes[headerBytes - 1] = 0x0d; // end of field descriptors

  features.forEach((_, row) => {
    let at = headerBytes + row * recordBytes;
    bytes[at++] = 0x20; // not deleted
    for (const column of columns) {
      bytes.fill(0x20, at, at + column.width); // pad with spaces
      bytes.set(column.cells[row]!, at);
      at += column.width;
    }
  });
  bytes[total - 1] = 0x1a; // end of file
  return bytes;
}

/**
 * Write features of one geometry family as a shapefile. LineStrings and MultiLineStrings
 * become (multipart) PolyLine records; Polygons and MultiPolygons become Polygon records.
 */
export function writeShapefile(
  features: ShapefileFeature[],
  kind: 'polyline' | 'polygon',
  fields: FieldSpec[] = inferFields(features),
): ShapefileFiles {
  const expected =
    kind === 'polyline' ? ['LineString', 'MultiLineString'] : ['Polygon', 'MultiPolygon'];
  const mismatch = features.find((f) => !expected.includes(f.geometry.type));
  if (mismatch)
    throw new Error(`Cannot write a ${mismatch.geometry.type} into a ${kind} shapefile.`);

  const names = dbfFieldNames(fields.map((f) => f.key));
  const { shp, shx } = writeGeometry(features, SHAPE_TYPE[kind]);
  return {
    shp,
    shx,
    dbf: writeDbf(features, fields, names),
    prj: WGS84_PRJ,
    cpg: 'UTF-8',
    fieldNames: Object.fromEntries(fields.map((f, i) => [f.key, names[i]!])),
  };
}
