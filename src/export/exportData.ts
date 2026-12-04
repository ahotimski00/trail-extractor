import type { Feature, Position } from 'geojson';
import { OSM_ATTRIBUTION } from '../config';
import type { Aoi } from '../types/aoi';
import type { TrailFeature, TrailGeometry } from '../types/trails';

const KM_PER_MI = 1.609344;
const ACRES_PER_KM2 = 247.10538146717;

/** Attribute table shared by every export format, in column order. */
export interface TrailExportProperties {
  [key: string]: string | number | null;
  osm_id: number;
  name: string | null;
  highway: string;
  surface: string | null;
  access: string | null;
  sac_scale: string | null;
  trail_visibility: string | null;
  routes: string | null;
  length_km: number;
  length_mi: number;
  osm_url: string;
  source: string;
}

export interface AoiExportProperties {
  [key: string]: string | number | null;
  name: string;
  area_km2: number;
  area_acres: number;
  source: string;
}

const round = (value: number, digits: number) => Math.round(value * 10 ** digits) / 10 ** digits;

/** Round coordinates to 7 decimals (about 1 cm), which keeps files small without visible change. */
const roundPositions = (positions: Position[]): Position[] =>
  positions.map(([x, y]) => [round(x!, 7), round(y!, 7)]);

export function roundTrailGeometry(geometry: TrailGeometry): TrailGeometry {
  return geometry.type === 'LineString'
    ? { type: 'LineString', coordinates: roundPositions(geometry.coordinates) }
    : { type: 'MultiLineString', coordinates: geometry.coordinates.map(roundPositions) };
}

/** One trail as exported: OSM tags, clipped length in both units, link and license. */
export function trailExportProperties(trail: TrailFeature): TrailExportProperties {
  const p = trail.properties;
  return {
    osm_id: p.osm_id,
    name: p.name,
    highway: p.highway,
    surface: p.surface,
    access: p.access,
    sac_scale: p.sac_scale,
    trail_visibility: p.trail_visibility,
    routes: p.routes,
    length_km: round(p.length_km, 3),
    length_mi: round(p.length_km / KM_PER_MI, 3),
    osm_url: `https://www.openstreetmap.org/way/${p.osm_id}`,
    source: OSM_ATTRIBUTION,
  };
}

export function exportTrails(
  trails: TrailFeature[],
): Feature<TrailGeometry, TrailExportProperties>[] {
  return trails.map((trail) => ({
    type: 'Feature',
    geometry: roundTrailGeometry(trail.geometry),
    properties: trailExportProperties(trail),
  }));
}

export function aoiExportFeature(aoi: Aoi): Feature<Aoi['geometry'], AoiExportProperties> {
  return {
    type: 'Feature',
    geometry: aoi.geometry,
    properties: {
      name: aoi.name,
      area_km2: round(aoi.areaKm2, 3),
      area_acres: round(aoi.areaKm2 * ACRES_PER_KM2, 1),
      source: aoi.source === 'draw' ? 'Drawn in Trail Extractor' : `Uploaded file: ${aoi.name}`,
    },
  };
}

/** File-name-safe slug, e.g. "Somes Pond Preserve" -> "somes-pond-preserve". */
export function slug(text: string): string {
  return (
    text
      .normalize('NFKD')
      .replace(/[̀-ͯ]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 40) || 'area'
  );
}

/** Base name for downloads, e.g. "trails_somes-pond-preserve_2026-12-04". */
export function exportBaseName(aoi: Aoi | null, date: Date): string {
  return `trails_${slug(aoi?.name ?? 'area')}_${date.toISOString().slice(0, 10)}`;
}
