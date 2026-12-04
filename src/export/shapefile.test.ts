import { describe, expect, it } from 'vitest';
import { combine, parseDbf, parseShp } from 'shpjs';
import { utf8Truncate, writeShapefile } from './shapefile';
import type { ShapefileFeature } from './shapefile';

// Read without the .prj so coordinates come back exactly as written (no proj4 round trip).
const read = (files: ReturnType<typeof writeShapefile>) =>
  combine([parseShp(files.shp), parseDbf(files.dbf, files.cpg)]).features;

const line = (
  coordinates: number[][],
  properties: ShapefileFeature['properties'],
): ShapefileFeature => ({
  type: 'Feature',
  geometry: { type: 'LineString', coordinates },
  properties,
});

describe('writeShapefile (polyline)', () => {
  const features: ShapefileFeature[] = [
    line(
      [
        [-68.25, 44.35],
        [-68.24, 44.36],
      ],
      { osm_id: 1001, name: 'Ridge Trail', trail_visibility: 'good', length_km: 1.234567 },
    ),
    {
      type: 'Feature',
      geometry: {
        type: 'MultiLineString',
        coordinates: [
          [
            [-68.3, 44.3],
            [-68.29, 44.31],
          ],
          [
            [-68.28, 44.32],
            [-68.27, 44.33],
            [-68.26, 44.34],
          ],
        ],
      },
      properties: {
        osm_id: 1002,
        name: 'Chemin de la Montée',
        trail_visibility: null,
        length_km: 2,
      },
    },
  ];
  const files = writeShapefile(features, 'polyline');
  const back = read(files);

  it('writes one record per feature, with multipart lines kept as one record', () => {
    expect(back).toHaveLength(2);
    // shpjs adds a bbox member; compare type and coordinates.
    expect(back[0]!.geometry).toMatchObject(features[0]!.geometry);
    expect(back[1]!.geometry).toMatchObject(features[1]!.geometry);
  });

  it('writes attributes under truncated field names, with UTF-8 text and nulls', () => {
    expect(files.fieldNames).toEqual({
      osm_id: 'osm_id',
      name: 'name',
      trail_visibility: 'trail_visi',
      length_km: 'length_km',
    });
    expect(back[0]!.properties).toMatchObject({
      osm_id: 1001,
      name: 'Ridge Trail',
      trail_visi: 'good',
    });
    expect(back[1]!.properties).toMatchObject({ name: 'Chemin de la Montée' });
    expect(back[0]!.properties?.length_km).toBeCloseTo(1.234567, 6);
  });

  it('includes a WGS84 .prj and a UTF-8 .cpg', () => {
    expect(files.prj).toMatch(/^GEOGCS\["GCS_WGS_1984"/);
    expect(files.cpg).toBe('UTF-8');
  });

  it('caps text at 254 bytes', () => {
    const long = writeShapefile(
      [
        line(
          [
            [0, 0],
            [1, 1],
          ],
          { note: 'x'.repeat(400) },
        ),
      ],
      'polyline',
    );
    expect(String(read(long)[0]!.properties?.note)).toHaveLength(254);
  });

  it('refuses to mix geometry families', () => {
    const polygon: ShapefileFeature = {
      type: 'Feature',
      geometry: {
        type: 'Polygon',
        coordinates: [
          [
            [0, 0],
            [1, 0],
            [1, 1],
            [0, 0],
          ],
        ],
      },
      properties: {},
    };
    expect(() => writeShapefile([polygon], 'polyline')).toThrow(/Polygon/);
  });
});

describe('writeShapefile (polygon)', () => {
  it('round-trips a polygon with a hole', () => {
    const files = writeShapefile(
      [
        {
          type: 'Feature',
          geometry: {
            type: 'Polygon',
            coordinates: [
              [
                [0, 0],
                [10, 0],
                [10, 10],
                [0, 10],
                [0, 0],
              ],
              [
                [4, 4],
                [4, 6],
                [6, 6],
                [6, 4],
                [4, 4],
              ],
            ],
          },
          properties: { name: 'Area of interest' },
        },
      ],
      'polygon',
    );
    const [feature] = read(files);
    expect(feature?.geometry?.type).toBe('Polygon');
    expect(feature?.geometry?.type === 'Polygon' && feature.geometry.coordinates).toHaveLength(2);
  });
});

describe('utf8Truncate', () => {
  it('never splits a multi-byte character', () => {
    const text = 'é'.repeat(200); // 400 bytes
    const bytes = utf8Truncate(text, 255);
    expect(bytes.length).toBe(254);
    expect(new TextDecoder().decode(bytes)).toBe('é'.repeat(127));
  });
});
