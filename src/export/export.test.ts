import { describe, expect, it } from 'vitest';
import JSZip from 'jszip';
import { combine, parseDbf, parseShp } from 'shpjs';
import type { Aoi } from '../types/aoi';
import type { TrailFeature } from '../types/trails';
import { buildGeoJsonExport } from './geojsonExport';
import { exportBaseName, slug } from './exportData';
import { buildShapefileZip } from './shapefileExport';

const generated = new Date('2026-12-04T12:00:00Z');

const aoi: Aoi = {
  id: 1,
  source: 'shapefile',
  name: 'Somes Pond Preserve',
  geometry: {
    type: 'Polygon',
    coordinates: [
      [
        [-68.3, 44.3],
        [-68.2, 44.3],
        [-68.2, 44.4],
        [-68.3, 44.4],
        [-68.3, 44.3],
      ],
    ],
  },
  areaKm2: 88.6,
  warnings: [],
};

const trails: TrailFeature[] = [
  {
    type: 'Feature',
    id: 1001,
    geometry: {
      type: 'LineString',
      coordinates: [
        [-68.250000001, 44.35],
        [-68.24, 44.36],
      ],
    },
    properties: {
      osm_id: 1001,
      name: 'Côte Trail',
      highway: 'path',
      surface: 'rock',
      access: null,
      sac_scale: 'mountain_hiking',
      trail_visibility: 'good',
      routes: 'Acadia Loop; Ridge Route',
      length_km: 1.6093,
    },
  },
  {
    type: 'Feature',
    id: 1002,
    geometry: {
      type: 'MultiLineString',
      coordinates: [
        [
          [-68.29, 44.31],
          [-68.28, 44.32],
        ],
        [
          [-68.27, 44.33],
          [-68.26, 44.34],
        ],
      ],
    },
    properties: {
      osm_id: 1002,
      name: null,
      highway: 'footway',
      surface: null,
      access: 'yes',
      sac_scale: null,
      trail_visibility: null,
      routes: null,
      length_km: 2,
    },
  },
];

describe('buildGeoJsonExport', () => {
  const parsed = JSON.parse(buildGeoJsonExport(trails, aoi, generated)) as {
    license: string;
    features: { geometry: { coordinates: unknown }; properties: Record<string, unknown> }[];
  };

  it('carries the ODbL license at the top and on every feature', () => {
    expect(parsed.license).toContain('© OpenStreetMap contributors, ODbL');
    for (const f of parsed.features) expect(f.properties.source).toBeDefined();
    expect(parsed.features[1]!.properties.source).toBe('© OpenStreetMap contributors, ODbL');
  });

  it('puts the AOI first when included, and leaves it out otherwise', () => {
    expect(parsed.features.map((f) => f.properties.feature_type)).toEqual([
      'area_of_interest',
      'trail',
      'trail',
    ]);
    const without = JSON.parse(buildGeoJsonExport(trails, null, generated)) as typeof parsed;
    expect(without.features).toHaveLength(2);
  });

  it('exports lengths in both units, an OSM link and rounded coordinates', () => {
    const trail = parsed.features[1]!;
    expect(trail.properties).toMatchObject({
      osm_id: 1001,
      length_km: 1.609,
      length_mi: 1,
      osm_url: 'https://www.openstreetmap.org/way/1001',
    });
    expect(trail.geometry.coordinates).toEqual([
      [-68.25, 44.35],
      [-68.24, 44.36],
    ]);
  });
});

describe('buildShapefileZip', () => {
  it('writes trails and AOI as separate shapefiles with .prj, .cpg and a README', async () => {
    const zip = await JSZip.loadAsync(await buildShapefileZip(trails, aoi, generated));
    expect(Object.keys(zip.files).sort()).toEqual([
      'README.txt',
      'aoi.cpg',
      'aoi.dbf',
      'aoi.prj',
      'aoi.shp',
      'aoi.shx',
      'trails.cpg',
      'trails.dbf',
      'trails.prj',
      'trails.shp',
      'trails.shx',
    ]);

    const readme = await zip.file('README.txt')!.async('string');
    expect(readme).toContain('© OpenStreetMap contributors, ODbL');
    expect(readme).toContain('trail_visi');
    expect(readme).toContain('(full name: trail_visibility)');

    const read = async (name: string) =>
      combine([
        parseShp(await zip.file(`${name}.shp`)!.async('arraybuffer')),
        parseDbf(
          await zip.file(`${name}.dbf`)!.async('arraybuffer'),
          await zip.file(`${name}.cpg`)!.async('string'),
        ),
      ]).features;
    const back = await read('trails');
    expect(back).toHaveLength(2);
    expect(back[0]!.properties).toMatchObject({
      osm_id: 1001,
      name: 'Côte Trail',
      trail_visi: 'good',
    });
    expect(back[1]!.geometry?.type).toBe('MultiLineString');
    expect((await read('aoi'))[0]!.properties).toMatchObject({ name: 'Somes Pond Preserve' });
  });

  it('leaves the AOI out when not requested', async () => {
    const zip = await JSZip.loadAsync(await buildShapefileZip(trails, null, generated));
    expect(Object.keys(zip.files).some((n) => n.startsWith('aoi'))).toBe(false);
  });
});

describe('file names', () => {
  it('slugs area names and dates the export', () => {
    expect(slug('Somes Pond Preserve (east)')).toBe('somes-pond-preserve-east');
    expect(slug('Côte-Saint-Luc')).toBe('cote-saint-luc');
    expect(exportBaseName(aoi, generated)).toBe('trails_somes-pond-preserve_2026-12-04');
  });
});
