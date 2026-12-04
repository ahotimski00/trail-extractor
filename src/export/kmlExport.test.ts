import { describe, expect, it } from 'vitest';
import type { Aoi } from '../types/aoi';
import type { TrailFeature } from '../types/trails';
import { buildKmlExport, kmlColor, xmlEscape } from './kmlExport';

const generated = new Date('2026-12-04T12:00:00Z');

const trail = (id: number, name: string | null, highway: 'path' | 'steps'): TrailFeature => ({
  type: 'Feature',
  id,
  geometry:
    id === 2
      ? {
          type: 'MultiLineString',
          coordinates: [
            [
              [-68.3, 44.3],
              [-68.29, 44.31],
            ],
            [
              [-68.28, 44.32],
              [-68.27, 44.33],
            ],
          ],
        }
      : {
          type: 'LineString',
          coordinates: [
            [-68.25, 44.35],
            [-68.24, 44.36],
          ],
        },
  properties: {
    osm_id: id,
    name,
    highway,
    surface: null,
    access: null,
    sac_scale: null,
    trail_visibility: null,
    routes: null,
    length_km: 1,
  },
});

const aoi: Aoi = {
  id: 1,
  source: 'draw',
  name: 'Lot <7> & woods',
  geometry: {
    type: 'Polygon',
    coordinates: [
      [
        [-68.3, 44.3],
        [-68.2, 44.3],
        [-68.2, 44.4],
        [-68.3, 44.3],
      ],
    ],
  },
  areaKm2: 40,
  warnings: [],
};

describe('buildKmlExport', () => {
  const kml = buildKmlExport(
    [trail(1, 'Jordan Pond Path', 'path'), trail(2, null, 'path'), trail(3, 'Beehive', 'steps')],
    aoi,
    generated,
  );

  it('is a KML document with the license in its description', () => {
    expect(kml.startsWith('<?xml version="1.0" encoding="UTF-8"?>')).toBe(true);
    expect(kml).toContain('<kml xmlns="http://www.opengis.net/kml/2.2">');
    expect(kml).toMatch(/<description>Trail data © OpenStreetMap contributors, ODbL/);
    expect(kml).toContain('<Data name="source"><value>© OpenStreetMap contributors, ODbL</value>');
  });

  it('groups trails into styled folders by type', () => {
    expect(kml).toContain('<Folder><name>Path (2)</name>');
    expect(kml).toContain('<Folder><name>Steps (1)</name>');
    expect(kml.match(/<styleUrl>#trail-path<\/styleUrl>/g)).toHaveLength(2);
    expect(kml).toContain('<Style id="trail-path"><LineStyle><color>ff005ed5</color>');
  });

  it('writes lon,lat coordinates and multipart lines as MultiGeometry', () => {
    expect(kml).toContain('<coordinates>-68.25,44.35 -68.24,44.36</coordinates>');
    expect(kml).toContain('<name>Unnamed path</name><description>Path, 0.621 mi (1 km).');
    expect(kml).toMatch(/<MultiGeometry><LineString>.*?<\/LineString><LineString>/);
  });

  it('includes the escaped AOI only when asked', () => {
    expect(kml).toContain('<name>Lot &lt;7&gt; &amp; woods</name><styleUrl>#aoi</styleUrl>');
    expect(kml).toContain('<outerBoundaryIs>');
    expect(buildKmlExport([trail(1, 'A', 'path')], null, generated)).not.toContain(
      '#aoi</styleUrl>',
    );
  });
});

describe('helpers', () => {
  it('converts colors to aabbggrr', () => {
    expect(kmlColor('#D55E00')).toBe('ff005ed5');
    expect(kmlColor('#2d5a27', '1a')).toBe('1a275a2d');
  });

  it('escapes XML special characters', () => {
    expect(xmlEscape(`a&b<c>"d"'e'`)).toBe('a&amp;b&lt;c&gt;&quot;d&quot;&apos;e&apos;');
  });
});
