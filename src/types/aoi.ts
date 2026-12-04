import type { MultiPolygon, Polygon } from 'geojson';

/** Area-of-interest geometry: always WGS84 lon/lat, RFC 7946 ring order. */
export type AoiGeometry = Polygon | MultiPolygon;

/** How the user defined the area. */
export type AoiSource = 'draw' | 'shapefile' | 'geojson';

/** One selectable polygon from an upload with several. */
export interface AoiPart {
  label: string;
  geometry: AoiGeometry;
  areaKm2: number;
}

/** Lets the user switch between all uploaded polygons (merged) and a single one. */
export interface AoiChoices {
  /** Name of the uploaded file, before any part label is added. */
  baseName: string;
  merged: AoiGeometry;
  mergedAreaKm2: number;
  parts: AoiPart[];
  /** Index into parts, or null for all polygons merged. */
  selected: number | null;
}

export interface Aoi {
  /** Increments with every new area so the map can tell areas apart. */
  id: number;
  source: AoiSource;
  /** Short label shown in the UI, e.g. the uploaded file name. */
  name: string;
  geometry: AoiGeometry;
  areaKm2: number;
  /** Non-fatal notes from parsing, e.g. "No .prj file: assumed WGS84". */
  warnings: string[];
  /** Present when an upload had several polygons to choose from. */
  choices?: AoiChoices;
}
