import type { Position } from 'geojson';
import { OSM_ATTRIBUTION, OSM_COPYRIGHT_URL } from '../config';
import { TRAIL_STYLES } from '../trailStyles';
import type { Aoi, AoiGeometry } from '../types/aoi';
import { TRAIL_TYPES } from '../types/trails';
import type { TrailFeature, TrailGeometry, TrailType } from '../types/trails';
import { aoiExportFeature, exportTrails } from './exportData';
import type { TrailExportProperties } from './exportData';

/** Escape text for XML element content and attribute values. */
export function xmlEscape(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/** "#RRGGBB" to KML's aabbggrr order. */
export function kmlColor(hex: string, alpha = 'ff'): string {
  const [r, g, b] = [hex.slice(1, 3), hex.slice(3, 5), hex.slice(5, 7)];
  return `${alpha}${b}${g}${r}`.toLowerCase();
}

const coords = (positions: Position[]) => positions.map(([x, y]) => `${x},${y}`).join(' ');

function lineGeometry(geometry: TrailGeometry): string {
  const line = (positions: Position[]) =>
    `<LineString><tessellate>1</tessellate><coordinates>${coords(positions)}</coordinates></LineString>`;
  return geometry.type === 'LineString'
    ? line(geometry.coordinates)
    : `<MultiGeometry>${geometry.coordinates.map(line).join('')}</MultiGeometry>`;
}

function polygonGeometry(geometry: AoiGeometry): string {
  const polygon = (rings: Position[][]) =>
    '<Polygon><tessellate>1</tessellate>' +
    rings
      .map(
        (ring, i) =>
          `<${i === 0 ? 'outerBoundaryIs' : 'innerBoundaryIs'}><LinearRing><coordinates>${coords(ring)}</coordinates></LinearRing></${i === 0 ? 'outerBoundaryIs' : 'innerBoundaryIs'}>`,
      )
      .join('') +
    '</Polygon>';
  return geometry.type === 'Polygon'
    ? polygon(geometry.coordinates)
    : `<MultiGeometry>${geometry.coordinates.map(polygon).join('')}</MultiGeometry>`;
}

function extendedData(properties: Record<string, string | number | null>): string {
  const data = Object.entries(properties)
    .filter(([, value]) => value !== null)
    .map(
      ([key, value]) =>
        `<Data name="${xmlEscape(key)}"><value>${xmlEscape(String(value))}</value></Data>`,
    )
    .join('');
  return `<ExtendedData>${data}</ExtendedData>`;
}

function trailPlacemark(geometry: TrailGeometry, p: TrailExportProperties): string {
  const label = TRAIL_STYLES[p.highway as TrailType]?.label ?? p.highway;
  const name = p.name ?? `Unnamed ${label.toLowerCase()}`;
  const description = `${label}, ${p.length_mi} mi (${p.length_km} km). ${p.osm_url}`;
  return (
    `<Placemark><name>${xmlEscape(name)}</name>` +
    `<description>${xmlEscape(description)}</description>` +
    `<styleUrl>#trail-${xmlEscape(p.highway)}</styleUrl>` +
    extendedData(p) +
    lineGeometry(geometry) +
    '</Placemark>'
  );
}

const styles = (): string =>
  TRAIL_TYPES.map(
    (type) =>
      `<Style id="trail-${type}"><LineStyle><color>${kmlColor(TRAIL_STYLES[type].color)}</color><width>3</width></LineStyle></Style>`,
  ).join('') +
  `<Style id="aoi"><LineStyle><color>${kmlColor('#2d5a27')}</color><width>2.5</width></LineStyle>` +
  `<PolyStyle><color>${kmlColor('#2d5a27', '1a')}</color></PolyStyle></Style>`;

/**
 * KML download for Google Earth and similar tools. Trails are grouped into one folder per
 * type and styled with the map's colors; the AOI (optional) gets its own folder. The license
 * is in the document description and every placemark carries a "source" value.
 */
export function buildKmlExport(trails: TrailFeature[], aoi: Aoi | null, generated: Date): string {
  const exported = exportTrails(trails);
  const folders = TRAIL_TYPES.map((type) => {
    const members = exported.filter((f) => f.properties.highway === type);
    if (members.length === 0) return '';
    return (
      `<Folder><name>${xmlEscape(TRAIL_STYLES[type].label)} (${members.length})</name>` +
      members.map((f) => trailPlacemark(f.geometry, f.properties)).join('') +
      '</Folder>'
    );
  }).join('');

  let aoiFolder = '';
  if (aoi) {
    const f = aoiExportFeature(aoi);
    aoiFolder =
      '<Folder><name>Area of interest</name>' +
      `<Placemark><name>${xmlEscape(f.properties.name)}</name><styleUrl>#aoi</styleUrl>` +
      extendedData(f.properties) +
      polygonGeometry(f.geometry) +
      '</Placemark></Folder>';
  }

  const description =
    `Trail data ${OSM_ATTRIBUTION} (${OSM_COPYRIGHT_URL}). ` +
    `Exported ${generated.toISOString()} from Trail Extractor.`;
  return (
    '<?xml version="1.0" encoding="UTF-8"?>\n' +
    '<kml xmlns="http://www.opengis.net/kml/2.2"><Document>' +
    `<name>${xmlEscape(aoi ? `Trails: ${aoi.name}` : 'Trails')}</name>` +
    `<description>${xmlEscape(description)}</description>` +
    styles() +
    aoiFolder +
    folders +
    '</Document></kml>\n'
  );
}
